const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'unauthorized', message: 'Jeton absent.' });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

    if (!payload.sub) {
      return res.status(401).json({ error: 'unauthorized', message: 'Jeton invalide : sujet absent.' });
    }

    req.user = {
      id: String(payload.sub),
      roles: Array.isArray(payload.roles) ? payload.roles : [],
    };
    return next();
  } catch (error) {
    const reason = error.name === 'TokenExpiredError' ? 'Jeton expiré.' : 'Jeton invalide.';
    return res.status(401).json({ error: 'unauthorized', message: reason });
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const isAllowed = req.user.roles.some((role) => allowedRoles.includes(role));

    if (!isAllowed) {
      return res.status(403).json({
        error: 'forbidden',
        message: `Rôle insuffisant. Rôles autorisés : ${allowedRoles.join(', ')}.`,
      });
    }

    return next();
  };
}

module.exports = { authenticate, requireRole };
