const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL manque dans la configuration du Payment Service.');
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function connectPostgres() {
  await pool.query('SELECT 1');
  console.log('Payment Service connecté à PostgreSQL.');
}

module.exports = { pool, connectPostgres };
