const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const dotenv = require('dotenv');
const fs = require('fs');
const YAML = require('yaml');
const swaggerUi = require('swagger-ui-express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const { setupHttpMetrics } = require('../../observability/metrics');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const app = express();
const port = Number(process.env.PORT || 5000);

setupHttpMetrics(app, 'api-gateway');

const services = {
  auth: process.env.AUTH_SERVICE_URL || 'http://localhost:5001',
  product: process.env.PRODUCT_SERVICE_URL || 'http://localhost:5002',
  order: process.env.ORDER_SERVICE_URL || 'http://localhost:5003',
  payment: process.env.PAYMENT_SERVICE_URL || 'http://localhost:5004',
};

const openapiPath = path.resolve(__dirname, '..', 'openapi', 'teranga-market.yaml');
const openapiDocument = YAML.parse(fs.readFileSync(openapiPath, 'utf8'));

app.use(
  '/docs',
  helmet({ contentSecurityPolicy: false }),
  swaggerUi.serve,
  swaggerUi.setup(openapiDocument, {
    customSiteTitle: 'Teranga Market — API',
    swaggerOptions: {
      displayRequestDuration: true,
      persistAuthorization: true,
    },
  })
);

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(morgan('combined'));

app.get('/openapi.json', (_req, res) => {
  res.json(openapiDocument);
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'api-gateway' });
});

// Santé agrégée de la plateforme pour l'onglet Observabilité.
// Chaque service est interrogé en parallèle avec un délai maximal : un service lent ou arrêté
// apparaît « down » au lieu de bloquer la réponse. Aucune valeur n'est simulée.
const HEALTH_TIMEOUT_MS = 2000;

async function probeService(name, baseUrl) {
  const startedAt = Date.now();
  try {
    const response = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    const body = await response.json().catch(() => null);
    return {
      service: name,
      status: response.ok && body?.status === 'ok' ? 'up' : 'degraded',
      http_status: response.status,
      latency_ms: Date.now() - startedAt,
    };
  } catch (error) {
    return {
      service: name,
      status: 'down',
      http_status: null,
      latency_ms: Date.now() - startedAt,
      reason: error.name === 'TimeoutError' ? 'timeout' : 'unreachable',
    };
  }
}

app.get('/v1/platform/health', async (_req, res) => {
  const checks = await Promise.all(
    Object.entries(services).map(([name, baseUrl]) => probeService(`${name}-service`, baseUrl))
  );
  const allUp = checks.every((check) => check.status === 'up');
  res.status(allUp ? 200 : 503).json({
    status: allUp ? 'ok' : 'degraded',
    checked_at: new Date().toISOString(),
    services: [{ service: 'api-gateway', status: 'up', http_status: 200, latency_ms: 0 }, ...checks],
  });
});

function proxyTo(target, rewriteOriginalUrl = (url) => url) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite: (_path, req) => rewriteOriginalUrl(req.originalUrl),
    on: {
      error(error, _req, res) {
        console.error(`[gateway] ${target} indisponible: ${error.message}`);
        if (!res.headersSent) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
        }
        res.end(JSON.stringify({
          error: 'bad_gateway',
          message: 'Le service demandé est temporairement indisponible.',
        }));
      },
    },
  });
}

// Les routes déjà normalisées sont transmises sans modifier leur chemin.
app.use('/v1/auth', proxyTo(services.auth));
app.use('/v1/orders', proxyTo(services.order));
app.use('/v1/payments', proxyTo(services.payment));

// Le Product Service conserve actuellement ses routes REST historiques sous /api.
app.use('/v1/products', proxyTo(services.product,
  (url) => url.replace(/^\/v1\/products/, '/api/products')));
app.use('/v1/stocks', proxyTo(services.product,
  (url) => url.replace(/^\/v1\/stocks/, '/api/stocks')));
app.use('/v1/warehouses', proxyTo(services.product,
  (url) => url.replace(/^\/v1\/warehouses/, '/api/warehouses')));
app.use('/graphql', proxyTo(services.product));

app.use((_req, res) => {
  res.status(404).json({ error: 'not_found', message: 'Route inconnue sur la Gateway.' });
});

app.listen(port, () => {
  console.log(`API Gateway démarrée sur http://localhost:${port}`);
});
