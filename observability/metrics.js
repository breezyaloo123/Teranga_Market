function resolvePromClient(explicitClient) {
  if (explicitClient) return explicitClient;
  try {
    return require('@prometheus-io/client');
  } catch {
    return require('prom-client');
  }
}

function normalizedRoute(req) {
  const rawPath = (req.originalUrl || req.url || '/').split('?')[0];
  const segments = rawPath.split('/').map((segment) => {
    if (!segment) return segment;
    if (/^\d+$/.test(segment)) return ':id';
    if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(segment)) return ':id';
    if (/^(DEMO|TEST|STREAM)-/i.test(segment)) return ':id';
    return segment;
  });
  return segments.join('/') || '/';
}

function createMetricsMiddleware(serviceName, explicitClient) {
  const client = resolvePromClient(explicitClient);
  const registry = new client.Registry();
  client.collectDefaultMetrics({
    register: registry,
    prefix: 'teranga_node_',
  });

  const serviceInfo = new client.Gauge({
    name: 'teranga_service_info',
    help: 'Information statique du microservice Teranga Market.',
    labelNames: ['service'],
    registers: [registry],
  });
  serviceInfo.set({ service: serviceName }, 1);

  const requests = new client.Counter({
    name: 'teranga_http_requests_total',
    help: 'Nombre total de réponses HTTP.',
    labelNames: ['method', 'route', 'status_code'],
    registers: [registry],
  });

  const duration = new client.Histogram({
    name: 'teranga_http_request_duration_seconds',
    help: 'Durée des requêtes HTTP en secondes.',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
  });

  const inFlight = new client.Gauge({
    name: 'teranga_http_requests_in_flight',
    help: 'Nombre de requêtes HTTP actuellement en cours.',
    registers: [registry],
  });

  const metricsHandler = async (_req, res, next) => {
    try {
      res.set('Content-Type', registry.contentType);
      res.end(await registry.metrics());
    } catch (error) {
      next(error);
    }
  };

  const middleware = (req, res, next) => {
    const start = process.hrtime.bigint();
    inFlight.inc();
    let recorded = false;

    const record = () => {
      if (recorded) return;
      recorded = true;
      inFlight.dec();

      const labels = {
        method: req.method,
        route: normalizedRoute(req),
        status_code: String(res.statusCode),
      };
      const elapsedSeconds = Number(process.hrtime.bigint() - start) / 1e9;
      requests.inc(labels);
      duration.observe(labels, elapsedSeconds);
    };

    res.once('finish', record);
    res.once('close', record);
    next();
  };

  return { middleware, metricsHandler, registry };
}

function setupHttpMetrics(app, serviceName, explicitClient) {
  const { middleware, metricsHandler, registry } = createMetricsMiddleware(serviceName, explicitClient);
  // Cette route est déclarée avant le middleware afin qu'un scrape ne se mesure pas lui-même.
  app.get('/metrics', metricsHandler);
  app.use(middleware);
  return registry;
}

module.exports = { setupHttpMetrics, createMetricsMiddleware };
