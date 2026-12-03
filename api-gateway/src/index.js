const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const dotenv = require('dotenv');
const { createProxyMiddleware } = require('http-proxy-middleware');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const app = express();
const port = Number(process.env.PORT || 5000);

const services = {
  auth: process.env.AUTH_SERVICE_URL || 'http://localhost:5001',
  product: process.env.PRODUCT_SERVICE_URL || 'http://localhost:5002',
  order: process.env.ORDER_SERVICE_URL || 'http://localhost:5003',
  payment: process.env.PAYMENT_SERVICE_URL || 'http://localhost:5004',
};

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(morgan('combined'));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'api-gateway' });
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
