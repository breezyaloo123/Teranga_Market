"""Pipeline temps reel Teranga Market : Kafka -> Delta Lake sur RustFS."""

import os
import signal
from typing import Dict

from delta import DeltaTable
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql import functions as F
from pyspark.sql.types import ArrayType, LongType, StringType, StructField, StructType


KAFKA_BOOTSTRAP_SERVERS = os.getenv(
    "KAFKA_BOOTSTRAP_SERVERS", "kafka:29092,kafka-2:29092,kafka-3:29092"
)
KAFKA_TOPIC = os.getenv("KAFKA_TOPIC", "market.orders")
CHECKPOINT_ROOT = os.getenv("CHECKPOINT_ROOT", "/opt/spark/checkpoints/orders")

ZONE_PATHS: Dict[str, str] = {
    "raw": os.getenv("RAW_PATH", "s3a://landing/delta/orders"),
    "staging": os.getenv("STAGING_PATH", "s3a://bronze/delta/orders_validated"),
    "curated": os.getenv("CURATED_PATH", "s3a://silver/delta/orders"),
    "consumption": os.getenv("CONSUMPTION_PATH", "s3a://gold/delta/order_metrics_1m"),
}

ITEM_SCHEMA = StructType(
    [
        StructField("order_item_id", StringType()),
        StructField("product_id", LongType()),
        StructField("quantity", LongType()),
        StructField("unit_price_cents", LongType()),
        StructField("item_discount_cents", LongType()),
    ]
)

ORDER_SCHEMA = StructType(
    [
        StructField("event", StringType()),
        StructField("order_id", StringType()),
        StructField("customer_id", StringType()),
        StructField("store_id", StringType()),
        StructField("channel_id", StringType()),
        StructField("payment_type", StringType()),
        StructField("status", StringType()),
        StructField("total_cents", LongType()),
        StructField("discount_cents", LongType()),
        StructField("items", ArrayType(ITEM_SCHEMA)),
        StructField("timestamp", StringType()),
    ]
)


def build_spark() -> SparkSession:
    """Construit une session Spark configuree pour Delta Lake et S3A/RustFS."""
    endpoint = os.getenv("RUSTFS_ENDPOINT", "http://rustfs:9000")
    access_key = os.getenv("RUSTFS_ACCESS_KEY", "teranga-local-access")
    secret_key = os.getenv(
        "RUSTFS_SECRET_KEY", "teranga-local-secret-change-before-production"
    )
    ssl_enabled = os.getenv(
        "RUSTFS_SSL_ENABLED",
        "true" if endpoint.lower().startswith("https://") else "false",
    )
    sse_algorithm = os.getenv("RUSTFS_SSE_ALGORITHM", "").strip()

    builder = (
        SparkSession.builder.appName("teranga-market-order-stream")
        .config("spark.sql.session.timeZone", "UTC")
        .config("spark.sql.shuffle.partitions", "2")
        .config("spark.hadoop.fs.s3a.endpoint", endpoint)
        .config("spark.hadoop.fs.s3a.access.key", access_key)
        .config("spark.hadoop.fs.s3a.secret.key", secret_key)
        .config("spark.hadoop.fs.s3a.path.style.access", "true")
        .config("spark.hadoop.fs.s3a.connection.ssl.enabled", ssl_enabled)
        .config("spark.hadoop.fs.s3a.endpoint.region", "us-east-1")
        .config("spark.hadoop.fs.s3a.impl", "org.apache.hadoop.fs.s3a.S3AFileSystem")
        .config("spark.delta.logStore.class", "io.delta.storage.S3SingleDriverLogStore")
    )
    if sse_algorithm:
        builder = builder.config(
            "spark.hadoop.fs.s3a.server-side-encryption-algorithm", sse_algorithm
        )
    return builder.getOrCreate()


def read_kafka(spark: SparkSession) -> DataFrame:
    """Lit le topic ; le checkpoint Spark gere les offsets."""
    return (
        spark.readStream.format("kafka")
        .option("kafka.bootstrap.servers", KAFKA_BOOTSTRAP_SERVERS)
        .option("subscribe", KAFKA_TOPIC)
        .option("startingOffsets", "earliest")
        .option("failOnDataLoss", "true")
        .load()
        .select(
            F.col("key").cast("string").alias("kafka_key"),
            F.col("value").cast("string").alias("raw_payload"),
            F.col("topic").alias("kafka_topic"),
            F.col("partition").alias("kafka_partition"),
            F.col("offset").alias("kafka_offset"),
            F.col("timestamp").alias("kafka_timestamp"),
            F.current_timestamp().alias("ingested_at"),
        )
    )


