const { pool } = require('../config/postgres');

const getAllWarehouses = async () => {
  const { rows } = await pool.query(
    `SELECT warehouse_id, name, city, state, capacity_units
     FROM inventory.warehouses ORDER BY warehouse_id`
  );
  return rows;
};

const getWarehouse = async (warehouseId) => {
  const { rows } = await pool.query(
    `SELECT warehouse_id, name, city, state, capacity_units
     FROM inventory.warehouses WHERE warehouse_id = $1`,
    [warehouseId]
  );
  return rows[0] || null;
};

const createWarehouse = async ({ warehouse_id, name, city, state, capacity_units }) => {
  const { rows } = await pool.query(
    `INSERT INTO inventory.warehouses
       (warehouse_id, name, city, state, capacity_units)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING warehouse_id, name, city, state, capacity_units`,
    [warehouse_id, name, city, state, capacity_units]
  );
  return rows[0];
};

const updateWarehouse = async (warehouseId, { name, city, state, capacity_units }) => {
  const { rows } = await pool.query(
    `UPDATE inventory.warehouses
     SET name = $2, city = $3, state = $4, capacity_units = $5
     WHERE warehouse_id = $1
     RETURNING warehouse_id, name, city, state, capacity_units`,
    [warehouseId, name, city, state, capacity_units]
  );
  return rows[0] || null;
};

const deleteWarehouse = async (warehouseId) => {
  const { rows } = await pool.query(
    `DELETE FROM inventory.warehouses WHERE warehouse_id = $1
     RETURNING warehouse_id, name, city, state, capacity_units`,
    [warehouseId]
  );
  return rows[0] || null;
};

module.exports = {
  getAllWarehouses,
  getWarehouse,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
};
