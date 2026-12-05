# Architecture Microservices E-Commerce

Ce projet implémente l'architecture microservices modulaire pour une application e-commerce.

---

## 📐 Vue d'ensemble de l'Architecture

```
                +---------------------------------+
                |         Client Frontend         |
                |         (React 18 + Vite)       |
                |      http://localhost:5173      |
                +---------------------------------+
                                 |
                                 | Requêtes HTTP /api/*
                                 v
                +---------------------------------+
                |           API Gateway           |
                |        (Express + Proxy)        |
                |      http://localhost:5000      |
                +---------------------------------+
                 /               |               \
                /                |                \
               v                 v                 v
+-----------------------+ +--------------------+ +--------------------+
|     Auth Service      | |  Product Service   | |   Order Service    |
|  (JWT & Utilisateurs) | |(Catalogue & Stocks)| |(Paniers & Commande)|
| http://localhost:5001 | |http://localhost:5002| |http://localhost:5003|
+-----------------------+ +--------------------+ +--------------------+
                                                           |
                                                           | Appel HTTP inter-services
                                                           v
                                                 +--------------------+
                                                 |  Payment Service   |
                                                 | (Stripe / Factures)|
                                                 |http://localhost:5004|
                                                 +--------------------+
```

---

## 📁 Structure des Dossiers

```
Projet E-commerce/
├── client/                     # Frontend (React 18 + Vite, Port 5173)
│   ├── src/
│   │   ├── assets/             # Images, logos, styles statiques
│   │   ├── components/         # Composants UI réutilisables
│   │   ├── context/            # Contextes React (Auth, Panier)
│   │   ├── hooks/              # Custom hooks
│   │   ├── pages/              # Vues (Accueil, Produits, Panier, Connexion)
│   │   ├── services/           # Clients API (Axios)
│   │   ├── utils/              # Fonctions utilitaires
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── vite.config.js
│   ├── .env.example
│   └── package.json
│
├── services/
│   ├── api-gateway/            # Passerelle API & Reverse Proxy (Port 5000)
│   │   ├── src/
│   │   │   ├── config/         # Configuration des proxies & routes
│   │   │   ├── middleware/     # Auth check, logs, rate limiting
│   │   │   ├── routes/         # Routage vers microservices
│   │   │   └── index.js
│   │   ├── .env.example
│   │   └── package.json
│   │
│   ├── auth-service/           # Service Utilisateurs & JWT (Port 5001)
│   │   ├── src/
│   │   │   ├── config/         # Connexion DB
│   │   │   ├── controllers/    # Inscription, Connexion, Profil
│   │   │   ├── middleware/     # Validation JWT
│   │   │   ├── models/         # Modèle Utilisateur
│   │   │   ├── routes/         # Routes /auth/*
│   │   │   ├── utils/          # Hash password, tokens
│   │   │   └── index.js
│   │   ├── .env.example
│   │   └── package.json
│   │
│   ├── product-service/        # Service Catalogue & Stocks (Port 5002)
│   │   ├── src/
│   │   │   ├── config/         # Connexion DB
│   │   │   ├── controllers/    # CRUD Produits, Gestion Stock
│   │   │   ├── middleware/     # Validation, upload d'images
│   │   │   ├── models/         # Modèle Produit, Catégorie
│   │   │   ├── routes/         # Routes /products/*
│   │   │   └── index.js
│   │   ├── .env.example
│   │   └── package.json
│   │
│   ├── order-service/          # Service Paniers & Commandes (Port 5003)
│   │   ├── src/
│   │   │   ├── config/         # Connexion DB
│   │   │   ├── controllers/    # Gestion Panier & Commande
│   │   │   ├── middleware/     # Vérification droits
│   │   │   ├── models/         # Modèle Commande, Panier
│   │   │   ├── routes/         # Routes /orders/*
│   │   │   ├── services/       # Communication HTTP vers Payment Service
│   │   │   └── index.js
│   │   ├── .env.example
│   │   └── package.json
│   │
│   └── payment-service/        # Service Paiement & Facturation (Port 5004)
│       ├── src/
│       │   ├── config/         # Configuration Stripe
│       │   ├── controllers/    # Checkout Stripe, Webhooks, Factures
│       │   ├── middleware/     # Validation signature webhook
│       │   ├── models/         # Modèle Transaction, Facture
│       │   ├── routes/         # Routes /payments/*
│       │   └── index.js
│       ├── .env.example
│       └── package.json
│
├── docker-compose.yml          # Lancement de PostgreSQL & MongoDB
├── package.json                # Scripts d'orchestration globaux
└── .gitignore
```

