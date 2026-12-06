// Point d'entrée du service Auth
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET manquant : renseigne-le dans le fichier .env du service auth.');
  process.exit(1);
}

const userRoutes = require('./routes/userRoutes');
const rolesRoutes = require('./routes/rolesRoutes');

const { connectPostgres, pool } = require('./config/postgres');

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

// Santé du service (sans jeton)
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ status: 'ok', service: 'auth-service' });
  } catch (_err) {
    return res.status(503).json({ status: 'degraded', service: 'auth-service' });
  }
});

// Routes pour les utilisateurs et l'authentification
app.use('/api', userRoutes);

// Routes pour les rôles
app.use('/api', rolesRoutes);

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
