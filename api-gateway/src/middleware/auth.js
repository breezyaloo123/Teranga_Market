const jwt = require('jsonwebtoken');

const PUBLIC_ROUTES = [
  { method: 'POST', path: '/api/users/login' },
  { method: 'POST', path: '/api/auth/login' },
  { method: 'POST', path: '/api/auth/refresh' },
  { method: 'POST', path: '/api/users' },
  { method: 'POST', path: '/api/auth/register' },
  { method: 'POST', path: '/v1/auth/login' },
  { method: 'POST', path: '/v1/auth/refresh' },
  { method: 'POST', path: '/v1/auth/register' },
  { method: 'GET', path: '/v1/platform/health' },
  { method: 'GET', path: '/v1/promotions/active' },
  { method: 'GET', path: '/api/promotions/active' },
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
 * Laisse passer les routes publiques, ainsi que /graphql sans en-tête (Product Service protège les mutations).
 */
function authenticateGateway(req, res, next) {
  if (isPublicRoute(req)) {
    return next();
  }

  const reqPath = normalizePath(req.originalUrl);
  const header = req.headers.authorization || '';
  if (reqPath === '/graphql' && !header && !req.headers['x-api-key']) {
    return next();
  }

  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({
      error: 'non autorisé',
      message: 'Authentification requise. Veuillez fournir un Bearer token valide.',
    });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (payload.typ && payload.typ !== 'access') {
      return res.status(401).json({
        error: 'unauthorized',
        message: "Jeton refusé par l'API Gateway : type de jeton invalide.",
      });
    }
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
