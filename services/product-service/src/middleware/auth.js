const crypto = require('crypto');
const jwt = require('jsonwebtoken');

function safeEqual(a, b) {
  if (!a || !b) return false;
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

function extractUserFromRequest(req) {
  const apiKey = req.headers['x-api-key'];
  if (apiKey && process.env.SERVICE_API_KEY && safeEqual(apiKey, process.env.SERVICE_API_KEY)) {
    return { id: 'service_account', roles: ['service_account'] };
  }

  const header = req.headers.authorization || '';
  if (!header) return null;

  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new Error('Jeton mal formé.');
  }

  const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  if (payload.typ && payload.typ !== 'access') {
    throw new Error('type invalide.');
  }
  return {
    id: payload.sub,
    email: payload.email,
    roles: Array.isArray(payload.roles) ? payload.roles : [],
  };
}

function authenticate(req, res, next) {
  try {
    const user = extractUserFromRequest(req);
    if (!user) {
      return res.status(401).json({ error: 'unauthorized', message: 'Jeton absent.' });
    }
    req.user = user;
    return next();
  } catch (err) {
    const reason = err.name === 'TokenExpiredError' ? 'jeton expiré' : (err.message || 'jeton invalide');
    return res.status(401).json({ error: 'unauthorized', message: `Jeton refusé : ${reason}.` });
  }
}

function optionalAuthenticate(req, res, next) {
  try {
    req.user = extractUserFromRequest(req);
    return next();
  } catch (err) {
    const reason = err.name === 'TokenExpiredError' ? 'jeton expiré' : (err.message || 'jeton invalide');
    return res.status(401).json({ error: 'unauthorized', message: `Jeton refusé : ${reason}.` });
  }
}

function requireRole(...allowed) {
  return (req, res, next) => {
    const userRoles = Array.isArray(req.user?.roles) ? req.user.roles : [];
    const ok = userRoles.some((role) => allowed.includes(role));
    if (!ok) {
      return res.status(403).json({
        error: 'forbidden',
        message: `Rôle insuffisant. Rôles autorisés : ${allowed.join(', ')}.`,
      });
    }
    return next();
  };
}

module.exports = { authenticate, optionalAuthenticate, requireRole };
