const express = require('express');
const fs = require('fs');
const http = require('http');
const net = require('net');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const dotenv = require('dotenv');
const path = require('path');
const { createProxyMiddleware } = require('http-proxy-middleware');
const promClient = require('prom-client');
const { setupHttpMetrics } = require('../../observability/metrics');

// Chargement des variables d'environnement
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET manquant : renseigne-le dans le fichier .env de l'API Gateway.");
  process.exit(1);
}

const { authenticateGateway } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 5000;

// URLs des microservices
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL || 'http://localhost:3004';
const PRODUCT_SERVICE_URL = process.env.PRODUCT_SERVICE_URL || 'http://localhost:5002';
const INVENTORY_SERVICE_URL = process.env.INVENTORY_SERVICE_URL || 'http://localhost:3002';
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://localhost:3001';
const PAYMENT_SERVICE_URL = process.env.PAYMENT_SERVICE_URL || 'http://localhost:3003';

// Middlewares globaux
app.use(helmet());
app.use(morgan('dev'));
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
    credentials: true,
  })
);
setupHttpMetrics(app, 'api-gateway', promClient);

// Route d'accueil (Dashboard API Gateway - publique)
app.get('/', (_req, res) => {
  res.json({
    message: 'Bienvenue sur l’API Gateway E-commerce !',
    public_routes: {
      health: 'GET /health',
      register: 'POST /api/users (ou POST /api/auth/register)',
      login: 'POST /api/users/login (ou POST /api/auth/login)',
    },
    protected_routes_require_bearer_token: {
      profile: 'GET /api/users/me',
      users: 'GET /api/users',
      roles: 'GET /api/roles',
      products_rest: 'GET /api/products',
      graphql: 'POST /graphql',
      orders: 'GET /api/orders',
      payments: 'GET /api/payments',
    },
  });
});

// Route de santé (publique)
app.get('/health', (_req, res) => {
  res.json({
    status: 'OK',
    gateway: 'E-commerce API Gateway',
    timestamp: new Date().toISOString(),
    services: {
      auth: AUTH_SERVICE_URL,
      product: PRODUCT_SERVICE_URL,
      inventory: INVENTORY_SERVICE_URL,
      order: ORDER_SERVICE_URL,
      payment: PAYMENT_SERVICE_URL,
    },
  });
});

// Santé agrégée de tous les microservices (utilisée par le dashboard d'observabilité)
app.get('/v1/platform/health', async (_req, res) => {
  const targets = [
    { service: 'auth-service', url: `${AUTH_SERVICE_URL}/health` },
    { service: 'product-service', url: `${PRODUCT_SERVICE_URL}/health` },
    { service: 'inventory-service', url: `${INVENTORY_SERVICE_URL}/health` },
    { service: 'order-service', url: `${ORDER_SERVICE_URL}/health` },
    { service: 'payment-service', url: `${PAYMENT_SERVICE_URL}/health` },
  ];

  const checks = await Promise.all(
    targets.map(async ({ service, url }) => {
      const start = Date.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3000);
      try {
        const resp = await fetch(url, { signal: ctrl.signal });
        const latency_ms = Date.now() - start;
        if (!resp.ok) {
          return { service, status: 'degraded', latency_ms };
        }
        const body = await resp.json().catch(() => ({}));
        return { service, status: body?.status === 'degraded' ? 'degraded' : 'up', latency_ms };
      } catch (err) {
        return {
          service,
          status: 'down',
          latency_ms: Date.now() - start,
          reason: err.name === 'AbortError' ? 'timeout' : 'unreachable',
        };
      } finally {
        clearTimeout(timer);
      }
    })
  );

  const allUp = checks.every((c) => c.status === 'up');
  res.status(allUp ? 200 : 503).json({
    status: allUp ? 'ok' : 'degraded',
    checked_at: new Date().toISOString(),
    services: checks,
  });
});

// Vérification JWT centrale avant routage vers les microservices
app.use(['/api', '/v1', '/graphql'], authenticateGateway);

