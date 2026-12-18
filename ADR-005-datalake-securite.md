# ADR-005 — Architecture Data Lake (Médaillon), sécurité et protection des données

## Contexte
La plateforme collecte des données issues de plusieurs sources :
- flux temps réel Kafka (`market.orders`, événements `ORDER_CREATED` produits par `order-service`) ;
- données transactionnelles PostgreSQL (`orders`, `inventory`, et CSV historiques via `staging`) ;
- catalogue produits MongoDB (`ecommerce.catalog`).

Le Data Lake doit unifier ces sources dans une architecture performante, rejouable et conforme aux principes de sécurité et de protection des données personnelles (RGPD).

## Décision — Architecture Médaillon sur stockage S3 RustFS
Quatre buckets / zones distincts sont maintenus sur RustFS (API S3) :

| Zone | Bucket RustFS | Format | Rôle et qualité |
|---|---|---|---|
| **Raw** | `landing` | Delta Lake / JSON brut | Archive brute des messages Kafka avec métadonnées (`topic`, `partition`, `offset`, `ingested_at`). |
| **Staging** | `bronze` | Delta Lake / JSON validé | Parsing typé, contrôles qualité explicites (`validation_errors`, `is_valid`) sans perte de rejets. |
| **Curated** | `silver` | Delta Lake / JSON normalisé | Commandes valides, dédupliquées par `order_id` (`withWatermark` + `dropDuplicates`) et **pseudonymisées**. |
| **Consumption** | `gold` | Delta Lake / JSON agrégé | KPIs par fenêtre d'1 minute ([order_stream.py](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/streaming/spark/order_stream.py)) ou par jour partitionné `year=/month=/day=` ([promoteLakehouse.js](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/services/order-service/src/scripts/promoteLakehouse.js)). |

## Performance
- Stockage **Delta Lake (Parquet + journal `_delta_log`)** offrant compression colonnaire, commits ACID et Time Travel (`versionAsOf`).
- Agrégats `gold` mis à jour de manière idempotente via `MERGE` sur Delta Lake (`upsert_metrics`) et partitionnés par date pour limiter les lectures.
- Checkpointing Spark durable (`spark-checkpoints`) pour une reprise exacte après panne sans retraiter tout l'historique.

## Sécurité et protection des données (implémenté vs prérequis production)
1. **Pseudonymisation des données personnelles (PII) :**
   - Avant écriture en zones analytiques `silver` et `gold` (ainsi que dans les alertes temps réel `spark_streaming_orders.py`), `customer_id` est pseudonymisé de façon déterministe par HMAC/SHA-256 salé (`anon_<16 hex>`) via `LAKEHOUSE_PII_SALT` ([order_stream.py](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/streaming/spark/order_stream.py), [promoteLakehouse.js](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/services/order-service/src/scripts/promoteLakehouse.js), vérifié dans [verifyLakehouse.js](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/services/order-service/src/scripts/verifyLakehouse.js)).
   - Le pseudonymat déterministe préserve la justesse des comptages analytiques (`unique_customer_count`) sans exposer les identifiants clients bruts aux analystes.
2. **Séparation par zones et secrets :**
   - Isolation physique par buckets (`landing`, `bronze`, `silver`, `gold`).
   - En production (`NODE_ENV=production`), `LAKEHOUSE_PII_SALT`, `RUSTFS_ACCESS_KEY` et `RUSTFS_SECRET_KEY` doivent être injectés par environnement (plus de secret faible accepté sans erreur dans `promoteLakehouse.js`).
3. **Chiffrement en transit (TLS) et au repos (SSE-S3) :**
   - Support dynamique activable via environnement : `RUSTFS_SSL_ENABLED` (automatiquement `true` si `RUSTFS_ENDPOINT` commence par `https://` dans `order_stream.py`), `RUSTFS_SSE_ALGORITHM` (Spark S3A) et `RUSTFS_SSE_ENABLED=true` (`AES256` dans `promoteLakehouse.js`).
4. **Limites connues en développement local :**
   - Dans la configuration Docker locale ([docker-compose.yml](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/docker-compose.yml)), RustFS tourne en HTTP (`http://rustfs:9000`) sans KMS externe ni certificats TLS locaux. L'activation de HTTPS, d'un KMS et de politiques IAM par bucket reste obligatoire pour tout déploiement hors poste de développement.
