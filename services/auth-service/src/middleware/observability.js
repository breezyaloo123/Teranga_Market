'use strict';
const crypto = require('crypto');
const client = require('prom-client');
const logger = require('../utils/logger');
const { name } = require('../../package.json');

// Identifiant de requête (x-request-id), journal par requête et métriques Prometheus.
function observability() {
  const registry = new client.Registry();
  client.collectDefaultMetrics({ register: registry });
  const duration = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Durée des requêtes HTTP',
    labelNames: ['service', 'method', 'route', 'status'],
    buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [registry],
  });

  const middleware = (req, res, next) => {
    req.id = req.get('x-request-id') || crypto.randomUUID();
    res.set('x-request-id', req.id);
    req.log = logger.child({ reqId: req.id });
    const stop = duration.startTimer();
    res.on('finish', () => {
      const route = req.route ? (req.baseUrl || '') + req.route.path : 'unmatched';
      stop({ service: name, method: req.method, route, status: res.statusCode });
      req.log.info({ method: req.method, url: req.originalUrl, status: res.statusCode }, 'requête');
    });
    next();
  };

  const metricsHandler = async (_req, res) => {
    res.set('content-type', registry.contentType);
    res.end(await registry.metrics());
  };

  return { middleware, metricsHandler };
}

module.exports = { observability };
