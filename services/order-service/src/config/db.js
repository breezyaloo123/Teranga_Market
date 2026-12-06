const { Pool, types } = require('pg');

// - DATE (oid 1082) -> texte "aaaa-mm-jj"
// - bigint (oid 20) -> nombre
types.setTypeParser(1082, (value) => value);
types.setTypeParser(20, (value) => parseInt(value, 10));

const pool = process.env.DATABASE_URL
  ? new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 10,
      connectionTimeoutMillis: 3000,
    })
  : new Pool({
      host: process.env.DB_HOST || 'localhost',
      port: Number(process.env.DB_PORT || 5432),
      database: process.env.DB_NAME || 'ecommerce_db',
      user: process.env.DB_USER || 'svc_orders',
      password: process.env.DB_PASSWORD,
      max: 10,
      connectionTimeoutMillis: 3000,
    });

pool.on('error', (err) => {
  console.warn('[PostgreSQL order-service] Erreur dans le pool :', err.message);
});

module.exports = pool;
