const jwt = require('jsonwebtoken');

function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'unauthorized', message: 'Jeton absent.' });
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

module.exports = { authenticate, requireRole };
