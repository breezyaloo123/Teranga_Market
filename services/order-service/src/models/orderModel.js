'use strict';
const { pool, withTx } = require('../config/db');

// Commande + lignes dans une seule transaction. line_total_cents est une colonne générée : on ne l'insère pas.
async function insertWithItems(order, lines) {
  await withTx(async (c) => {
    await c.query(
      `INSERT INTO orders (order_id, customer_id, order_date, store_id, channel_id, payment_type, status, total_cents, discount_cents)
       VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8)`,
      [order.id, order.customer_id, order.date, order.store_id, order.channel_id, order.payment_type, order.total, order.discount || 0]);
    for (const l of lines) {
      await c.query(
        `INSERT INTO order_items (order_item_id, order_id, order_date, product_id, promo_id, quantity, unit_price_cents, item_discount_cents)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [l.id, order.id, order.date, l.product_id, l.promo_id || null, l.quantity, l.unit, l.discount || 0]);
    }
  });
}

// order_date dans le WHERE : PostgreSQL ne lit que la bonne partition
const setStatus = (orderId, orderDate, status) =>
  pool.query('UPDATE orders SET status = $3 WHERE order_id = $1 AND order_date = $2', [orderId, orderDate, status]);

async function list({ status, customer_id: customerId, store_id: storeId, from, to, limit, offset }) {
  const where = [];
  const params = [];
  const add = (sql, v) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };
  if (status) add('status = ?', status);
  if (customerId) add('customer_id = ?', customerId);
  if (storeId) add('store_id = ?', storeId);
  if (from) add('order_date >= ?', from);
  if (to) add('order_date <= ?', to);
  params.push(limit, offset);
  const { rows } = await pool.query(
    `SELECT order_id, customer_id, store_id, channel_id, order_date::text AS order_date, status, total_cents, discount_cents, created_at
     FROM orders ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY orders.order_date DESC, orders.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
  return rows;
}

async function findById(orderId, orderDate) {
  const { rows } = await pool.query(
    `SELECT order_id, customer_id, order_date::text AS order_date, store_id, channel_id, payment_type, status, total_cents, discount_cents, created_at
     FROM orders WHERE order_id = $1 AND ($2::date IS NULL OR order_date = $2::date)`, [orderId, orderDate || null]);
  if (!rows.length) return null;
  const items = await pool.query(
    `SELECT order_item_id, product_id, promo_id, quantity, unit_price_cents, item_discount_cents, line_total_cents
     FROM order_items WHERE order_id = $1 AND order_date = $2 ORDER BY order_item_id`,
    [rows[0].order_id, rows[0].order_date]);
  return { ...rows[0], items: items.rows };
}

module.exports = { insertWithItems, setStatus, list, findById };
