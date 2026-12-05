# Observabilité Teranga Market

Cette pile collecte les métriques HTTP et système des cinq applications Node.js.

```text
Gateway + microservices -> /metrics -> Prometheus -> Grafana
```

## Démarrage

1. Redémarrer les applications Node après l'installation des dépendances :

   ```bash
   npm run dev
   ```

2. Dans un second terminal, démarrer l'observabilité :

   ```bash
   npm run observability:up
   ```

3. Ouvrir :

   - Prometheus : `http://localhost:9090/targets`
   - Grafana : `http://localhost:3000`
   - Dashboard : dossier **Teranga Market**, tableau **Teranga Market — Microservices**

Les identifiants Grafana locaux par défaut sont `admin` / `teranga-admin`. Définissez `GRAFANA_ADMIN_PASSWORD` avant toute utilisation hors d'un poste local.

## Ce qui est mesuré

- `teranga_http_requests_total` : volume par méthode, route et statut HTTP ;
- `teranga_http_request_duration_seconds` : histogramme de latence ;
- `teranga_http_requests_in_flight` : requêtes actuellement en cours ;
- `teranga_service_info` : identité du service ;
- `teranga_node_*` : mémoire, CPU, event loop et métriques du processus Node.js.

Les identifiants présents dans les URL sont remplacés par `:id` pour éviter une explosion du nombre de séries Prometheus.

## Vérification rapide

Après quelques appels API :

```bash
curl http://localhost:5000/health
curl http://localhost:5000/metrics
curl 'http://localhost:9090/api/v1/query?query=up'
```

Prometheus doit afficher `up = 1` pour chaque service réellement démarré. Un service arrêté reste visible avec `up = 0`, ce qui rend la panne démontrable.
