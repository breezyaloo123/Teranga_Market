const { pool } = require('../config/postgres');
const bcrypt = require('bcryptjs');

const getAllUsers = async () => {
  const { rows } = await pool.query(
    'SELECT id, email, is_active, created_at FROM auth.users ORDER BY id'
  );
  return rows;
};

const createUser = async (email, password, isActive = true) => {
  const passwordHash = await bcrypt.hash(password, 10);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows: userRows } = await client.query(
      'INSERT INTO auth.users (email, password_hash, is_active, created_at) VALUES ($1, $2, $3, NOW()) RETURNING id, email, is_active, created_at',
      [email, passwordHash, isActive]
    );
    const user = userRows[0];

    // S'assure que le rôle "customer" existe puis l'attribue par défaut à tout nouvel inscrit
    const { rows: roleRows } = await client.query(
      `INSERT INTO auth.roles (name, description)
       VALUES ('customer', 'Client e-commerce')
       ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id, name`
    );

    await client.query(
      `INSERT INTO auth.user_roles (user_id, role_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [user.id, roleRows[0].id]
    );

    await client.query('COMMIT');
    return { ...user, roles: ['customer'] };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

const getUserByEmail = async (email) => {
  const { rows } = await pool.query(
    'SELECT id, email, password_hash, is_active, created_at FROM auth.users WHERE email = $1',
    [email]
  );
  return rows[0] || null;
};

const getUserById = async (id) => {
  const { rows } = await pool.query(
    'SELECT id, email, is_active, created_at FROM auth.users WHERE id = $1',
    [id]
  );
  return rows[0] || null;
};

const getUserRoles = async (userId) => {
  const { rows } = await pool.query(
    `SELECT r.name
     FROM auth.roles r
     INNER JOIN auth.user_roles ur ON ur.role_id = r.id
     WHERE ur.user_id = $1
     ORDER BY r.name`,
    [userId]
  );
  return rows.map((row) => row.name);
};

const assignRoleToUser = async (userId, roleName) => {
  const { rows: roleRows } = await pool.query(
    'SELECT id, name FROM auth.roles WHERE name = $1',
    [roleName]
  );
  if (!roleRows[0]) {
    return null;
  }

  await pool.query(
    `INSERT INTO auth.user_roles (user_id, role_id)
     VALUES ($1, $2)
     ON CONFLICT DO NOTHING`,
    [userId, roleRows[0].id]
  );
  return getUserRoles(userId);
};

const removeRoleFromUser = async (userId, roleName) => {
  const { rows: roleRows } = await pool.query(
    'SELECT id FROM auth.roles WHERE name = $1',
    [roleName]
  );
  if (!roleRows[0]) {
    return null;
  }

  await pool.query(
    'DELETE FROM auth.user_roles WHERE user_id = $1 AND role_id = $2',
    [userId, roleRows[0].id]
  );
  return getUserRoles(userId);
};

const updateUser = async (id, { email, password, is_active }) => {
  const passwordHash = await bcrypt.hash(password, 10);
  const { rows } = await pool.query(
    'UPDATE auth.users SET email = $1, password_hash = $2, is_active = $3 WHERE id = $4 RETURNING id, email, is_active, created_at',
    [email, passwordHash, is_active, id]
  );
  return rows[0];
};

const deleteUser = async (id) => {
  const { rows } = await pool.query(
    'DELETE FROM auth.users WHERE id = $1 RETURNING id, email, is_active, created_at',
    [id]
  );
  return rows[0] || null;
};

module.exports = {
  getAllUsers,
  createUser,
  getUserByEmail,
  getUserById,
  getUserRoles,
  assignRoleToUser,
  removeRoleFromUser,
  updateUser,
  deleteUser,
};
