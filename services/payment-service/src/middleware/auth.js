const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'unauthorized', message: 'Jeton JWT requis.' });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (!payload.sub) throw new Error('Sujet absent');
    req.user = {
      id: String(payload.sub),
      roles: Array.isArray(payload.roles) ? payload.roles : [],
    };
    return next();
  } catch {
    return res.status(401).json({ error: 'unauthorized', message: 'Jeton JWT invalide ou expiré.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user.roles.some((role) => allowedRoles.includes(role))) {
      return res.status(403).json({ error: 'forbidden', message: 'Droits insuffisants.' });
    }
    return next();
  };
}

module.exports = { authenticate, requireRole };
