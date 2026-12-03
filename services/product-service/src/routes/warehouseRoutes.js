const express = require('express');
const router = express.Router();
const warehouseController = require('../controllers/warehousecontroller');
const { authenticate, requireRole } = require('../middleware/auth');

const WAREHOUSE_WRITERS = ['admin', 'logistics', 'service_account'];

router.get('/warehouses', warehouseController.listWarehouses);
router.get('/warehouses/:id', warehouseController.readWarehouse);
router.post('/warehouses', authenticate, requireRole(...WAREHOUSE_WRITERS), warehouseController.addWarehouse);
router.put('/warehouses/:id', authenticate, requireRole(...WAREHOUSE_WRITERS), warehouseController.updateWarehouse);
router.delete('/warehouses/:id', authenticate, requireRole(...WAREHOUSE_WRITERS), warehouseController.deleteWarehouse);

module.exports = router;
