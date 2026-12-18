'use strict';
const { pool, withTx } = require('../config/db');

async function findByEmail(email) {
  const { rows } = await pool.query(
    'SELECT user_id, password_hash, is_active FROM users WHERE email = $1', [email]);
  return rows[0] || null;
}

async function findById(userId) {
  const { rows } = await pool.query(
    'SELECT user_id, email, is_active, created_at FROM users WHERE user_id = $1', [userId]);
  return rows[0] || null;
}

async function listUsers() {
  const { rows } = await pool.query(`
    SELECT u.user_id, u.email, u.is_active, u.created_at,
           COALESCE(array_agg(ur.role_name ORDER BY ur.role_name)
             FILTER (WHERE ur.role_name IS NOT NULL), '{}') AS roles
    FROM users u
    LEFT JOIN user_roles ur ON ur.user_id = u.user_id
    GROUP BY u.user_id
    ORDER BY u.created_at DESC
  `);
  return rows;
}

async function listRoles() {
  const { rows } = await pool.query('SELECT role_name FROM roles ORDER BY role_name');
  return rows.map((r) => r.role_name);
}

async function isActive(userId) {
  const { rows } = await pool.query('SELECT is_active FROM users WHERE user_id = $1', [userId]);
  return Boolean(rows[0] && rows[0].is_active);
}

async function rolesOf(userId) {
  const { rows } = await pool.query('SELECT role_name FROM user_roles WHERE user_id = $1 ORDER BY role_name', [userId]);
  return rows.map((r) => r.role_name);
}

async function createWithRoles({ email, passwordHash, roles }) {
  return withTx(async (c) => {
    const { rows } = await c.query(
      'INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING user_id, email, is_active, created_at',
      [email, passwordHash]);
    for (const role of roles) {
      if (role === 'customer') {
        await c.query('INSERT INTO roles (role_name) VALUES ($1) ON CONFLICT DO NOTHING', [role]);
      }
      await c.query('INSERT INTO user_roles (user_id, role_name) VALUES ($1, $2)', [rows[0].user_id, role]);
    }
    return { ...rows[0], roles };
  });
}

async function grantRole(userId, role) {
  await pool.query('INSERT INTO user_roles (user_id, role_name) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, role]);
}

async function revokeRole(userId, role) {
  await pool.query('DELETE FROM user_roles WHERE user_id = $1 AND role_name = $2', [userId, role]);
}

module.exports = { findByEmail, findById, listUsers, listRoles, isActive, rolesOf, createWithRoles, grantRole, revokeRole };
