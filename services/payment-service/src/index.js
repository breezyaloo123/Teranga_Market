// Point d'entrée du service Paiement
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET manquant : renseigne-le dans le fichier .env du service payment.');
  process.exit(1);
}

const { authenticate } = require('./middleware/auth');
const paymentRoutes = require('./routes/paymentRoutes');

const app = express();
const PORT = process.env.PORT || 5004;

app.use(cors());
app.use(express.json());
app.use(morgan('dev'));

// Santé du service (sans jeton)
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'payment-service' });
});

// Routes Paiement protégées par jeton JWT
app.use('/api/payments', authenticate, paymentRoutes);

app.listen(PORT, () => {
  console.log(`Payment Service démarré sur http://localhost:${PORT}`);
});
