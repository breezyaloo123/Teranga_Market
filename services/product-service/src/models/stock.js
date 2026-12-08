const { pool } = require('../config/postgres');

const getAllStocks = async () => {
  const { rows } = await pool.query(
    `SELECT product_id, warehouse_id, quantity_on_hand, quantity_reserved,
            (quantity_on_hand - quantity_reserved) AS quantity_available, updated_at
     FROM inventory.stock
     ORDER BY product_id, warehouse_id`
  );
  return rows;
};

const getStock = async (productId, warehouseId) => {
  const { rows } = await pool.query(
    `SELECT product_id, warehouse_id, quantity_on_hand, quantity_reserved,
            (quantity_on_hand - quantity_reserved) AS quantity_available, updated_at
     FROM inventory.stock
     WHERE product_id = $1 AND warehouse_id = $2`,
    [String(productId), String(warehouseId)]
  );
  return rows[0] || null;
};

const createStock = async ({ product_id, warehouse_id, quantity_on_hand, quantity }) => {
  const qty = quantity_on_hand !== undefined ? quantity_on_hand : quantity;
  const { rows } = await pool.query(
    `INSERT INTO inventory.stock (product_id, warehouse_id, quantity_on_hand)
     VALUES ($1, $2, $3)
     ON CONFLICT (product_id, warehouse_id)
     DO UPDATE SET quantity_on_hand = EXCLUDED.quantity_on_hand, updated_at = now()
     RETURNING product_id, warehouse_id, quantity_on_hand, quantity_reserved, updated_at`,
    [String(product_id), String(warehouse_id), qty]
  );
  return rows[0];
};

const updateStock = async (productId, warehouseId, quantity) => {
  const { rows } = await pool.query(
    `UPDATE inventory.stock
     SET quantity_on_hand = $3, updated_at = now()
     WHERE product_id = $1 AND warehouse_id = $2
     RETURNING product_id, warehouse_id, quantity_on_hand, quantity_reserved, updated_at`,
    [String(productId), String(warehouseId), quantity]
  );
  return rows[0] || null;
};

const deleteStock = async (productId, warehouseId) => {
  const { rows } = await pool.query(
    `DELETE FROM inventory.stock
     WHERE product_id = $1 AND warehouse_id = $2
     RETURNING product_id, warehouse_id, quantity_on_hand, quantity_reserved`,
    [String(productId), String(warehouseId)]
  );
  return rows[0] || null;
};

// Supprimer toutes les entrées de stock d'un produit dans PostgreSQL
const deleteProductFromStock = async (productId) => {
  const { rows } = await pool.query(
    'DELETE FROM inventory.stock WHERE product_id = $1 RETURNING product_id',
    [String(productId)]
  );
  return rows;
};

module.exports = {
  getAllStocks,
  getStock,
  createStock,
  updateStock,
  deleteStock,
  deleteProductFromStock,
};
