const {
  getAllWarehouses,
  getWarehouse,
  createWarehouse,
  updateWarehouse: saveWarehouse,
  deleteWarehouse,
} = require('../models/warehouse');

function validateWarehouse(body, requireId = false) {
  const requiredText = requireId
    ? ['warehouse_id', 'name', 'city', 'state']
    : ['name', 'city', 'state'];
  if (requiredText.some((key) => typeof body[key] !== 'string' || !body[key].trim())) {
    return `Champs requis : ${requiredText.join(', ')}.`;
  }
  if (!Number.isInteger(body.capacity_units) || body.capacity_units <= 0) {
    return 'capacity_units doit être un entier strictement positif.';
  }
  return null;
}

const listWarehouses = async (_req, res, next) => {
  try {
    const warehouses = await getAllWarehouses();
    return res.json(warehouses);
  } catch (error) {
    return next(error);
  }
};

const readWarehouse = async (req, res, next) => {
  try {
    const warehouse = await getWarehouse(req.params.id);
    if (!warehouse) {
      return res.status(404).json({ message: 'Warehouse non trouvé' });
    }
    return res.json(warehouse);
  } catch (error) {
    return next(error);
  }
};

const addWarehouse = async (req, res, next) => {
  try {
    const validationError = validateWarehouse(req.body, true);
    if (validationError) return res.status(400).json({ error: 'bad_request', message: validationError });
    const warehouse = await createWarehouse(req.body);
    return res.status(201).json(warehouse);
  } catch (error) {
    return next(error);
  }
};

const updateWarehouse = async (req, res, next) => {
  try {
    const validationError = validateWarehouse(req.body);
    if (validationError) return res.status(400).json({ error: 'bad_request', message: validationError });
    const warehouse = await saveWarehouse(req.params.id, req.body);
    if (!warehouse) {
      return res.status(404).json({ message: 'Warehouse non trouvé' });
    }
    return res.json(warehouse);
  } catch (error) {
    return next(error);
  }
};

const removeWarehouse = async (req, res, next) => {
  try {
    const warehouse = await deleteWarehouse(req.params.id);
    if (!warehouse) {
      return res.status(404).json({ message: 'Warehouse non trouvé' });
    }
    return res.json({ message: 'Warehouse supprimé avec succès' });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  listWarehouses,
  readWarehouse,
  addWarehouse,
  updateWarehouse,
  deleteWarehouse: removeWarehouse,
};
