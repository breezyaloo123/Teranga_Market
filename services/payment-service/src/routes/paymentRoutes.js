'use strict';
const router = require('express').Router();
const c = require('../controllers/paymentController');
const { authenticate, requireRole } = require('../middleware/authenticate');
const { asyncHandler } = require('../utils/HttpError');

router.use(authenticate);

router.post('/payments', requireRole('admin', 'service_account'), asyncHandler(c.createPayment));
router.get('/payments/:orderId', requireRole('admin', 'service_account'), asyncHandler(c.getPayment));

module.exports = router;