---

## 📦 Packages installés par service

| Service | Port | Packages Clés |
|---|---|---|
| **Client Frontend** | `5173` | `react` (v18), `react-dom`, `react-router-dom`, `axios`, `lucide-react`, `vite` |
| **API Gateway** | `5000` | `express`, `http-proxy-middleware`, `cors`, `helmet`, `morgan`, `dotenv`, `nodemon` |
| **Auth Service** | `5001` | `express`, `jsonwebtoken`, `bcryptjs`, `pg` (PostgreSQL), `cors`, `dotenv`, `morgan`, `nodemon` |
| **Product Service** | `5002` | `express`, `graphql`, `graphql-http`, `mongoose` (MongoDB - collection `catalog`), `pg` (PostgreSQL), `cors`, `dotenv`, `morgan`, `nodemon` |
| **Order Service** | `5003` | `express`, `axios` (appels inter-services), `pg` (PostgreSQL), `cors`, `dotenv`, `morgan`, `nodemon` |
| **Payment Service** | `5004` | `express`, `stripe`, `pg` (PostgreSQL), `cors`, `dotenv`, `morgan`, `nodemon` |

---

## 🚀 Commandes Utiles

### 1. Installer toutes les dépendances de tous les services :
```bash
npm run install:all
```

### 2. Lancer la base de données avec Docker :
```bash
docker-compose up -d
```

Avant le premier lancement, créez le fichier de configuration du service produit :
```powershell
Copy-Item services\product-service\.env.example services\product-service\.env
```
Le service produit ouvre une connexion à MongoDB et à PostgreSQL au démarrage. Vérifiez que `DATABASE_URL` dans ce fichier utilise le port et la base configurés dans `docker-compose.yml` (`localhost:5433/ecommerce_db`). Les routes actuelles du catalogue continuent d'utiliser MongoDB.

Le catalogue MongoDB est également accessible en GraphQL sur `http://localhost:5002/graphql` (les routes REST restent disponibles). Exemple de requête :
```graphql
query {
  products {
    id
    product_id
    name
    category
    price_cents
    status
    attributes {
      couleur
      vitesse
      electrique
    }
  }
}
```

#### Données synthétiques de démonstration

Pour tester localement un catalogue rempli, le Product Service fournit un seed manuel et idempotent. Les produits créés portent tous le préfixe `[DÉMO]` et utilisent une plage d'identifiants réservée. Le script refuse les bases distantes, n'efface aucune donnée et s'arrête s'il détecte une collision avec un produit non démo.

Depuis la racine du dépôt :

```bash
npm --prefix services/product-service run seed:demo -- --confirm-demo
```

Cette commande n'est jamais exécutée automatiquement au démarrage. Elle sert uniquement au développement et à la démonstration locale ; ces produits ne doivent pas être présentés comme des données commerciales réelles.

#### Parcours API authentifié demandé pour l'évaluation

Les services Auth et Order doivent partager exactement la même valeur `JWT_SECRET`. Après l'initialisation du schéma PostgreSQL, créez les deux clients locaux de démonstration :

```bash
npm --prefix services/auth-service run seed:demo
```

