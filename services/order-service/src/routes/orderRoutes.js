'use strict';
const router = require('express').Router();
const c = require('../controllers/orderController');
const { authenticate, requireRole } = require('../middleware/authenticate');
const { asyncHandler } = require('../utils/HttpError');

router.use(authenticate);

router.post('/orders', requireRole('admin', 'service_account'), asyncHandler(c.createOrder));
router.get('/orders', requireRole('admin', 'analyst', 'logistics', 'service_account'), asyncHandler(c.listOrders));
router.get('/orders/:orderId', requireRole('admin', 'analyst', 'logistics', 'service_account'), asyncHandler(c.getOrder));

module.exports = router;
