'use strict';
const jwt = require('jsonwebtoken');

const ACCESS_TTL = Number(process.env.ACCESS_TTL_SECONDS || 900);
const REFRESH_TTL = Number(process.env.REFRESH_TTL_SECONDS || 604800);

// Le JWT ne contient que sub, roles, typ, exp : aucune donnée sensible.
function issueTokens(userId, roles) {
  const opts = { algorithm: 'HS256', subject: String(userId) };
  return {
    token_type: 'Bearer',
    expires_in: ACCESS_TTL,
    access_token: jwt.sign({ roles, typ: 'access' }, process.env.JWT_SECRET, { ...opts, expiresIn: ACCESS_TTL }),
    refresh_token: jwt.sign({ typ: 'refresh' }, process.env.JWT_SECRET, { ...opts, expiresIn: REFRESH_TTL }),
  };
}

// Retourne le payload ou null si le jeton est invalide, expiré, ou n'est pas un refresh token.
function verifyRefresh(token) {
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
    return payload.typ === 'refresh' ? payload : null;
  } catch {
    return null;
  }
}

module.exports = { issueTokens, verifyRefresh };
