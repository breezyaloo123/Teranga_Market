const express = require('express');
const catalogController = require('../controllers/catalogcontroller');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/products', catalogController.listProducts);
router.get('/products/:productId', catalogController.readProduct);
router.post('/products/black-friday', requireRole('admin', 'catalog_manager', 'service_account'), catalogController.syncBlackFriday);
router.post('/createproducts', catalogController.addProduct);
router.put('/products/:productId', catalogController.updateProduct);
router.delete('/products/:productId', catalogController.deleteProduct);

module.exports = router;