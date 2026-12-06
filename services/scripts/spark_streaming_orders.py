#!/usr/bin/env python3
"""
Script PySpark Streaming :
1. Lit en continu le flux des commandes depuis le topic Kafka 'market.orders'.
2. Calcule en temps réel des métriques agrégées par fenêtre temporelle (CA, volume).
3. Détecte instantanément les alertes sur les commandes à fort montant (> 500 €).
"""

import os
from pyspark.sql import SparkSession
from pyspark.sql.functions import from_json, col, window, expr, to_timestamp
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
        .withColumn("order_time", to_timestamp(col("timestamp")))

    # -------------------------------------------------------------
    # A. CALCUL TEMPS RÉEL PAR FENÊTRE (Windowing)
    # Agrégation par fenêtre glissante d'1 minute (glissement de 30s)
    # -------------------------------------------------------------
    windowed_metrics = parsed_df \
        .withWatermark("order_time", "2 minutes") \
        .groupBy(
            window(col("order_time"), "1 minute", "30 seconds")
        ) \
        .agg(
            expr("count(order_id) as nombre_commandes"),
            expr("round(sum(total_cents) / 100.0, 2) as ca_total_euros"),
            expr("round(avg(total_cents) / 100.0, 2) as panier_moyen_euros")
        )

    # -------------------------------------------------------------
    # B. DÉTECTION D'ALERTES EN TEMPS RÉEL (commandes > 500 €)
    # -------------------------------------------------------------
    high_value_alerts = parsed_df \
        .filter(col("total_cents") > 50000) \
        .select(
            expr("'ALERTE FORTE COMMANDE' as alerte"),
            col("order_id"),
            col("customer_id"),
            expr("round(total_cents / 100.0, 2) as montant_euros"),
            col("payment_type"),
            col("timestamp")
        )

    # 6. Sortie des calculs par fenêtre (mode Update)
    query_metrics = windowed_metrics.writeStream \
        .queryName("metriques_fenetres") \
        .outputMode("update") \
        .format("console") \
        .option("truncate", "false") \
        .start()

    # 7. Sortie des alertes immédiates (mode Append)
    query_alerts = high_value_alerts.writeStream \
        .queryName("alertes_commandes") \
        .outputMode("append") \
        .format("console") \
        .option("truncate", "false") \
        .start()

    print(f"Connecté à Kafka ({kafka_servers}) - En attente d'événements...")
    spark.streams.awaitAnyTermination()

if __name__ == "__main__":
    main()