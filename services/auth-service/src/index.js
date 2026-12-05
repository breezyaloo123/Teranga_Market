// Point d'entrée du service Auth
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const morgan = require('morgan');
const path = require('path');
const { setupHttpMetrics } = require('../../../observability/metrics');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const userRoutes = require('./routes/userRoutes');
const rolesRoutes = require('./routes/rolesRoutes');
const authRoutes = require('./routes/authRoutes');

const { connectPostgres } = require('./config/postgres');

const app = express();
const PORT = process.env.PORT || 5001;

setupHttpMetrics(app, 'auth-service');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET manque : renseignez-le dans le fichier .env.');
  process.exit(1);
}

app.use(cors());
app.use(express.json());
app.use(morgan('combined'));

app.get('/health', async (_req, res) => {
  try {
    await connectPostgres();
    return res.json({ status: 'ok', service: 'auth-service' });
  } catch {
    return res.status(503).json({ status: 'degraded', service: 'auth-service' });
  }
});

app.use('/v1/auth', authRoutes);
app.use('/api/auth', authRoutes);

// Routes pour les utilisateurs
app.use('/api', userRoutes);

// Routes pour les rôles
app.use('/api', rolesRoutes);

app.use((_req, res) => res.status(404).json({ error: 'not_found', message: 'Route inconnue.' }));

// Démarrer le serveur après connexion à PostgreSQL
const startServer = async () => {
  try {
    await connectPostgres();
    app.listen(PORT, () => {
      console.log(`Auth Service démarré sur http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Impossible de démarrer le serveur :', error.message);
    process.exit(1);
  }
};

startServer();