const SPARK_UI_URL = (process.env.SPARK_UI_URL || 'http://localhost:4040').replace(/\/$/, '');
const KAFKA_BROKER = process.env.KAFKA_BROKER || 'localhost:9092,localhost:9094,localhost:9096';
const SPARK_METRICS_PATH = path.resolve(__dirname, '../../services/scripts/spark_live_metrics.json');
const STAFF_ROLES = ['admin', 'analyst', 'logistics', 'catalog_manager'];

function checkSingleBroker(broker) {
  const [host, rawPort] = broker.split(':');
  const port = Number(rawPort || 9092);
  const start = Date.now();
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: host || 'localhost', port });
    let settled = false;
    const finish = (status) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({ status, broker, latency_ms: Date.now() - start });
    };
    socket.setTimeout(1200);
    socket.once('connect', () => finish('up'));
    socket.once('timeout', () => finish('down'));
    socket.once('error', () => finish('down'));
  });
}

async function checkTcpBroker(brokerList) {
  const brokers = String(brokerList || 'localhost:9092')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const results = await Promise.all(brokers.map(checkSingleBroker));
  const upResults = results.filter((r) => r.status === 'up');
  const avgLatency = upResults.length > 0
    ? Math.round(upResults.reduce((acc, r) => acc + r.latency_ms, 0) / upResults.length)
    : results[0]?.latency_ms || 0;
  return {
    status: upResults.length > 0 ? 'up' : 'down',
    broker: brokers.join(', '),
    brokers_up: upResults.length,
    brokers_total: results.length,
    topic: 'market.orders',
    latency_ms: avgLatency,
  };
}

async function checkSparkUi() {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1500);
  try {
    const resp = await fetch(`${SPARK_UI_URL}/api/v1/applications`, { signal: ctrl.signal });
    if (!resp.ok) return { status: 'down', ui_url: SPARK_UI_URL, active: false };
    const apps = await resp.json();
    const activeApp = Array.isArray(apps) ? apps.find((a) => a.attempts?.some((at) => !at.completed)) || apps[0] : null;
    return {
      status: activeApp ? 'up' : 'down',
      ui_url: SPARK_UI_URL,
      app_id: activeApp?.id || null,
      app_name: activeApp?.name || null,
      active: Boolean(activeApp),
    };
  } catch {
    return { status: 'down', ui_url: SPARK_UI_URL, active: false };
  } finally {
    clearTimeout(timer);
  }
}

// Métriques temps réel Kafka + Spark Streaming (réservé à l'équipe Market)
app.get('/v1/analytics/streaming', async (req, res) => {
  const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
  if (!roles.some((r) => STAFF_ROLES.includes(r))) {
    return res.status(403).json({
      error: 'forbidden',
      message: 'Rôle insuffisant pour consulter les métriques temps réel.',
    });
  }

  const [kafka, spark, rawSnapshot] = await Promise.all([
    checkTcpBroker(KAFKA_BROKER),
    checkSparkUi(),
    fs.promises.readFile(SPARK_METRICS_PATH, 'utf8').catch(() => null),
  ]);

  let streaming = {
    updated_at: null,
    last_batch_id: null,
    windows: [],
    alerts: [],
  };
  if (rawSnapshot) {
    const normalizeUtcIso = (value) => {
      if (typeof value !== 'string') return value ?? null;
      const trimmed = value.trim();
      return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(trimmed)
        ? `${trimmed}Z`
        : trimmed;
    };
    try {
      const parsed = JSON.parse(rawSnapshot);
      streaming = {
        updated_at: normalizeUtcIso(parsed.updated_at),
        last_batch_id: parsed.last_batch_id ?? null,
        windows: Array.isArray(parsed.windows)
          ? parsed.windows.map((w) => ({
            ...w,
            window_start: normalizeUtcIso(w.window_start),
            window_end: normalizeUtcIso(w.window_end),
          }))
          : [],
        alerts: Array.isArray(parsed.alerts)
          ? parsed.alerts.map((a) => ({ ...a, timestamp: normalizeUtcIso(a.timestamp) }))
          : [],
      };
    } catch {
      // Snapshot en cours d'écriture ou illisible : repli sûr
    }
  }

  return res.json({ kafka, spark, streaming });
});

