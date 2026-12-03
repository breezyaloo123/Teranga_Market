const {
  getAllStocks,
  getStock,
  createStock,
  updateStock: saveStock,
  deleteStock: removeStock,
} = require('../models/stock');

function validateQuantities(quantityOnHand, quantityReserved = 0) {
  if (!Number.isInteger(quantityOnHand) || quantityOnHand < 0) {
    return 'quantity_on_hand doit être un entier positif ou nul.';
  }
  if (!Number.isInteger(quantityReserved) || quantityReserved < 0) {
    return 'quantity_reserved doit être un entier positif ou nul.';
  }
  if (quantityReserved > quantityOnHand) {
    return 'quantity_reserved ne peut pas dépasser quantity_on_hand.';
  }
  return null;
}

const listStocks = async (_req, res, next) => {
  try {
    const stocks = await getAllStocks();
    return res.json(stocks);
  } catch (error) {
    return next(error);
  }
};

const readStock = async (req, res, next) => {
  try {
    const stock = await getStock(req.params.productId, req.params.warehouseId);
    if (!stock) {
      return res.status(404).json({ message: 'Stock non trouvé' });
    }
    return res.json(stock);
  } catch (error) {
    return next(error);
  }
};

const addStock = async (req, res, next) => {
  try {
    if (typeof req.body.product_id !== 'string' || !req.body.product_id.trim()
        || typeof req.body.warehouse_id !== 'string' || !req.body.warehouse_id.trim()) {
      return res.status(400).json({
        error: 'bad_request',
        message: 'product_id et warehouse_id sont requis.',
      });
    }
    const validationError = validateQuantities(
      req.body.quantity_on_hand,
      req.body.quantity_reserved ?? 0
    );
    if (validationError) return res.status(400).json({ error: 'bad_request', message: validationError });
    const stock = await createStock(req.body);
    return res.status(201).json(stock);
  } catch (error) {
    return next(error);
  }
};

const updateStock = async (req, res, next) => {
  try {
    const current = await getStock(req.params.productId, req.params.warehouseId);
    if (!current) return res.status(404).json({ message: 'Stock non trouvé' });
    const reserved = req.body.quantity_reserved ?? current.quantity_reserved;
    const validationError = validateQuantities(req.body.quantity_on_hand, reserved);
    if (validationError) return res.status(400).json({ error: 'bad_request', message: validationError });
    const stock = await saveStock(
      req.params.productId,
      req.params.warehouseId,
      req.body.quantity_on_hand,
      req.body.quantity_reserved
    );
    return res.json(stock);
  } catch (error) {
    return next(error);
  }
};

const deleteStock = async (req, res, next) => {
  try {
    const stock = await removeStock(req.params.productId, req.params.warehouseId);
    if (!stock) {
      return res.status(404).json({ message: 'Stock non trouvé' });
    }
    return res.json({ message: 'Stock supprimé avec succès' });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  listStocks,
  readStock,
  addStock,
  updateStock,
  deleteStock,
};
