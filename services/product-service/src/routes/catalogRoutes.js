const express = require('express');
const catalogController = require('../controllers/catalogcontroller');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();
const CATALOG_WRITERS = ['admin', 'catalog_manager'];

router.get('/products', catalogController.listProducts);
router.get('/products/:productId', catalogController.readProduct);
router.post('/products', authenticate, requireRole(...CATALOG_WRITERS), catalogController.addProduct);
router.post('/createproducts', authenticate, requireRole(...CATALOG_WRITERS), catalogController.addProduct);
router.put('/products/:productId', authenticate, requireRole(...CATALOG_WRITERS), catalogController.updateProduct);
router.delete('/products/:productId', authenticate, requireRole(...CATALOG_WRITERS), catalogController.deleteProduct);

module.exports = router;
