# Architecture Microservices E-Commerce — Teranga Market

Ce projet implémente une plateforme e-commerce distribuée basée sur une architecture microservices, une API Gateway Express, une persistance polyglotte (PostgreSQL + MongoDB), du streaming temps réel (Kafka + Spark) et un Data Lakehouse en Médaillon (RustFS S3).

---

## 📐 Vue d'ensemble de l'Architecture

```text
                        +---------------------------------+
                        |         Client Frontend         |
                        |         (React 18 + Vite)       |
                        |      http://localhost:5173      |
                        +---------------------------------+
                                         |
                                         | HTTP REST / GraphQL + Bearer JWT
                                         v
                        +---------------------------------+
                        |           API Gateway           |
                        |   (Express + http-proxy-mw)     |
                        |      http://localhost:5000      |
                        +---------------------------------+
         /              /                |                \              \
        /              /                 |                 \              \
       v              v                  v                  v              v
+-------------+ +-------------+ +-----------------+ +---------------+ +---------------+
| Auth        | | Product     | | Inventory       | | Order         | | Payment       |
| Service     | | Service     | | Service         | | Service       | | Service       |
| :3004       | | :5002       | | :3002           | | :3001         | | :3003         |
+-------------+ +-------------+ +-----------------+ +---------------+ +---------------+
      |              |   \               |             /     |     \             |
      v              v    v              v            /      |      \            v
 [PG:5433]    [MongoDB] [PG:5433]   [PG:5433]        /       |       \      [PG:5433]
 (auth.*)     (:27017)  (lecture)   (inventory.*)   /        v        \     (payments.*)
                                                   /  [PG:5433]        \
                                                  /   (orders.*)        \
                                                 v                       v
                                    Appels Saga HTTP            [Cluster Kafka KRaft]
                                  (Stock :3002 / Paiement :3003) (3 brokers, RF = 2)
                                                               :9092, :9094, :9096
                                                                   /           \
                                                                  v             v
                                                        [Spark Streaming]  [RustFS S3 Lakehouse]
                                                        (UI :4040)         (API :9000 / UI :9001)
                                                                           landing/bronze/silver/gold
```

---

## 📁 Structure du dépôt

```text
Projet E-commerce/
├── client/                     # Frontend React 18 + Vite (Port 5173)
├── api-gateway/                # Passerelle API, auth JWT, santé & proxy (Port 5000)
├── services/
│   ├── auth-service/           # Authentification JWT & RBAC (Port 3004, PG auth.*)
│   ├── product-service/        # Catalogue MongoDB, GraphQL & synchro stocks (Port 5002)
│   ├── inventory-service/      # Entrepôts, stocks & réservations Saga (Port 3002, PG inventory.*)
│   ├── order-service/          # Commandes Saga, promos Black Friday & Lakehouse (Port 3001, PG orders.*)
│   ├── payment-service/        # Paiements idempotents (Port 3003, PG payments.*)
│   ├── scripts/                # Scripts Python ETL & spark_streaming_orders.py
│   ├── 01_schema_pgadmin.sql   # DDL PostgreSQL (4 schémas métier + partitionnement)
│   ├── 02_staging_schema.sql   # Tables brutes UNLOGGED pour ingestion CSV
│   └── 03_transform_staging.sql# Transformation ELT multi-sources & rejected_records
├── streaming/spark/            # Pipeline Spark Structured Streaming + Delta Lake (order_stream.py)
├── observability/              # Middleware Prometheus (/metrics) & tableaux Grafana
├── ADR-001 à ADR-005           # Architecture Decision Records (SQL, Index, ETL, NoSQL, Data Lake)
├── docker-compose.yml          # MongoDB, RustFS, Kafka (3 brokers RF=2) et Spark Streaming
└── package.json                # Orchestration globale (npm run dev, install:all, lakehouse:*)
```

---

## 📦 Services, ports et technologies

| Service / Infrastructure | Port(s) | Stockage / Rôle | Dépendances clés |
| :--- | :--- | :--- | :--- |
| **Client Frontend** | `5173` | Vitrine & espace Admin RBAC | `react` (v18), `react-router-dom`, `axios`, `lucide-react`, `vite` |
| **API Gateway** | `5000` | Reverse proxy, JWT `HS256`, `/v1/platform/health`, `/metrics` | `express`, `http-proxy-middleware`, `helmet`, `cors`, `jsonwebtoken`, `prom-client` |
| **Order Service** | `3001` | Saga de commande, promos Black Friday, Kafka & Lakehouse | `express`, `pg`, `kafkajs`, `zod`, `pino`, `prom-client`, `@aws-sdk/client-s3` |
| **Inventory Service** | `3002` | Entrepôts, stocks & réservations (`reserve/confirm/release`) | `express`, `pg`, `zod`, `pino`, `prom-client` |
| **Payment Service** | `3003` | Paiements uniques par commande (`402` si refus) | `express`, `pg`, `zod`, `pino`, `prom-client` |
| **Auth Service** | `3004` | JWT `access`/`refresh`, hachage `bcrypt` & gestion des rôles | `express`, `jsonwebtoken`, `bcryptjs`, `pg`, `zod`, `pino`, `prom-client` |
| **Product Service** | `5002` | Catalogue GraphQL Apollo + REST, fallback PG → MongoDB & cron | `express`, `@apollo/server`, `graphql`, `mongoose`, `pg`, `node-cron`, `prom-client` |
| **PostgreSQL 17** | `5433` | Base `market` (schémas `auth`, `orders`, `inventory`, `payments`, `staging`) | Service PostgreSQL local |
| **MongoDB 7** | `27017` | Base `ecommerce`, collection `catalog` (indexée) | Docker `mongo:7` |
| **Apache Kafka (KRaft)** | `9092`, `9094`, `9096` | Cluster 3 brokers (`RF = 2`, 3 partitions sur `market.orders`) | Docker `apache/kafka:latest` |
| **Spark Streaming** | `4040` | Traitement temps réel (fenêtre fixe 1 min, watermark 2 min) | Docker `apache/spark:3.5.3` |
| **RustFS (S3 Lakehouse)** | `9000` (API) / `9001` (UI) | Compartiments Médaillon `landing`, `bronze`, `silver`, `gold` | Docker `rustfs/rustfs:latest` |

---

## 🚀 Commandes Utiles

### 1. Installer toutes les dépendances
```powershell
npm install
npm run install:all
```

### 2. Démarrer l'infrastructure Docker (MongoDB, RustFS, Kafka 3 brokers, Spark)
```powershell
docker compose up -d
```

### 3. Démarrer toute la plateforme (Frontend, Gateway, 5 microservices et worker Lakehouse)
```powershell
npm run dev
```

### 4. Endpoints principaux à connaître
* **Boutique & Admin :** `http://localhost:5173`
* **API Gateway :** `http://localhost:5000` (`/v1/platform/health`, `/v1/analytics/streaming`, `/metrics`)
* **GraphQL (via Gateway) :** `http://localhost:5000/graphql` (et direct sur `http://localhost:5002/graphql`)
* **Spark UI :** `http://localhost:4040`
* **Console RustFS :** `http://localhost:9001`
