'use strict';
const { pool } = require('../config/db');

// true si la clé est nouvelle (et réservée pour cet appel), false si déjà vue
async function claim(key, hash) {
  const r = await pool.query(
    'INSERT INTO idempotency_keys (idem_key, request_hash) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING idem_key',
    [key, hash]);
  return r.rowCount === 1;
}

async function get(key) {
  const { rows } = await pool.query('SELECT request_hash, response_body FROM idempotency_keys WHERE idem_key = $1', [key]);
  return rows[0] || null;
}

const saveResponse = (key, httpStatus, body) =>
  pool.query('UPDATE idempotency_keys SET response_body = $2 WHERE idem_key = $1', [key, { http_status: httpStatus, body }]);

// Échec technique : on libère la clé pour que le client puisse réessayer
const release = (key) => pool.query('DELETE FROM idempotency_keys WHERE idem_key = $1', [key]).catch(() => {});

module.exports = { claim, get, saveResponse, release };
