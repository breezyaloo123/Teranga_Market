'use strict';
const { Pool } = require('pg');

// Un rôle SQL dédié et un search_path limité au schéma du service 
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'market',
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  options: `-c search_path=${process.env.DB_SCHEMA}`,
  max: 10,
  connectionTimeoutMillis: 3000,
});
console.log(process.env.DB_SCHEMA)

// Transaction : tout ou rien.
async function withTx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

module.exports = { pool, withTx };
