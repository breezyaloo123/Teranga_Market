'use strict';
const { ZodError } = require('zod');
const { HttpError } = require('../utils/HttpError');

// Erreurs PostgreSQL -> réponses HTTP lisibles
const PG_ERRORS = {
  23505: [409, 'conflict', 'La ressource existe déjà'],
  23503: [422, 'invalid_reference', 'Référence inconnue (clé étrangère)'],
  23514: [422, 'constraint_violation', 'Valeur refusée par une contrainte de la base'],
  23502: [422, 'missing_value', 'Valeur obligatoire manquante'],
};

const notFound = (_req, res) =>
  res.status(404).json({ error: { code: 'not_found', message: 'Route inconnue' } });

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  let status = 500;
  let code = 'internal_error';
  let message = 'Erreur interne';
  let details;
  if (err instanceof HttpError) {
    ({ status, code, message, details } = err);
  } else if (err instanceof ZodError) {
    status = 400;
    code = 'validation_error';
    message = 'Requête invalide';
    details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    code = 'invalid_json';
    message = 'JSON invalide';
  } else if (PG_ERRORS[err.code]) {
    [status, code, message] = PG_ERRORS[err.code];
    details = { constraint: err.constraint };
  }
  if (status >= 500) req.log.error({ err }, 'erreur serveur');
  res.status(status).json({ error: { code, message, details, request_id: req.id } });
}

module.exports = { notFound, errorHandler };
