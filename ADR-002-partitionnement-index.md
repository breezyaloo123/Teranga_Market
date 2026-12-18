# ADR-002 — Partitionnement des commandes par année et indexation


## Contexte
La table des commandes grossit avec l'activité (Market traite plusieurs millions d'événements par jour). Les requêtes courantes filtrent par période (ventes du jour, du mois) ou cherchent les lignes d'un produit. Il faut garder des temps de réponse stables et pouvoir archiver les anciennes données facilement.

## Options
| Option | Points forts | Points faibles |
|---|---|---|
| Une seule table | Simple | Les requêtes par date lisent toute la table ; l'archivage est coûteux |
| **Partition par année (`RANGE` sur `order_date`)** | PostgreSQL ne lit que l'année concernée ; archiver revient à détacher une partition | Clé primaire plus complexe |
| Partition par mois | Plus fin | 36 partitions et plus à gérer pour un volume encore modeste |
| Partition par hachage | Répartition régulière | Aucun élagage sur les dates |

## Décision
- `orders.orders` est partitionnée **par année** (`orders_2023` à `orders_2026`, plus une partition par défaut qui reste vide).
- `orders.order_items` porte aussi `order_date`, pour pouvoir référencer la table partitionnée.
- Index sur `order_items(product_id)` pour retrouver les lignes d'un produit, et sur les commandes par client, par magasin et par statut.

**Mesures `EXPLAIN (ANALYZE, BUFFERS)` sur les données chargées :**

| Test | Plan | Temps |
|---|---|---|
| Lignes d'un produit, sans index | Seq Scan parallèle, environ 13 900 blocs lus | 167,5 ms |
| Lignes d'un produit, avec index | Bitmap Index Scan, environ 90 blocs lus | 2,1 ms |
| Comptage sur toutes les commandes | Parallel Append + Parallel Index Only Scan sur les 4 partitions (422 blocs lus) | 146,051 ms |
| Comptage sur un mois | Index Only Scan sur une seule partition (`orders_2025`, 148 blocs lus) | 1,507 ms |

## Conséquences
- Gain mesuré : environ 80 fois plus rapide avec l'index sur `product_id`, et les requêtes datées ne lisent qu'une partition.
- **Honnêteté sur le volume :** avec environ 332 000 commandes, le gain du partitionnement reste modeste. Il se justifie surtout par la montée en charge visée et par l'archivage.
- La clé primaire devient (`order_id`, `order_date`) : PostgreSQL n'impose donc pas l'unicité de `order_id` seul entre partitions. Elle est garantie par l'application (identifiant généré par le service, idempotence du `POST`).
- Chaque index ralentit un peu les écritures et prend de la place : on n'indexe que ce que les API cherchent.
- Amélioration possible : la requête par mois a utilisé l'index (`status`, `order_date`) ; un index sur `order_date` seul serait plus adapté.
- Plan B : passer au partitionnement mensuel si les années deviennent trop volumineuses.

## Autres optimisations mesurées avant / après
1. **Résolution groupée du stock GraphQL (`loadStockMap`, 200 produits dans PostgreSQL) :**
   - Avant (200 requêtes séquentielles N+1) : **`76,29 ms`**
   - Après (1 requête batch `WHERE product_id = ANY($1)` dans [resolver.js](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/services/product-service/src/graphql/resolver.js#L5-L25)) : **`1,6 ms`** (accélération **x47,6**).
2. **Indexation du catalogue MongoDB (`catalog`, 204 documents dans [Catalog.js](file:///c:/Users/Lenovo/Downloads/Projet%20E-commerce/services/product-service/src/models/Catalog.js)) :**
   - Avant (`COLLSCAN` sur `{ category: 'Non classé', status: 'active' }`) : **204 documents examinés** pour 4 retournés (`totalKeysExamined = 0`, ratio 51:1).
   - Après (`IXSCAN` sur `category_1_status_1_product_id_1`) : **5 documents examinés** pour 5 retournés (`totalKeysExamined = 5`, ratio 1:1) ; sur `{ status: 'active', 'black_friday.active': false }`, `IXSCAN` (`status_1_black_friday.active_1`) passe à **`0 ms`** et **1 document examiné** contre 204 (`1 ms`) avant.
