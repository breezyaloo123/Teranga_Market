const jwt = require('jsonwebtoken');

const PUBLIC_ROUTES = [
  { method: 'POST', path: '/api/users/login' },
  { method: 'POST', path: '/api/auth/login' },
  { method: 'POST', path: '/api/auth/refresh' },
  { method: 'POST', path: '/api/users' },
  { method: 'POST', path: '/api/auth/register' },
];

function normalizePath(originalUrl) {
  const pathOnly = (originalUrl || '').split('?')[0];
  return pathOnly.replace(/\/+$/, '') || '/';
}

function isPublicRoute(req) {
  const reqPath = normalizePath(req.originalUrl);
  return PUBLIC_ROUTES.some(
    (route) => route.method === req.method.toUpperCase() && route.path === reqPath
  );
}

/**
 * Middleware central d'authentification JWT à l'entrée de l'API Gateway.
 * Laisse passer uniquement les routes publiques (login / inscription).
 */
function authenticateGateway(req, res, next) {
  if (isPublicRoute(req)) {
    return next();
  }

  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({
      error: 'non autorisé',
      message: 'Authentification requise. Veuillez fournir un Bearer token valide.',
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    req.user = {
      id: payload.sub,
      email: payload.email,
      roles: Array.isArray(payload.roles) ? payload.roles : [],
    };
    return next();
  } catch (err) {
    const reason = err.name === 'TokenExpiredError' ? 'jeton expiré' : 'jeton invalide';
    return res.status(401).json({
      error: 'unauthorized',
      message: `Jeton refusé par l'API Gateway : ${reason}.`,
    });
  }
}

module.exports = { authenticateGateway };
