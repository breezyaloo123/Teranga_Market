const bcrypt = require('bcryptjs');
const { pool } = require('../config/postgres');

const PUBLIC_USER_SELECT = `
  SELECT
    u.user_id AS id,
    u.email,
    u.is_active,
    u.created_at,
    COALESCE(
      array_agg(ur.role_name ORDER BY ur.role_name) FILTER (WHERE ur.role_name IS NOT NULL),
      ARRAY[]::text[]
    ) AS roles
  FROM auth.users u
  LEFT JOIN auth.user_roles ur ON ur.user_id = u.user_id
`;

async function getAllUsers() {
  const { rows } = await pool.query(`
    ${PUBLIC_USER_SELECT}
    GROUP BY u.user_id
    ORDER BY u.created_at DESC
  `);
  return rows;
}

async function getUserById(id, database = pool) {
  const { rows } = await database.query(`
    ${PUBLIC_USER_SELECT}
    WHERE u.user_id = $1
    GROUP BY u.user_id
  `, [id]);
  return rows[0] || null;
}

async function getUserByEmail(email) {
  const { rows } = await pool.query(`
    ${PUBLIC_USER_SELECT}
    WHERE lower(u.email) = lower($1)
    GROUP BY u.user_id
  `, [email]);
  return rows[0] || null;
}

async function getUserForAuthentication(email) {
  const { rows } = await pool.query(`
    SELECT
      u.user_id,
      u.email,
      u.password_hash,
      u.is_active,
      COALESCE(
        array_agg(ur.role_name ORDER BY ur.role_name) FILTER (WHERE ur.role_name IS NOT NULL),
        ARRAY[]::text[]
      ) AS roles
    FROM auth.users u
    LEFT JOIN auth.user_roles ur ON ur.user_id = u.user_id
    WHERE lower(u.email) = lower($1)
    GROUP BY u.user_id
  `, [email]);
  return rows[0] || null;
}

async function createUser(email, password, isActive = true, roleName = 'customer') {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const passwordHash = await bcrypt.hash(password, 10);
    const { rows } = await client.query(`
      INSERT INTO auth.users (email, password_hash, is_active)
      VALUES (lower($1), $2, $3)
      RETURNING user_id
    `, [email, passwordHash, isActive]);

    await client.query(`
      INSERT INTO auth.user_roles (user_id, role_name)
      VALUES ($1, $2)
    `, [rows[0].user_id, roleName]);

    const user = await getUserById(rows[0].user_id, client);
    await client.query('COMMIT');
    return user;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function updateUser(id, { email, password, is_active: isActive }) {
  const fields = [];
  const values = [];

  if (email !== undefined) {
    values.push(String(email).trim().toLowerCase());
    fields.push(`email = $${values.length}`);
  }
  if (password) {
    values.push(await bcrypt.hash(password, 10));
    fields.push(`password_hash = $${values.length}`);
  }
  if (isActive !== undefined) {
    values.push(Boolean(isActive));
    fields.push(`is_active = $${values.length}`);
  }

  if (fields.length === 0) return getUserById(id);

  values.push(id);
  const { rowCount } = await pool.query(
    `UPDATE auth.users SET ${fields.join(', ')} WHERE user_id = $${values.length}`,
    values
  );
  return rowCount ? getUserById(id) : null;
}

async function deleteUser(id) {
  const user = await getUserById(id);
  if (!user) return null;

  await pool.query('DELETE FROM auth.users WHERE user_id = $1', [id]);
  return user;
}

module.exports = {
  getAllUsers,
  getUserById,
  getUserByEmail,
  getUserForAuthentication,
  createUser,
  updateUser,
  deleteUser,
};
