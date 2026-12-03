const express = require('express');
const paymentController = require('../controllers/paymentController');
const { requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', requireRole('admin', 'analyst', 'service_account', 'customer'), paymentController.list);
router.get('/:paymentId', requireRole('admin', 'analyst', 'service_account', 'customer'), paymentController.getOne);
router.post('/', requireRole('admin', 'service_account'), paymentController.create);
router.patch('/:paymentId/status', requireRole('admin', 'service_account'), paymentController.updateStatus);

module.exports = router;
