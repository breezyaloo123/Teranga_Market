const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { getUserById, getUserForAuthentication } = require('../models/user');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function login(req, res) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!EMAIL_RE.test(email) || !password) {
      return res.status(400).json({
        error: 'bad_request',
        message: 'Une adresse e-mail valide et un mot de passe sont obligatoires.',
      });
    }

    const user = await getUserForAuthentication(email);
    const passwordMatches = user ? await bcrypt.compare(password, user.password_hash) : false;

    if (!user || !passwordMatches || !user.is_active) {
      return res.status(401).json({
        error: 'invalid_credentials',
        message: 'Adresse e-mail ou mot de passe incorrect.',
      });
    }

    const expiresIn = process.env.JWT_EXPIRES_IN || '60m';
    const accessToken = jwt.sign(
      { roles: user.roles },
      process.env.JWT_SECRET,
      { algorithm: 'HS256', subject: String(user.user_id), expiresIn }
    );

    return res.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: expiresIn,
      user: {
        id: user.user_id,
        email: user.email,
        roles: user.roles,
      },
    });
  } catch (error) {
    console.error('Erreur lors de la connexion :', error.message);
    return res.status(500).json({ error: 'internal_error', message: 'Erreur interne.' });
  }
}

async function me(req, res) {
  try {
    const user = await getUserById(req.user.id);

    if (!user) {
      return res.status(404).json({ error: 'not_found', message: 'Utilisateur introuvable.' });
    }

    return res.json(user);
  } catch (error) {
    console.error('Erreur lors de la lecture du profil :', error.message);
    return res.status(500).json({ error: 'internal_error', message: 'Erreur interne.' });
  }
}

module.exports = { login, me };
