'use strict';
const { pool } = require('../config/db');

// UNIQUE (order_id) : un seul paiement par commande. Retourne { payment, created }.
async function createOnce({ orderId, amountCents, method, status, failureReason }) {
  const ins = await pool.query(
    `INSERT INTO payments (order_id, amount_cents, method, status, failure_reason)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT (order_id) DO NOTHING RETURNING *`,
    [orderId, amountCents, method, status, failureReason]);
  if (ins.rowCount === 1) return { payment: ins.rows[0], created: true };
  return { payment: await findByOrder(orderId), created: false };
}

async function findByOrder(orderId) {
  const { rows } = await pool.query('SELECT * FROM payments WHERE order_id = $1', [orderId]);
  return rows[0] || null;
}

module.exports = { createOnce, findByOrder };
