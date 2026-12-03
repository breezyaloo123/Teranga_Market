const { pool } = require('../config/db');

const PAYMENT_COLUMNS = `p.payment_id, p.order_id, p.amount_cents, p.method,
  p.status, p.failure_reason, p.created_at, o.customer_id, o.order_date`;

async function listPayments({ customerId = null } = {}) {
  const params = [];
  const where = customerId ? `WHERE o.customer_id = $1` : '';
  if (customerId) params.push(customerId);
  const { rows } = await pool.query(`
    SELECT ${PAYMENT_COLUMNS}
    FROM payments.payments p
    LEFT JOIN LATERAL (
      SELECT customer_id, order_date
      FROM orders.orders
      WHERE order_id = p.order_id
      ORDER BY order_date DESC
      LIMIT 1
    ) o ON true
    ${where}
    ORDER BY p.created_at DESC
  `, params);
  return rows;
}

async function getPayment(paymentId) {
  const { rows } = await pool.query(`
    SELECT ${PAYMENT_COLUMNS}
    FROM payments.payments p
    LEFT JOIN LATERAL (
      SELECT customer_id, order_date
      FROM orders.orders
      WHERE order_id = p.order_id
      ORDER BY order_date DESC
      LIMIT 1
    ) o ON true
    WHERE p.payment_id = $1
  `, [paymentId]);
  return rows[0] || null;
}

async function createPayment({ orderId, method, status, failureReason }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const orderResult = await client.query(`
      SELECT order_id, order_date, customer_id, total_cents
      FROM orders.orders
      WHERE order_id = $1
      ORDER BY order_date DESC
      LIMIT 1
      FOR UPDATE
    `, [orderId]);
    const order = orderResult.rows[0];
    if (!order) {
      const error = new Error('Commande introuvable.');
      error.code = 'ORDER_NOT_FOUND';
      throw error;
    }
    if (Number(order.total_cents) <= 0) {
      const error = new Error('Le montant de la commande doit être strictement positif.');
      error.code = 'INVALID_AMOUNT';
      throw error;
    }

    const paymentResult = await client.query(`
      INSERT INTO payments.payments
        (order_id, amount_cents, method, status, failure_reason)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING payment_id, order_id, amount_cents, method, status,
                failure_reason, created_at
    `, [order.order_id, order.total_cents, method, status, failureReason]);

    const orderStatus = status === 'captured'
      ? 'paid'
      : status === 'failed' ? 'payment_failed' : 'pending';
    await client.query(`
      UPDATE orders.orders SET status = $3
      WHERE order_id = $1 AND order_date = $2
    `, [order.order_id, order.order_date, orderStatus]);

    await client.query('COMMIT');
    return { ...paymentResult.rows[0], customer_id: order.customer_id, order_date: order.order_date };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function updatePaymentStatus(paymentId, status, failureReason) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(`
      UPDATE payments.payments
      SET status = $2, failure_reason = $3
      WHERE payment_id = $1
      RETURNING payment_id, order_id, amount_cents, method, status,
                failure_reason, created_at
    `, [paymentId, status, failureReason]);
    const payment = rows[0];
    if (!payment) {
      await client.query('ROLLBACK');
      return null;
    }
    const orderStatus = status === 'captured'
      ? 'paid'
      : status === 'failed' ? 'payment_failed'
        : status === 'refunded' ? 'cancelled' : 'pending';
    await client.query(
      'UPDATE orders.orders SET status = $2 WHERE order_id = $1',
      [payment.order_id, orderStatus]
    );
    await client.query('COMMIT');
    return payment;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { listPayments, getPayment, createPayment, updatePaymentStatus };
