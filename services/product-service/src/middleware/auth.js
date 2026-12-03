const jwt = require('jsonwebtoken');

function userFromAuthorization(authorization = '') {
  const [scheme, token] = authorization.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  if (!payload.sub) throw new Error('Sujet JWT absent.');
  return {
    id: String(payload.sub),
    roles: Array.isArray(payload.roles) ? payload.roles : [],
  };
}

function authenticate(req, res, next) {
  if (!process.env.JWT_SECRET) {
    return res.status(503).json({
      error: 'service_not_configured',
      message: 'La protection JWT du Product Service n’est pas configurée.',
    });
  }

  if (!req.headers.authorization) {
    return res.status(401).json({ error: 'unauthorized', message: 'Jeton JWT requis.' });
  }

  try {
    req.user = userFromAuthorization(req.headers.authorization);
    if (!req.user) throw new Error('Format Bearer invalide.');
    return next();
  } catch {
    return res.status(401).json({ error: 'unauthorized', message: 'Jeton JWT invalide ou expiré.' });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const roles = Array.isArray(req.user?.roles) ? req.user.roles : [];
    if (!roles.some((role) => allowedRoles.includes(role))) {
      return res.status(403).json({ error: 'forbidden', message: 'Droits insuffisants.' });
    }
    return next();
  };
}

module.exports = { authenticate, requireRole, userFromAuthorization };
