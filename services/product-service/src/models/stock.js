const { pool } = require('../config/postgres');

const getAllStocks = async () => {
  const { rows } = await pool.query(
    `SELECT product_id, warehouse_id, quantity_on_hand, quantity_reserved, updated_at
     FROM inventory.stock ORDER BY product_id, warehouse_id`
  );
  return rows;
};

const getStock = async (productId, warehouseId) => {
  const { rows } = await pool.query(
    `SELECT product_id, warehouse_id, quantity_on_hand, quantity_reserved, updated_at
     FROM inventory.stock WHERE product_id = $1 AND warehouse_id = $2`,
    [productId, warehouseId]
  );
  return rows[0] || null;
};

const createStock = async ({ product_id, warehouse_id, quantity_on_hand, quantity_reserved = 0 }) => {
  const { rows } = await pool.query(
    `INSERT INTO inventory.stock
       (product_id, warehouse_id, quantity_on_hand, quantity_reserved)
     VALUES ($1, $2, $3, $4)
     RETURNING product_id, warehouse_id, quantity_on_hand, quantity_reserved, updated_at`,
    [product_id, warehouse_id, quantity_on_hand, quantity_reserved]
  );
  return rows[0];
};

const updateStock = async (productId, warehouseId, quantityOnHand, quantityReserved) => {
  const { rows } = await pool.query(
    `UPDATE inventory.stock
     SET quantity_on_hand = $3,
         quantity_reserved = COALESCE($4, quantity_reserved),
         updated_at = now()
     WHERE product_id = $1 AND warehouse_id = $2
     RETURNING product_id, warehouse_id, quantity_on_hand, quantity_reserved, updated_at`,
    [productId, warehouseId, quantityOnHand, quantityReserved]
  );
  return rows[0] || null;
};

const deleteStock = async (productId, warehouseId) => {
  const { rows } = await pool.query(
    `DELETE FROM inventory.stock WHERE product_id = $1 AND warehouse_id = $2
     RETURNING product_id, warehouse_id, quantity_on_hand, quantity_reserved, updated_at`,
    [productId, warehouseId]
  );
  return rows[0] || null;
};

module.exports = {
  getAllStocks,
  getStock,
  createStock,
  updateStock,
  deleteStock,
};
