'use strict';
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const users = require('../models/userModel');
const { issueTokens, verifyRefresh } = require('../utils/tokens');
const { HttpError } = require('../utils/HttpError');

// Comparé même si l'email n'existe pas : évite de révéler quels comptes existent.
const DUMMY_HASH = bcrypt.hashSync('dummy-password', 10);

const LoginBody = z.object({ email: z.string().email(), password: z.string().min(1) });
const RefreshBody = z.object({ refresh_token: z.string().min(1) });
const CreateUserBody = z.object({
  email: z.string().email(),
  password: z.string().min(12),
  roles: z.array(z.string().min(1)).min(1),
});
const GrantRoleBody = z.object({ user_id: z.string().uuid(), role_name: z.string().min(1) });

async function login(req, res) {
  const { email, password } = LoginBody.parse(req.body);
  const user = await users.findByEmail(email.toLowerCase());
  const ok = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !ok || !user.is_active) {
    req.log.warn({ email }, '401 échec de connexion');
    throw new HttpError(401, 'invalid_credentials', 'Identifiants invalides');
  }
  const roles = await users.rolesOf(user.user_id);
  // Un compte technique n'ouvre pas de session
  if (roles.length > 0 && roles.every((r) => r === 'service_account')) {
    throw new HttpError(403, 'forbidden', 'Un compte technique ne peut pas se connecter');
  }
  res.json(issueTokens(user.user_id, roles));
}

async function refresh(req, res) {
  const { refresh_token: token } = RefreshBody.parse(req.body);
  const payload = verifyRefresh(token);
  if (!payload) throw new HttpError(401, 'unauthenticated', 'Jeton de renouvellement invalide ou expiré');
  if (!(await users.isActive(payload.sub))) throw new HttpError(401, 'unauthenticated', 'Compte inactif');
  res.json(issueTokens(payload.sub, await users.rolesOf(payload.sub)));
}

async function createUser(req, res) {
  const body = CreateUserBody.parse(req.body);
  const roles = [...new Set(body.roles)];
  const passwordHash = await bcrypt.hash(body.password, 12);
  const user = await users.createWithRoles({ email: body.email.toLowerCase(), passwordHash, roles });
  req.log.info({ actor: req.user.sub, action: 'create_user', target: user.user_id }, 'audit');
  res.status(201).json(user);
}

async function grantRole(req, res) {
  const { user_id: userId, role_name: role } = GrantRoleBody.parse(req.body);
  await users.grantRole(userId, role);
  req.log.info({ actor: req.user.sub, action: 'grant_role', target: userId, role }, 'audit');
  res.json({ user_id: userId, roles: await users.rolesOf(userId) });
}

module.exports = { login, refresh, createUser, grantRole };
