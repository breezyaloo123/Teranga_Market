const express = require('express');
const dotenv = require('dotenv');
const path = require('path');
const http = require('http');
const cors = require('cors');
const mongoose = require('mongoose');
const promClient = require('prom-client');
const { setupHttpMetrics } = require('../../../observability/metrics');
const { startSyncCron, runProductsSync } = require('./job/productJob');

// 1. Imports Apollo Server
const { ApolloServer } = require('@apollo/server');
const { expressMiddleware } = require('@as-integrations/express4');
const { ApolloServerPluginDrainHttpServer } = require('@apollo/server/plugin/drainHttpServer');

// 2. Import de vos schémas et résolveurs GraphQL
const typeDefs = require('./graphql/graphql');
const resolvers = require('./graphql/resolver');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET manquant : renseigne-le dans le fichier .env du service product.');
  process.exit(1);
}

const stockRoutes = require('./routes/stockRoutes');
const warehouseRoutes = require('./routes/warehouseRoutes');
const catalogRoutes = require('./routes/catalogRoutes');
const { authenticate, optionalAuthenticate } = require('./middleware/auth');

const connectDB = require('./config/db');
const { startMongoReconnectLoop } = require('./config/db');
const { connectPostgres, pool } = require('./config/postgres');

const app = express();
const PORT = process.env.PORT || 5002;

// Création du serveur HTTP requis par Apollo Server pour un arrêt propre (graceful shutdown)
const httpServer = http.createServer(app);

app.use(cors());
app.use(express.json());
setupHttpMetrics(app, 'product-service', promClient);

// Santé du service (sans jeton)
app.get('/health', async (_req, res) => {
  let postgresUp = false;
  try {
    await pool.query('SELECT 1');
    postgresUp = true;
  } catch (_err) {
    postgresUp = false;
  }

  const mongoUp = mongoose.connection.readyState === 1;
  const status = postgresUp || mongoUp ? 'ok' : 'degraded';

  return res.status(postgresUp || mongoUp ? 200 : 503).json({
    status,
    service: 'product-service',
    databases: {
      postgresql: postgresUp ? 'up' : 'down',
      mongodb: mongoUp ? 'up' : 'down',
    },
  });
});

// Routes REST protégées par jeton JWT
app.use('/api', authenticate, catalogRoutes);       // Catalogue (PostgreSQL + fallback MongoDB)
app.use('/api', authenticate, stockRoutes);         // Stock PostgreSQL
app.use('/api', authenticate, warehouseRoutes);     // Entrepôts PostgreSQL

// Fonction de démarrage du serveur
const startServer = async () => {
  try {
    // Connexions résilientes aux bases de données
    let mongoConnected = false;
    let postgresConnected = false;

    try {
      await connectDB();
      mongoConnected = true;
    } catch (err) {
      console.warn('MongoDB indisponible au démarrage :', err.message);
    }

    try {
      await connectPostgres();
      postgresConnected = true;
    } catch (err) {
      console.warn('PostgreSQL indisponible au démarrage (fallback MongoDB actif) :', err.message);
    }

    if (!mongoConnected && !postgresConnected) {
      throw new Error('Ni PostgreSQL ni MongoDB ne sont joignables.');
    }

    // Synchronisation initiale puis planification du batch quotidien
    if (mongoConnected && postgresConnected) {
      await runProductsSync();
    }
    startMongoReconnectLoop(async () => {
      if (postgresConnected) {
        await runProductsSync();
      }
    });
    startSyncCron();

    // 3. Initialisation et démarrage d'Apollo Server
    const server = new ApolloServer({
      typeDefs,
      resolvers,
      plugins: [ApolloServerPluginDrainHttpServer({ httpServer })],
    });

    await server.start();

    // 4. Intégration du middleware GraphQL (lectures publiques, mutations contrôlées par le resolver)
    app.use(
      '/graphql',
      cors(),
      express.json(),
      optionalAuthenticate,
      expressMiddleware(server, {
        context: async ({ req }) => ({ user: req.user }),
      })
    );

    // 5. Utiliser httpServer.listen au lieu de app.listen
    httpServer.listen(PORT, () => {
      console.log(`Product Service démarré sur : http://localhost:${PORT}`);
      console.log(`GraphQL Endpoint protégé sur : http://localhost:${PORT}/graphql`);
    });
  } catch (error) {
    console.error('Impossible de démarrer le serveur :', error.message);
    process.exit(1);
  }
};

startServer();
