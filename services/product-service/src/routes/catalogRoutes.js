const express = require('express');
const catalogController = require('../controllers/catalogcontroller');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/products', requireRole('admin', 'catalog_manager', 'analyst', 'logistics', 'service_account', 'customer'), catalogController.listProducts);
router.get('/products/:productId', requireRole('admin', 'catalog_manager', 'analyst', 'logistics', 'service_account', 'customer'), catalogController.readProduct);
router.post('/products/black-friday', requireRole('admin', 'catalog_manager', 'service_account'), catalogController.syncBlackFriday);
router.post('/createproducts', requireRole('admin', 'catalog_manager'), catalogController.addProduct);
router.put('/products/:productId', requireRole('admin', 'catalog_manager'), catalogController.updateProduct);
router.delete('/products/:productId', requireRole('admin', 'catalog_manager'), catalogController.deleteProduct);

module.exports = router;