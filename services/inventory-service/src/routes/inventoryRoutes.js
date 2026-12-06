'use strict';
const router = require('express').Router();
const c = require('../controllers/inventoryController');
const { authenticate, requireRole } = require('../middleware/authenticate');
const { asyncHandler } = require('../utils/HttpError');

router.use(authenticate); // tout est protégé : 401 sans jeton valide

router.get('/warehouses', requireRole('admin', 'analyst', 'logistics'), asyncHandler(c.listWarehouses));

router.get('/inventory/:productId',
  requireRole('admin', 'catalog_manager', 'analyst', 'logistics', 'service_account'), asyncHandler(c.getProductStock));
router.put('/inventory/:productId', requireRole('admin', 'logistics', 'service_account'), asyncHandler(c.updateProductStock));

// Saga (appelées par order-service avec la clé du compte technique)
router.post('/inventory/reservations', requireRole('admin', 'service_account'), asyncHandler(c.reserve));
router.post('/inventory/reservations/:orderId/release', requireRole('admin', 'service_account'), asyncHandler(c.release));
router.post('/inventory/reservations/:orderId/confirm', requireRole('admin', 'service_account'), asyncHandler(c.confirm));

module.exports = router;
