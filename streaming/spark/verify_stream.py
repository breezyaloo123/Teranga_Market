"""Verification en lecture des tables Delta produites par le streaming."""

import os
import sys

from delta import DeltaTable
from pyspark.sql import SparkSession
from pyspark.sql import functions as F


PATHS = {
    "raw": os.getenv("RAW_PATH", "s3a://landing/delta/orders"),
    "staging": os.getenv("STAGING_PATH", "s3a://bronze/delta/orders_validated"),
    "curated": os.getenv("CURATED_PATH", "s3a://silver/delta/orders"),
    "consumption": os.getenv("CONSUMPTION_PATH", "s3a://gold/delta/order_metrics_1m"),
}


def build_spark() -> SparkSession:
    return (
        SparkSession.builder.appName("teranga-market-verify-stream")
        .config("spark.sql.session.timeZone", "UTC")
        .config("spark.hadoop.fs.s3a.endpoint", os.getenv("RUSTFS_ENDPOINT", "http://rustfs:9000"))
        .config("spark.hadoop.fs.s3a.access.key", os.getenv("RUSTFS_ACCESS_KEY", "teranga-local-access"))
        .config("spark.hadoop.fs.s3a.secret.key", os.getenv("RUSTFS_SECRET_KEY", "teranga-local-secret-change-before-production"))
        .config("spark.hadoop.fs.s3a.path.style.access", "true")
        .config("spark.hadoop.fs.s3a.connection.ssl.enabled", "false")
        .config("spark.hadoop.fs.s3a.endpoint.region", "us-east-1")
        .config("spark.hadoop.fs.s3a.impl", "org.apache.hadoop.fs.s3a.S3AFileSystem")
        .config("spark.delta.logStore.class", "io.delta.storage.S3SingleDriverLogStore")
        .getOrCreate()
    )


def main() -> int:
    spark = build_spark()
    spark.sparkContext.setLogLevel("ERROR")
    order_id = os.getenv("VERIFY_ORDER_ID")
    failed = False
    try:
        print("\nVerification des quatre zones Delta")
        for zone, path in PATHS.items():
            if not DeltaTable.isDeltaTable(spark, path):
                print(f"[ECHEC] {zone}: table absente ({path})")
                failed = True
                continue

            frame = spark.read.format("delta").load(path)
            history = DeltaTable.forPath(spark, path).history()
            latest_version = history.select(F.max("version")).first()[0]
            print(f"[OK] {zone}: {frame.count()} ligne(s), version Delta {latest_version}")

            if latest_version > 0:
                version_zero = (
                    spark.read.format("delta")
                    .option("versionAsOf", 0)
                    .load(path)
                    .count()
                )
                print(
                    f"     time travel version 0: {version_zero} ligne(s) relue(s)"
                )

            if zone == "curated" and order_id:
                occurrences = frame.filter(F.col("order_id") == order_id).count()
                print(f"     order_id={order_id}: {occurrences} occurrence(s)")
                if occurrences != 1:
                    failed = True

        consumption_path = PATHS["consumption"]
        if DeltaTable.isDeltaTable(spark, consumption_path):
            print("\nDernieres fenetres de consommation :")
            (
                spark.read.format("delta")
                .load(consumption_path)
                .orderBy(F.col("window_start").desc())
                .show(10, truncate=False)
            )
    finally:
        spark.stop()

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