const proxyAgent = new http.Agent({ keepAlive: false });

function createServiceProxy(serviceName, target, options = {}) {
  return createProxyMiddleware({
    target,
    agent: proxyAgent,
    changeOrigin: true,
    proxyTimeout: 15000,
    timeout: 15000,
    ...options,
    on: {
      error(err, _req, res) {
        if (!res || typeof res.writeHead !== 'function') return;
        const isTimeout = err?.code === 'ETIMEDOUT' || err?.code === 'ESOCKETTIMEDOUT' || err?.code === 'ECONNABORTED';
        const statusCode = isTimeout ? 504 : 502;
        if (!res.headersSent) {
          res.status(statusCode).json({
            error: isTimeout ? 'gateway_timeout' : 'bad_gateway',
            message: `Le service ${serviceName} est temporairement indisponible (${err?.code || 'proxy_error'}).`,
          });
        } else {
          res.end();
        }
      },
      ...options.on,
    },
  });
}

app.use(
  createServiceProxy('auth-service', AUTH_SERVICE_URL, {
    pathFilter: ['/api/users', '/api/roles', '/api/auth', '/api/admin', '/v1/auth', '/v1/admin'],
    pathRewrite: (path) => path
      .replace(/^\/api\/users\/login(?=\/|\?|$)/, '/v1/auth/login')
      .replace(/^\/api\/users\/me(?=\/|\?|$)/, '/v1/auth/me')
      .replace(/^\/api\/auth(?=\/|\?|$)/, '/v1/auth')
      .replace(/^\/api\/admin(?=\/|\?|$)/, '/v1/admin')
      .replace(/^\/api\/users(?=\/|\?|$)/, '/v1/admin/users')
      .replace(/^\/api\/roles(?=\/|\?|$)/, '/v1/admin/roles'),
  })
);

app.use(
  createServiceProxy('product-service', PRODUCT_SERVICE_URL, {
    pathFilter: ['/graphql', '/api/products', '/api/createproducts', '/api/stocks', '/v1/stocks', '/api/warehouses'],
    pathRewrite: (path) => path.replace(/^\/v1\/stocks(?=\/|\?|$)/, '/api/stocks'),
  })
);

app.use(
  createServiceProxy('order-service', ORDER_SERVICE_URL, {
    pathFilter: ['/api/orders', '/v1/orders', '/api/promotions', '/v1/promotions'],
    pathRewrite: (path) => path.replace(/^\/api(?=\/)/, '/v1'),
  })
);

app.use(
  createServiceProxy('payment-service', PAYMENT_SERVICE_URL, {
    pathFilter: ['/api/payments', '/v1/payments'],
    pathRewrite: (path) => path.replace(/^\/api(?=\/)/, '/v1'),
  })
);

app.use(
  createServiceProxy('inventory-service', INVENTORY_SERVICE_URL, {
    pathFilter: ['/api/inventory', '/v1/inventory', '/v1/warehouses'],
    pathRewrite: (path) => path.replace(/^\/api(?=\/)/, '/v1'),
  })
);

// Gestion des routes inexistantes (404)
app.use((_req, res) => {
  res.status(404).json({ message: 'Route introuvable sur l’API Gateway' });
});

// Démarrage de l'API Gateway
app.listen(PORT, () => {
  console.log(`API Gateway active sur : http://localhost:${PORT}`);
  console.log(`   ➜ Auth Service      : http://localhost:${PORT}/api/users`);
  console.log(`   ➜ GraphQL Endpoint  : http://localhost:${PORT}/graphql`);
  console.log(`   ➜ Product Service   : http://localhost:${PORT}/api/products`);
  console.log(`   ➜ Order Service     : http://localhost:${PORT}/api/orders`);
  console.log(`   ➜ Payment Service   : http://localhost:${PORT}/api/payments`);
});
