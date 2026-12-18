#!/usr/bin/env python3
"""
Script PySpark Streaming :
1. Lit en continu le flux des commandes depuis le topic Kafka 'market.orders'.
2. Calcule en temps réel des métriques agrégées par fenêtre temporelle (CA, volume).
3. Détecte instantanément les alertes sur les commandes à fort montant (> 500 €).
"""

import json
import os
import threading
from datetime import datetime, timezone
from pyspark.sql import SparkSession
from pyspark.sql.functions import (
    coalesce,
    col,
    concat,
    expr,
    from_json,
    lit,
    sha2,
    substring,
    to_timestamp,
    window,
)
from pyspark.sql.types import (
    StructType,
    StructField,
    StringType,
    LongType,
)

def main():
    print("=" * 60)
    print(" Démarrage du job Spark Streaming pour les commandes...")
    print("=" * 60)

    # 1. Adresse du broker Kafka (kafka:29092 depuis le conteneur Spark)
    kafka_servers = os.environ.get("KAFKA_BOOTSTRAP_SERVERS", "kafka:29092")

    # 2. Initialisation de la session Spark
    spark = SparkSession.builder \
        .appName("Ecommerce-Order-Streaming-Analytics") \
        .getOrCreate()

    # Niveau de logs propre
    spark.sparkContext.setLogLevel("WARN")

    # 3. Schéma exact de l'événement émis par order-service
    order_schema = StructType([
        StructField("event", StringType(), True),
        StructField("order_id", StringType(), True),
        StructField("customer_id", StringType(), True),
        StructField("store_id", StringType(), True),
        StructField("channel_id", StringType(), True),
        StructField("payment_type", StringType(), True),
        StructField("status", StringType(), True),
        StructField("total_cents", LongType(), True),
        StructField("discount_cents", LongType(), True),
        StructField("timestamp", StringType(), True),
    ])

    # 4. Connexion au flux Kafka
    kafka_stream = spark.readStream \
        .format("kafka") \
        .option("kafka.bootstrap.servers", kafka_servers) \
        .option("subscribe", "market.orders") \
        .option("startingOffsets", "earliest") \
        .option("failOnDataLoss", "false") \
        .load()

    # 5. Décodage du JSON et conversion de l'horodatage
    parsed_df = kafka_stream \
        .selectExpr("CAST(value AS STRING) as json_str") \
        .select(from_json(col("json_str"), order_schema).alias("data")) \
        .select("data.*") \
        .filter(col("event") == "ORDER_CREATED") \
        .withColumn("order_time", to_timestamp(col("timestamp")))

    # -------------------------------------------------------------
    # A. CALCUL TEMPS RÉEL PAR FENÊTRE (Windowing)
    # Agrégation par fenêtre fixe d'1 minute sans chevauchement (tumbling window)
    # -------------------------------------------------------------
    windowed_metrics = parsed_df \
        .withWatermark("order_time", "2 minutes") \
        .groupBy(
            window(col("order_time"), "1 minute")
        ) \
        .agg(
            expr("count(order_id) as nombre_commandes"),
            expr("round(sum(total_cents) / 100.0, 2) as ca_total_euros"),
            expr("round(avg(total_cents) / 100.0, 2) as panier_moyen_euros"),
            expr("round(sum(coalesce(discount_cents, 0)) / 100.0, 2) as remise_totale_euros")
        )

    # -------------------------------------------------------------
    # B. DÉTECTION D'ALERTES EN TEMPS RÉEL (commandes > 500 €)
    # -------------------------------------------------------------
    pii_salt = os.environ.get("LAKEHOUSE_PII_SALT", "teranga-dev-pii-salt")
    high_value_alerts = parsed_df \
        .filter(col("total_cents") > 50000) \
        .select(
            expr("'ALERTE FORTE COMMANDE' as alerte"),
            col("order_id"),
            concat(
                lit("anon_"),
                substring(sha2(concat(lit(pii_salt), lit(":"), coalesce(col("customer_id"), lit(""))), 256), 1, 16),
            ).alias("customer_id"),
            expr("round(total_cents / 100.0, 2) as montant_euros"),
            col("payment_type"),
            col("timestamp")
        )

    metrics_file = os.environ.get("SPARK_METRICS_FILE", "/opt/spark-apps/spark_live_metrics.json")
    state_lock = threading.Lock()
    live_state = {
        "status": "running",
        "topic": "market.orders",
        "kafka_bootstrap_servers": kafka_servers,
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "last_batch_id": None,
        "windows": {},
        "alerts": {},
    }

    def persist_snapshot():
        windows_list = sorted(
            live_state["windows"].values(),
            key=lambda w: w.get("window_start") or "",
            reverse=True,
        )[:20]
        alerts_list = sorted(
            live_state["alerts"].values(),
            key=lambda a: a.get("timestamp") or "",
            reverse=True,
        )[:20]
        payload = {
            "status": live_state["status"],
            "topic": live_state["topic"],
            "kafka_bootstrap_servers": live_state["kafka_bootstrap_servers"],
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "last_batch_id": live_state["last_batch_id"],
            "windows": windows_list,
            "alerts": alerts_list,
        }
        tmp_path = f"{metrics_file}.tmp"
        with open(tmp_path, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, ensure_ascii=False, indent=2)
        os.replace(tmp_path, metrics_file)

    with state_lock:
        persist_snapshot()

    def _to_utc_iso(dt):
        if dt is None:
            return None
        if dt.tzinfo is None:
            return dt.replace(tzinfo=timezone.utc).isoformat()
        return dt.astimezone(timezone.utc).isoformat()

    def handle_windows_batch(batch_df, batch_id):
        rows = batch_df.collect()
        if rows:
            print(f"[Spark Batch {batch_id}] Fenêtres mises à jour : {len(rows)}")
            batch_df.show(truncate=False)
        with state_lock:
            live_state["last_batch_id"] = int(batch_id)
            for row in rows:
                win = row["window"]
                start_iso = _to_utc_iso(win["start"]) if win and win["start"] else None
                end_iso = _to_utc_iso(win["end"]) if win and win["end"] else None
                if not start_iso:
                    continue
                live_state["windows"][f"{start_iso}|{end_iso}"] = {
                    "window_start": start_iso,
                    "window_end": end_iso,
                    "nombre_commandes": int(row["nombre_commandes"] or 0),
                    "ca_total_euros": float(row["ca_total_euros"] or 0.0),
                    "panier_moyen_euros": float(row["panier_moyen_euros"] or 0.0),
                    "remise_totale_euros": float(row["remise_totale_euros"] or 0.0),
                }
            if len(live_state["windows"]) > 50:
                keep = sorted(live_state["windows"].keys(), reverse=True)[:30]
                live_state["windows"] = {k: live_state["windows"][k] for k in keep}
            persist_snapshot()

    def handle_alerts_batch(batch_df, batch_id):
        rows = batch_df.collect()
        if not rows:
            return
        print(f"[Spark Alerts Batch {batch_id}] Alertes > 500 EUR : {len(rows)}")
        batch_df.show(truncate=False)
        with state_lock:
            for row in rows:
                order_id = str(row["order_id"])
                live_state["alerts"][order_id] = {
                    "alerte": str(row["alerte"]),
                    "order_id": order_id,
                    "customer_id": str(row["customer_id"] or ""),
                    "montant_euros": float(row["montant_euros"] or 0.0),
                    "payment_type": str(row["payment_type"] or ""),
                    "timestamp": str(row["timestamp"] or ""),
                }
            persist_snapshot()

    # 6. Sortie des calculs par fenêtre (mode Update -> console + JSON temps réel)
    query_metrics = windowed_metrics.writeStream \
        .queryName("metriques_fenetres") \
        .outputMode("update") \
        .foreachBatch(handle_windows_batch) \
        .start()

    # 7. Sortie des alertes immédiates (mode Append -> console + JSON temps réel)
    query_alerts = high_value_alerts.writeStream \
        .queryName("alertes_commandes") \
        .outputMode("append") \
        .foreachBatch(handle_alerts_batch) \
        .start()

    print(f"Connecté à Kafka ({kafka_servers}) - En attente d'événements...")
    spark.streams.awaitAnyTermination()

if __name__ == "__main__":
    main()