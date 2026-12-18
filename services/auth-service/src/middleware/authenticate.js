'use strict';
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { HttpError } = require('../utils/HttpError');

function safeEqual(a, b) {
  const A = Buffer.from(a);
  const B = Buffer.from(b);
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

// 401 : qui es-tu ? Accepte un JWT d'accès (Bearer) ou la clé d'API d'un compte technique.
function authenticate(req, _res, next) {
  const key = req.get('x-api-key');
  if (key && process.env.SERVICE_API_KEY && safeEqual(key, process.env.SERVICE_API_KEY)) {
    req.user = { sub: 'service-account', roles: ['service_account'] };
    return next();
  }
  const m = (req.get('authorization') || '').match(/^Bearer (.+)$/i);
  if (!m) {
    req.log.warn({ action: `${req.method} ${req.originalUrl}` }, '401 jeton absent');
    return next(new HttpError(401, 'unauthenticated', 'Jeton absent'));
  }
  try {
    const p = jwt.verify(m[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (p.typ !== 'access') throw new Error('type de jeton invalide');
    req.user = { sub: p.sub, roles: Array.isArray(p.roles) ? p.roles : [] };
    return next();
  } catch (e) {
    req.log.warn({ action: `${req.method} ${req.originalUrl}`, reason: e.message }, '401 jeton invalide ou expiré');
    return next(new HttpError(401, 'unauthenticated', 'Jeton invalide ou expiré'));
  }
}

// 403 : as-tu le droit ? Usage : requireRole('admin', 'analyst')
function requireRole(...allowed) {
  return (req, _res, next) => {
    if (!req.user.roles.some((r) => allowed.includes(r))) {
      req.log.warn({ user: req.user.sub, roles: req.user.roles, action: `${req.method} ${req.originalUrl}` }, '403 rôle insuffisant');
      return next(new HttpError(403, 'forbidden', 'Rôle insuffisant pour cette action'));
    }
    return next();
  };
}

module.exports = { authenticate, requireRole };
