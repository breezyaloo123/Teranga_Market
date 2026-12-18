const express = require('express');
const router = express.Router();
const warehouseController = require('../controllers/warehousecontroller');
const { requireRole } = require('../middleware/auth');

router.get('/warehouses', requireRole('admin', 'analyst', 'logistics'), warehouseController.listWarehouses);
router.get('/warehouses/:id', requireRole('admin', 'analyst', 'logistics'), warehouseController.readWarehouse);
router.post('/warehouses', requireRole('admin', 'logistics'), warehouseController.addWarehouse);
router.put('/warehouses/:id', requireRole('admin', 'logistics'), warehouseController.updateWarehouse);
router.delete('/warehouses/:id', requireRole('admin', 'logistics'), warehouseController.deleteWarehouse);

module.exports = router;