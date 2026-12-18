'use strict';
const { Pool } = require('pg');

// Un rôle SQL dédié et un search_path limité au schéma du service (voir .env).
const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME || 'market',
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  options: `-c search_path=${process.env.DB_SCHEMA}`,
  max: 10,
  connectionTimeoutMillis: 3000,
  idleTimeoutMillis: 30000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
});

const rawQuery = pool.query.bind(pool);
const TRANSIENT_PG = new Set(['ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ECONNREFUSED', '57P01']);
pool.query = async (...args) => {
  try {
    return await rawQuery(...args);
  } catch (err) {
    if (TRANSIENT_PG.has(err?.code) || /Connection terminated/i.test(err?.message || '')) {
      return rawQuery(...args);
    }
    throw err;
  }
};

pool.on('error', (err) => {
  console.warn('[inventory-service PostgreSQL] erreur sur connexion inactive :', err.message);
});

rawQuery('SELECT 1').catch(() => {});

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
