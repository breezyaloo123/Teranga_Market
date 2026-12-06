const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const dotenv = require('dotenv');
const path = require('path');
const { createProxyMiddleware } = require('http-proxy-middleware');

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

// Vérification JWT centrale avant routage vers les microservices
app.use(['/api', '/graphql'], authenticateGateway);

app.use(
  createProxyMiddleware({
    target: AUTH_SERVICE_URL,
    changeOrigin: true,
    pathFilter: ['/api/users', '/api/roles', '/api/auth', '/api/admin', '/v1/auth', '/v1/admin'],
    pathRewrite: (path) => path
      .replace(/^\/api\/users\/login(?=\/|\?|$)/, '/v1/auth/login')
      .replace(/^\/api\/auth(?=\/|\?|$)/, '/v1/auth')
      .replace(/^\/api\/admin(?=\/|\?|$)/, '/v1/admin')
      .replace(/^\/api\/users(?=\/|\?|$)/, '/v1/admin/users')
      .replace(/^\/api\/roles(?=\/|\?|$)/, '/v1/admin/roles'),
  })
);

app.use(
  createProxyMiddleware({
    target: PRODUCT_SERVICE_URL,
    changeOrigin: true,
    pathFilter: ['/graphql', '/api/products', '/api/createproducts', '/api/stocks', '/api/warehouses'],
  })
);

app.use(
  createProxyMiddleware({
    target: ORDER_SERVICE_URL,
    changeOrigin: true,
    pathFilter: ['/api/orders', '/v1/orders'],
    pathRewrite: (path) => path.replace(/^\/api(?=\/)/, '/v1'),
  })
);

app.use(
  createProxyMiddleware({
    target: PAYMENT_SERVICE_URL,
    changeOrigin: true,
    pathFilter: ['/api/payments', '/v1/payments'],
    pathRewrite: (path) => path.replace(/^\/api(?=\/)/, '/v1'),
  })
);

app.use(
  createProxyMiddleware({
    target: INVENTORY_SERVICE_URL,
    changeOrigin: true,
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
