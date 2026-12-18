'use strict';
const path = require('path');
require('dotenv').config({
  path: path.resolve(__dirname, '../.env')
});
const express = require('express');
const logger = require('./utils/logger');
const { observability } = require('./middleware/observability');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { connectKafkaProducer, disconnectKafkaProducer } = require('./kafka/kafkaProducer');
const routes = require('./routes/orderRoutes');

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET manquant (voir .env.example)');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '100kb' }));

const obs = observability();
app.use(obs.middleware);
app.get('/health', (_req, res) => res.json({ status: 'ok', service: require('../package.json').name }));
app.get('/metrics', obs.metricsHandler);

app.use('/v1', routes);

app.use(notFound);
app.use(errorHandler);

if (require.main === module) {
  const port = Number(process.env.PORT || 3001);
  app.listen(port, () => {
    logger.info({ port }, 'service démarré');
    connectKafkaProducer().catch(() => {});
  });
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      disconnectKafkaProducer().finally(() => process.exit(0));
    });
  }
}

module.exports = app;