Le seed est idempotent et utilise deux comptes explicitement réservés à la démonstration. Le mot de passe peut être remplacé avec la variable `DEMO_CUSTOMER_PASSWORD`.

Une fois les services Auth (`5001`), Product (`5002`) et Order (`5003`) démarrés, lancez :

```bash
npm run demo:professor
```

Le script vérifie réellement :

- le catalogue public sans JWT : `200` ;
- le login de deux clients et la création de leurs JWT ;
- une création de commande sans JWT : `401` ;
- une création avec le JWT du client A : `201` ;
- l'utilisation du champ `sub` comme `customer_id`, même si le body essaie d'en fournir un autre ;
- la lecture par le client B de la commande du client A : `403` ;
- la lecture de la commande par son propriétaire : `200`.

#### API Gateway, inventaire et paiements

La Gateway écoute sur `http://localhost:5000` et fournit un point d'entrée unique :

| Route Gateway | Service cible | Accès |
|---|---|---|
| `/v1/auth/*` | Auth | login public, profil authentifié |
| `/v1/products/*` et `/graphql` | Product | catalogue public |
| `/v1/stocks/*` | Product / PostgreSQL | lecture publique, écriture avec rôle métier |
| `/v1/warehouses/*` | Product / PostgreSQL | lecture publique, écriture avec rôle métier |
| `/v1/orders/*` | Order | JWT obligatoire |
| `/v1/payments/*` | Payment | JWT obligatoire |

Les écritures de stock et d'entrepôt exigent un rôle `admin`, `logistics` ou `service_account`. Les colonnes exposées correspondent au schéma PostgreSQL : `warehouse_id`, `quantity_on_hand` et `quantity_reserved`.

Le Payment Service reprend toujours `amount_cents` depuis la commande PostgreSQL. Il n'accepte donc pas un montant décidé par le frontend. Seuls `admin` et `service_account` peuvent enregistrer ou modifier un paiement ; un client peut uniquement consulter ses propres paiements. Les statuts `captured` et `failed` mettent respectivement la commande à `paid` et `payment_failed` dans la même opération métier.

Cette API constitue un registre local des paiements pour la démonstration data. Elle ne prétend pas effectuer un débit Stripe. Un véritable débit nécessite une clé Stripe, la création d'un Payment Intent et la validation cryptographique d'un webhook avant d'enregistrer `captured`.

Les services Auth, Product, Order et Payment doivent utiliser exactement la même valeur `JWT_SECRET`. Les valeurs des fichiers `.env.example` sont des exemples et doivent être remplacées hors développement local.

#### Démonstration streaming et zone landing

Le `docker-compose.yml` démarre également un broker Apache Kafka en mode KRaft et un stockage objet RustFS S3-compatible. Le conteneur `kafka-init` crée le topic `market.orders` de manière idempotente.

Après `docker compose up -d`, lancez les services Auth, Product et Order, puis démarrez le worker dans un terminal séparé :

```bash
npm run stream:worker
```

Dans un autre terminal, exécutez :

```bash
npm run demo:streaming
```

Le test crée une vraie commande authentifiée, vérifie la publication de `ORDER_CREATED` dans Kafka, puis attend et relit le fichier JSON exact dans :

```text
landing/orders/year=AAAA/month=MM/day=JJ/STREAM-....json
```

Les buckets `landing`, `bronze`, `silver` et `gold` sont créés par le worker. La console RustFS locale est disponible sur `http://localhost:9001`. Les identifiants présents dans Docker sont réservés au développement local et doivent être remplacés avant toute exposition réseau.

Avec Node 24 ou 25, KafkaJS 2.2.4 peut afficher un avertissement `TimeoutNegativeWarning` connu, sans empêcher les échanges. Utilisez de préférence Node 22 LTS pour une démonstration sans cet avertissement.

#### Chargement historique des sept CSV

