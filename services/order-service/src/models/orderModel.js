// Le modèle ne contient que le SQL. Toutes les valeurs passent par des paramètres ($1, $2...)
const pool = require('../config/db');

const ORDER_COLUMNS = 'id, customer_id, status, total_cents, created_at';

async function listOrders({ status, customerId, from, to, limit, offset }) {
  const conditions = [];
  const params = [];

  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }
  if (customerId !== undefined) {
    params.push(Number(customerId));
    conditions.push(`customer_id = $${params.length}`);
  }
  if (from) {
    params.push(from);
    conditions.push(`created_at >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`created_at < ($${params.length}::date + interval '1 day')`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(limit, offset);

  const sql = `
    SELECT ${ORDER_COLUMNS}
    FROM orders.orders
    ${where}
    ORDER BY created_at DESC, id DESC
    LIMIT $${params.length - 1} OFFSET $${params.length}
  `;

  const { rows } = await pool.query(sql, params);
  return rows;
}

async function getOrderById(orderId) {
  const numericId = Number(orderId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return null;
  }

  const orderResult = await pool.query(
    `SELECT ${ORDER_COLUMNS} FROM orders.orders WHERE id = $1`,
    [numericId]
  );
  if (orderResult.rows.length === 0) return null;

  const order = orderResult.rows[0];
  const itemsResult = await pool.query(
    `SELECT id, order_id, product_id, quantity, unit_price_cents
     FROM orders.order_items
     WHERE order_id = $1
     ORDER BY id`,
    [order.id]
  );
  return { ...order, items: itemsResult.rows };
}

async function createOrder({
  customer_id,
  status = 'preparing',
  total_cents,
  items = [],
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orderSql = `
      INSERT INTO orders.orders (customer_id, status, total_cents)
      VALUES ($1, $2, $3)
      RETURNING ${ORDER_COLUMNS}
    `;
    const { rows: orderRows } = await client.query(orderSql, [
      Number(customer_id),
      status,
      Number(total_cents),
    ]);
    const order = orderRows[0];

    const insertedItems = [];
    for (const item of items) {
      const itemSql = `
        INSERT INTO orders.order_items (order_id, product_id, quantity, unit_price_cents)
        VALUES ($1, $2, $3, $4)
        RETURNING id, order_id, product_id, quantity, unit_price_cents
      `;
      const { rows: itemRows } = await client.query(itemSql, [
        order.id,
        Number(item.product_id),
        Number(item.quantity || 1),
        Number(item.unit_price_cents || 0),
      ]);
      insertedItems.push(itemRows[0]);
    }

    await client.query('COMMIT');
    return { ...order, items: insertedItems };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function listCustomers() {
  const { rows } = await pool.query(
    'SELECT id, name, email FROM orders.customers ORDER BY id'
  );
  return rows;
}

async function createCustomer({ name, email }) {
  const { rows } = await pool.query(
    'INSERT INTO orders.customers (name, email) VALUES ($1, $2) RETURNING id, name, email',
    [name, email]
  );
  return rows[0];
}

async function findOrCreateCustomer({ email, name }) {
  const existing = await pool.query(
    'SELECT id, name, email FROM orders.customers WHERE email = $1',
    [email]
  );
  if (existing.rows[0]) {
    return { customer: existing.rows[0], created: false };
  }

  const inserted = await pool.query(
    `INSERT INTO orders.customers (name, email)
     VALUES ($1, $2)
     ON CONFLICT (email) DO NOTHING
     RETURNING id, name, email`,
    [name, email]
  );
  if (inserted.rows[0]) {
    return { customer: inserted.rows[0], created: true };
  }

  const fallback = await pool.query(
    'SELECT id, name, email FROM orders.customers WHERE email = $1',
    [email]
  );
  return { customer: fallback.rows[0], created: false };
}

module.exports = {
  listOrders,
  getOrderById,
  createOrder,
  listCustomers,
  createCustomer,
  findOrCreateCustomer,
};
