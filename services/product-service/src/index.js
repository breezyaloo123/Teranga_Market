const express = require('express');
const dotenv = require('dotenv');
const path = require('path');
const http = require('http');
const cors = require('cors');

// 1. Imports Apollo Server
const { ApolloServer } = require('@apollo/server');
const { expressMiddleware } = require('@as-integrations/express4');
const { ApolloServerPluginDrainHttpServer } = require('@apollo/server/plugin/drainHttpServer');
const { GraphQLError } = require('graphql');
const { setupHttpMetrics } = require('../../../observability/metrics');

// 2. Import de vos schémas et résolveurs GraphQL
const typeDefs = require('./graphql/graphql');
const resolvers = require('./graphql/resolver');

dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

const stockRoutes = require('./routes/stockRoutes');
const warehouseRoutes = require('./routes/warehouseRoutes');
const catalogRoutes = require('./routes/catalogRoutes');

const connectDB = require('./config/db');
const { connectPostgres } = require('./config/postgres');
const { userFromAuthorization } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 5002;

setupHttpMetrics(app, 'product-service');

// Création du serveur HTTP requis par Apollo Server pour un arrêt propre (graceful shutdown)
const httpServer = http.createServer(app);

app.use(cors());
app.use(express.json());

app.get('/health', async (_req, res) => {
  try {
    await connectPostgres();
    return res.json({ status: 'ok', service: 'product-service' });
  } catch {
    return res.status(503).json({ status: 'degraded', service: 'product-service' });
  }
});

// Routes REST existantes
app.use('/api', catalogRoutes);       // Catalogue MongoDB
app.use('/api', stockRoutes);         // Stock PostgreSQL
app.use('/api', warehouseRoutes);     // Entrepôts PostgreSQL

// Fonction de démarrage du serveur
const startServer = async () => {
  try {
    // Connexions aux bases de données
    await connectDB();
    await connectPostgres();

    // 3. Initialisation et démarrage d'Apollo Server
    const server = new ApolloServer({
      typeDefs,
      resolvers,
      plugins: [ApolloServerPluginDrainHttpServer({ httpServer })],
    });

    await server.start();

    // 4. Intégration du middleware GraphQL sur la route /graphql
    app.use(
      '/graphql',
      cors(),
      express.json(),
      expressMiddleware(server, {
        context: async ({ req }) => {
          if (!req.headers.authorization) return { user: null };
          try {
            return { user: userFromAuthorization(req.headers.authorization) };
          } catch {
            throw new GraphQLError('Jeton JWT invalide ou expiré.', {
              extensions: { code: 'UNAUTHENTICATED' },
            });
          }
        },
      })
    );

    app.use((_req, res) => {
      res.status(404).json({ error: 'not_found', message: 'Route inconnue.' });
    });

    // eslint-disable-next-line no-unused-vars
    app.use((error, _req, res, _next) => {
      console.error('Erreur Product Service :', error.message);
      if (['23503', '23514', '22P02'].includes(error.code)) {
        return res.status(400).json({ error: 'bad_request', message: 'Référence ou valeur métier invalide.' });
      }
      if (error.code === '23505') {
        return res.status(409).json({ error: 'conflict', message: 'Cette ressource existe déjà.' });
      }
      return res.status(500).json({ error: 'internal_error', message: 'Erreur interne.' });
    });

    // 5. Utiliser httpServer.listen au lieu de app.listen
    httpServer.listen(PORT, () => {
      console.log(`Product Service démarré sur : http://localhost:${PORT}`);
      console.log(`GraphQL Sandbox disponible sur : http://localhost:${PORT}/graphql`);
    });
  } catch (error) {
    console.error('Impossible de démarrer le serveur :', error.message);
    process.exit(1);
  }
};

startServer();