Les fichiers du dataset ne sont pas inclus dans le dépôt. Placez les sept fichiers réels dans `data/raw/` sans modifier leur nom :

```text
CUSTOMER.csv
STORE.csv
CHANNEL.csv
PROMOTION.csv
ORDER.csv
ORDER_ITEM.csv
PRICE_CHANGE.csv
```

Le pipeline suit deux étapes distinctes afin de ne pas perdre une valeur source invalide :

1. `load_staging.py` copie toutes les colonnes comme texte dans `staging.*_raw` et enregistre le nombre de lignes dans `staging.ingestion_runs`.
2. `03_transform_staging.sql` nettoie les types, recherche le prix applicable à la semaine de la commande, calcule les montants en centimes et déplace les données invalides dans `orders.rejected_records`.

Préparez une seule fois l'environnement Python et le schéma :

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r services/scripts/requirements.txt
npm run staging:schema
```

Puis vérifiez les noms et en-têtes avant toute écriture, chargez et transformez :

```bash
npm run staging:check
DATABASE_URL=postgresql://postgres:password@localhost:5433/ecommerce_db npm run staging:load
npm run staging:transform
```

La transformation est atomique : une erreur SQL annule le lot. Une commande contenant un article invalide est entièrement rejetée. Si aucun prix antérieur n'existe, le premier prix futur est utilisé et signalé par `staging.items_priced.price_backfilled = true` afin que ce choix reste vérifiable.

#### Promotion des événements dans le lakehouse objet

Après la démonstration streaming, ces commandes valident et promeuvent les vrais événements de `landing` vers `bronze`, `silver` et l'agrégat journalier `gold` :

```bash
npm run lakehouse:promote
npm run lakehouse:verify
```

La commande de vérification relit les objets stockés et contrôle leur contenu. Elle ne génère pas de données fictives.

#### Traitement distribué Spark et tables Delta

Le pipeline complet demandé par l'énoncé est disponible dans `streaming/spark/`. Il lit `market.orders` avec Spark Structured Streaming, applique validation, fenêtre, watermark et état, puis écrit quatre tables Delta dans RustFS :

```text
landing/raw -> bronze/staging -> silver/curated -> gold/consumption
```

Lancez-le et contrôlez les résultats avec :

```bash
npm run spark:up
npm run spark:logs
npm run spark:verify
```

Les offsets Kafka et l'état Spark sont persistés dans `spark-checkpoints`, ce qui permet de démontrer une reprise après redémarrage. Le guide pédagogique et le protocole de test se trouvent dans `streaming/spark/README.md`.

#### Observabilité Prometheus et Grafana

Les cinq applications Node exposent maintenant `/metrics`. Prometheus les collecte toutes les cinq secondes et Grafana fournit un dashboard préconfiguré avec disponibilité, débit, latence p95, erreurs 5xx, mémoire et requêtes en cours.

Après avoir démarré les applications avec `npm run dev`, lancez :

```bash
npm run observability:up
npm run observability:status
```

Prometheus est accessible sur `http://localhost:9090/targets` et Grafana sur `http://localhost:3000`. Le guide complet se trouve dans `observability/README.md`.

#### Documentation OpenAPI et Swagger

La surface REST exposée par la Gateway est décrite dans `api-gateway/openapi/teranga-market.yaml`. Lorsque la Gateway est démarrée, l'interface interactive est disponible sur :

```text
http://localhost:5000/docs/
```

Le contrat brut est également accessible sur `http://localhost:5000/openapi.json`. Vérifiez le fichier avant une démonstration avec :

```bash
npm run openapi:validate
```

Dans Swagger, utilisez `POST /v1/auth/login`, copiez `access_token`, puis cliquez sur **Authorize** pour tester les routes protégées.

### 3. Lancer tous les services simultanément :
```bash
npm run dev
```
*(Nécessite d'installer `concurrently` au préalable dans le dossier racine avec `npm install`)*
