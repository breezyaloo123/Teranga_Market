# ADR-004 — Choix NoSQL (MongoDB) pour le catalogue produits

## Contexte
La plateforme Teranga Market manipule deux natures de données très différentes :
1. Les **commandes, stocks, paiements et utilisateurs**, fortement structurés et soumis à des contraintes d'intégrité ACID (gérés dans PostgreSQL, voir [ADR-001](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/ADR-001-postgresql-schemas.md)).
2. Le **catalogue produits** (`ecommerce.catalog`), exposé en lecture sur le storefront, via REST et GraphQL, avec des attributs spécifiques selon le type de produit (`couleur`, `vitesse`, `electrique`, métadonnées promotionnelles `black_friday`, `image_url`, etc.).

## Options considérées
| Option | Points forts | Points faibles |
|---|---|---|
| Tout stocker dans PostgreSQL (colonnes EAV ou `jsonb`) | Un seul SGBD à opérer | Modèle EAV lourd à joindre ; séparation moins nette entre catalogue descriptif et stock transactionnel |
| **MongoDB (base documentaire `ecommerce.catalog`)** | Schéma flexible pour attributs hétérogènes, lecture d'un produit en un document sans jointure, évolutions rapides (`black_friday`) | Pas de clé étrangère native vers `inventory.stock` (lien logique sur `product_id`) |
| Cassandra / DynamoDB | Forte scalabilité en écriture | Surdimensionné pour un catalogue de quelques centaines à milliers de références ; requêtes multi-critères (`category`, `status`) moins souples |

## Décision
- Utiliser **MongoDB** (`collection catalog`, schéma Mongoose dans [Catalog.js](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/services/product-service/src/models/Catalog.js)) pour le catalogue produits.
- Maintenir un **couplage hybride** avec PostgreSQL via la clé métier entière `product_id` :
  - le descriptif, les images et la configuration `black_friday` vivent dans MongoDB ;
  - les quantités en entrepôt et réservations transactionnelles vivent dans PostgreSQL (`inventory.stock`), résolues en lot dans GraphQL par `loadStockMap` ([resolver.js](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/services/product-service/src/graphql/resolver.js#L5-L25)).
- Indexer explicitement les axes de filtrage réels des API (`GraphQL` et `syncBlackFriday`) :
  - `{ product_id: 1 }` (`unique: true`) pour la recherche directe et le tri ;
  - `{ category: 1, status: 1, product_id: 1 }` pour le filtrage par catégorie et statut ;
  - `{ status: 1, 'black_friday.active': 1 }` pour les promotions Black Friday et mises à jour de masse.

## Mesures d'indexation (`explain('executionStats')` sur 204 documents)
| Requête | Avant (sans index dédié) | Après (avec index composés) |
|---|---|---|
| `{ category: 'Non classé', status: 'active' }` | `COLLSCAN` — 204 docs lus, 0 clé d'index (`3 ms`) | `IXSCAN` (`category_1_status_1_product_id_1`) — 5 docs lus pour 5 retournés (`3 ms`) |
| `{ status: 'active', 'black_friday.active': false }` | `COLLSCAN` — 204 docs lus (`1 ms`) | `IXSCAN` (`status_1_black_friday.active_1`) — 1 doc lu pour 1 retourné (`0 ms`) |

## Conséquences et limites
- Le ratio `totalDocsExamined / nReturned` passe de `51:1` à `1:1` sur le filtre catégorie/statut, ce qui garantit des temps stables si le catalogue grandit.
- En environnement Docker local ([docker-compose.yml](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/docker-compose.yml)), MongoDB tourne en nœud unique : en production, un Replica Set (3 nœuds) est requis pour la tolérance aux pannes et la haute disponibilité en lecture.
