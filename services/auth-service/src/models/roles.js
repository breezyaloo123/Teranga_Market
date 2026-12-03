const { pool } = require('../config/postgres');

async function getAllRoles() {
  const { rows } = await pool.query(
    'SELECT role_name FROM auth.roles ORDER BY role_name'
  );
  return rows;
}

async function createRole(roleName) {
  const { rows } = await pool.query(
    'INSERT INTO auth.roles (role_name) VALUES ($1) RETURNING role_name',
    [roleName]
  );
  return rows[0];
}

async function deleteRole(roleName) {
  const { rows } = await pool.query(
    'DELETE FROM auth.roles WHERE role_name = $1 RETURNING role_name',
    [roleName]
  );
  return rows[0];
}

module.exports = { getAllRoles, createRole, deleteRole };
