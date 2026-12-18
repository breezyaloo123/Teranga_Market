'use strict';
const crypto = require('crypto');
const client = require('prom-client');
const logger = require('../utils/logger');
const { name } = require('../../package.json');
const { createMetricsMiddleware } = require('../../../../observability/metrics');

// Identifiant de requête (x-request-id), journal par requête et métriques Prometheus (teranga_*).
function observability() {
  const { middleware: promMiddleware, metricsHandler } = createMetricsMiddleware(name, client);

  const middleware = (req, res, next) => {
    req.id = req.get('x-request-id') || crypto.randomUUID();
    res.set('x-request-id', req.id);
    req.log = logger.child({ reqId: req.id });
    res.on('finish', () => {
      req.log.info({ method: req.method, url: req.originalUrl, status: res.statusCode }, 'requête');
    });
    promMiddleware(req, res, next);
  };

  return { middleware, metricsHandler };
}

module.exports = { observability };
