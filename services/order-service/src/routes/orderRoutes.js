'use strict';
const router = require('express').Router();
const c = require('../controllers/orderController');
const promo = require('../controllers/promotionController');
const { authenticate, requireRole } = require('../middleware/authenticate');
const { asyncHandler } = require('../utils/HttpError');

// Vitrine publique : campagne Black Friday active
router.get('/promotions/active', asyncHandler(promo.getActiveCampaign));

router.use(authenticate);

router.post('/orders', requireRole('admin', 'customer', 'service_account'), asyncHandler(c.createOrder));
router.get('/orders', requireRole('admin', 'analyst', 'logistics', 'service_account'), asyncHandler(c.listOrders));
router.get('/orders/:orderId', requireRole('admin', 'analyst', 'logistics', 'service_account'), asyncHandler(c.getOrder));

router.get('/promotions', requireRole('admin', 'catalog_manager', 'analyst', 'logistics', 'service_account'), asyncHandler(promo.listPromotions));
router.post('/promotions', requireRole('admin', 'catalog_manager'), asyncHandler(promo.createPromotion));
router.post('/promotions/black-friday', requireRole('admin', 'catalog_manager'), asyncHandler(promo.configureBlackFriday));

module.exports = router;