def validate(raw: DataFrame) -> DataFrame:
    """Parse le JSON et conserve explicitement les erreurs de qualite."""
    parsed = raw.withColumn("payload", F.from_json("raw_payload", ORDER_SCHEMA)).select(
        "*", "payload.*"
    )
    event_timestamp = F.to_timestamp("timestamp")
    errors = F.array_compact(
        F.array(
            F.when(F.col("payload").isNull(), F.lit("json_invalide")),
            F.when(F.col("event") != "ORDER_CREATED", F.lit("event_invalide")),
            F.when(F.col("order_id").isNull(), F.lit("order_id_manquant")),
            F.when(F.col("customer_id").isNull(), F.lit("customer_id_manquant")),
            F.when(
                F.col("total_cents").isNull() | (F.col("total_cents") < 0),
                F.lit("total_cents_invalide"),
            ),
            F.when(
                F.col("items").isNull() | (F.size("items") == 0),
                F.lit("items_vides_ou_manquants"),
            ),
            F.when(event_timestamp.isNull(), F.lit("timestamp_invalide")),
        )
    )

    return (
        parsed.withColumn("event_timestamp", event_timestamp)
        .withColumn("validation_errors", errors)
        .withColumn("is_valid", F.size(errors) == 0)
        .drop("payload", "timestamp")
    )


def write_delta_stream(df: DataFrame, path: str, checkpoint_name: str):
    """Demarre une ecriture Delta append avec un checkpoint durable."""
    return (
        df.writeStream.format("delta")
        .outputMode("append")
        .option("checkpointLocation", f"{CHECKPOINT_ROOT}/{checkpoint_name}")
        .trigger(processingTime="5 seconds")
        .start(path)
    )


def upsert_metrics(batch: DataFrame, batch_id: int) -> None:
    """Rend le resultat de chaque micro-lot idempotent avec MERGE Delta."""
    if batch.isEmpty():
        return

    updates = batch.select(
        F.col("window.start").alias("window_start"),
        F.col("window.end").alias("window_end"),
        "status",
        "order_count",
        "unique_customer_count",
        "gross_total_cents",
        "item_count",
    ).withColumn("last_batch_id", F.lit(batch_id))

    target_path = ZONE_PATHS["consumption"]
    if not DeltaTable.isDeltaTable(batch.sparkSession, target_path):
        updates.write.format("delta").mode("overwrite").save(target_path)
        return

    target = DeltaTable.forPath(batch.sparkSession, target_path)
    assignments = {column: f"source.{column}" for column in updates.columns}
    (
        target.alias("target")
        .merge(
            updates.alias("source"),
            "target.window_start = source.window_start "
            "AND target.window_end = source.window_end "
            "AND target.status <=> source.status",
        )
        .whenMatchedUpdate(set=assignments)
        .whenNotMatchedInsert(values=assignments)
        .execute()
    )


def pseudonymize_pii(df: DataFrame) -> DataFrame:
    """Pseudonymise customer_id de maniere deterministe avant la zone Silver/Gold (RGPD)."""
    salt = os.getenv("LAKEHOUSE_PII_SALT", "teranga-dev-pii-salt")
    return df.withColumn(
        "customer_id",
        F.concat(
            F.lit("anon_"),
            F.substring(
                F.sha2(F.concat(F.lit(salt), F.lit(":"), F.coalesce(F.col("customer_id"), F.lit(""))), 256),
                1,
                16,
            ),
        ),
    )


def main() -> None:
    spark = build_spark()
    spark.sparkContext.setLogLevel(os.getenv("SPARK_LOG_LEVEL", "WARN"))
    raw = read_kafka(spark)
    staging = validate(raw)
    valid = pseudonymize_pii(staging.filter("is_valid"))

    # Watermark borne l'etat ; dropDuplicates est une operation stateful.
    curated = valid.withWatermark("event_timestamp", "2 minutes").dropDuplicates(
        ["order_id"]
    )
    metrics = (
        valid.withWatermark("event_timestamp", "2 minutes")
        .groupBy(F.window("event_timestamp", "1 minute"), "status")
        .agg(
            F.count("order_id").alias("order_count"),
            F.approx_count_distinct("customer_id").alias("unique_customer_count"),
            F.sum("total_cents").alias("gross_total_cents"),
            F.sum(F.size("items")).alias("item_count"),
        )
    )

    queries = [
        write_delta_stream(raw, ZONE_PATHS["raw"], "raw"),
        write_delta_stream(staging, ZONE_PATHS["staging"], "staging"),
        write_delta_stream(curated, ZONE_PATHS["curated"], "curated"),
        (
            metrics.writeStream.outputMode("update")
            .foreachBatch(upsert_metrics)
            .option("checkpointLocation", f"{CHECKPOINT_ROOT}/consumption")
            .trigger(processingTime="5 seconds")
            .start()
        ),
    ]

    print("Pipeline Spark actif : Kafka -> raw -> staging -> curated -> consumption")
    for zone, path in ZONE_PATHS.items():
        print(f"  {zone}: {path}")

    def stop_queries(*_args) -> None:
        for query in queries:
            if query.isActive:
                query.stop()
        spark.stop()

    signal.signal(signal.SIGTERM, stop_queries)
    signal.signal(signal.SIGINT, stop_queries)
    try:
        spark.streams.awaitAnyTermination()
    finally:
        stop_queries()


if __name__ == "__main__":
    main()
