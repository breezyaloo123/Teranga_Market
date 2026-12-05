const path = require('path');
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const dotenv = require('dotenv');
const { setupHttpMetrics } = require('../../../observability/metrics');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const { connectPostgres, pool } = require('./config/db');
const { authenticate } = require('./middleware/auth');
const paymentRoutes = require('./routes/paymentRoutes');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET manque dans la configuration du Payment Service.');
  process.exit(1);
}

const app = express();
const port = Number(process.env.PORT || 5004);

setupHttpMetrics(app, 'payment-service');

app.use(cors());
app.use(express.json());
app.use(morgan('combined'));

app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ status: 'ok', service: 'payment-service' });
  } catch {
    return res.status(503).json({ status: 'degraded', service: 'payment-service' });
  }
});

app.use(['/v1/payments', '/api/payments'], authenticate, paymentRoutes);
app.use((_req, res) => res.status(404).json({ error: 'not_found', message: 'Route inconnue.' }));

// eslint-disable-next-line no-unused-vars
app.use((error, _req, res, _next) => {
  console.error('Erreur Payment Service :', error.message);
  if (error.code === 'ORDER_NOT_FOUND') {
    return res.status(404).json({ error: 'not_found', message: error.message });
  }
  if (error.code === 'INVALID_AMOUNT' || ['23503', '23514', '22P02'].includes(error.code)) {
    return res.status(400).json({ error: 'bad_request', message: error.message });
  }
  if (error.code === '23505') {
    return res.status(409).json({ error: 'conflict', message: 'Un paiement existe déjà pour cette commande.' });
  }
  return res.status(500).json({ error: 'internal_error', message: 'Erreur interne.' });
});

async function start() {
  try {
    await connectPostgres();
    app.listen(port, () => console.log(`Payment Service démarré sur http://localhost:${port}`));
  } catch (error) {
    console.error('Impossible de démarrer le Payment Service :', error.message);
    process.exit(1);
  }
}

start();
