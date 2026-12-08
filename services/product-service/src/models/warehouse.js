const { pool } = require('../config/postgres');

const getAllWarehouses = async () => {
  const { rows } = await pool.query(
    'SELECT warehouse_id, name, city, state, capacity_units FROM inventory.warehouses ORDER BY warehouse_id'
  );
  return rows;
};

const getWarehouse = async (id) => {
  const { rows } = await pool.query(
    'SELECT warehouse_id, name, city, state, capacity_units FROM inventory.warehouses WHERE warehouse_id = $1',
    [String(id)]
  );
  return rows[0] || null;
};

const createWarehouse = async ({ warehouse_id, name, city = 'Unknown', state = 'Unknown', capacity_units }) => {
  const { rows } = await pool.query(
    'INSERT INTO inventory.warehouses (warehouse_id, name, city, state, capacity_units) VALUES ($1, $2, $3, $4, $5) RETURNING warehouse_id, name, city, state, capacity_units',
    [String(warehouse_id), name, city, state, capacity_units]
  );
  return rows[0];
};

const updateWarehouse = async (id, { name, city, state, capacity_units }) => {
  const { rows } = await pool.query(
    `UPDATE inventory.warehouses
     SET name = COALESCE($2, name),
         city = COALESCE($3, city),
         state = COALESCE($4, state),
         capacity_units = COALESCE($5, capacity_units)
     WHERE warehouse_id = $1
     RETURNING warehouse_id, name, city, state, capacity_units`,
    [String(id), name ?? null, city ?? null, state ?? null, capacity_units ?? null]
  );
  return rows[0] || null;
};

const deleteWarehouse = async (id) => {
  const { rows } = await pool.query(
    'DELETE FROM inventory.warehouses WHERE warehouse_id = $1 RETURNING warehouse_id, name, city, state, capacity_units',
    [String(id)]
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