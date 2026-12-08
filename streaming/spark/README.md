# Streaming distribue — Kafka, Spark Structured Streaming et Delta Lake

Ce pipeline traite les événements `ORDER_CREATED` publiés par l'Order Service.

```text
Order Service -> Kafka -> Spark Structured Streaming -> Delta Lake -> RustFS
```

## Correspondance des zones

Le dépôt utilisait déjà les noms `landing`, `bronze`, `silver` et `gold`. Ils correspondent aux quatre zones demandées dans l'énoncé :

| Zone de l'énoncé | Bucket RustFS | Contenu |
| --- | --- | --- |
| raw | `landing` | message Kafka brut et métadonnées topic/partition/offset |
| staging | `bronze` | JSON parsé, contrôles qualité et erreurs explicites |
| curated | `silver` | commandes valides et dédupliquées par `order_id` |
| consumption | `gold` | indicateurs par fenêtre d'une minute et statut |

Les quatre sorties sont de vraies tables Delta (Parquet + journal `_delta_log`), et non de simples fichiers JSON.

## Démarrage

Depuis la racine du dépôt :

```bash
docker compose --profile streaming up -d spark-streaming
docker compose logs -f spark-streaming
```

Le premier démarrage télécharge les connecteurs Maven. Il peut prendre quelques minutes. Les démarrages suivants utilisent le volume `spark-ivy`.

Envoyer ensuite une vraie commande via l'API authentifiée (`npm run demo:professor`) ou un événement technique (`npm run demo:streaming`). Puis vérifier les tables :

```bash
npm run spark:verify
```

Pour contrôler une commande précise :

```bash
VERIFY_ORDER_ID=identifiant-de-la-commande npm run spark:verify
```

## Concepts à expliquer à la soutenance

- **Micro-lot** : Spark regroupe pendant quelques secondes les nouveaux messages avant de les traiter.
- **Window** : les indicateurs sont regroupés par fenêtres temporelles d'une minute.
- **Watermark** : Spark accepte deux minutes de retard, puis peut libérer l'état des anciennes fenêtres.
- **État** : Spark mémorise les `order_id` déjà rencontrés pour dédupliquer la zone curated.
- **Checkpoint** : offsets Kafka et progression sont conservés dans le volume `spark-checkpoints`. Après un redémarrage, le job reprend au bon endroit.
- **Exactly-once** : Kafka est une source rejouable, Delta enregistre chaque commit atomiquement, et l'agrégat utilise un `MERGE` idempotent. Un micro-lot rejoué ne doit donc pas doubler une commande.
- **Time travel** : le journal Delta garde les versions de chaque table. `verify_stream.py` affiche la dernière version, qui peut ensuite être relue avec `versionAsOf`.

## Test de reprise après panne

1. Notez l'identifiant d'une commande et exécutez `VERIFY_ORDER_ID=... npm run spark:verify` : il doit apparaître une fois.
2. Redémarrez Spark avec `docker compose restart spark-streaming`.
3. Attendez la ligne `Pipeline Spark actif`, puis relancez la vérification.
4. La commande doit toujours apparaître une seule fois : le checkpoint a empêché un retraitement complet.

Les checkpoints font partie de l'état d'exécution. Ne supprimez pas le volume `spark-checkpoints` pendant ce test.
