// Les routes relient une adresse, les rôles autorisés (matrice des droits) et un contrôleur.
const express = require('express');
const { requireRole } = require('../middleware/auth');
const orderController = require('../controllers/orderController');

const router = express.Router();
const READERS = ['admin', 'analyst', 'logistics', 'service_account'];
const WRITERS = ['admin', 'customer', 'service_account'];

router.get('/customers', requireRole(...READERS), orderController.listCustomers);
router.post('/customers', requireRole(...WRITERS), orderController.createCustomer);

router.get('/', requireRole(...READERS), orderController.listOrders);
router.get('/:orderId', requireRole(...READERS), orderController.getOrder);
router.post('/', requireRole(...WRITERS), orderController.createOrder);

module.exports = router;
