const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL manquant dans la configuration du service produit.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 3000,
  query_timeout: 5000,
  idleTimeoutMillis: 30000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
});

// Empêche un crash Node.js si PostgreSQL s'arrête alors que des connexions sont ouvertes dans le pool
pool.on('error', (err) => {
  console.warn('[PostgreSQL] Erreur de connexion dans le pool :', err.message);
});

const connectPostgres = async () => {
  await pool.query('SELECT 1');
  console.log('PostgreSQL connecté avec succès.');
};

module.exports = { connectPostgres, pool };
