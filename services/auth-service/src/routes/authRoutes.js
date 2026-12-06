'use strict';
const router = require('express').Router();
const c = require('../controllers/authController');
const { authenticate, requireRole } = require('../middleware/authenticate');
const { asyncHandler } = require('../utils/HttpError');

// Publiques
router.post('/auth/login', asyncHandler(c.login));
router.post('/auth/refresh', asyncHandler(c.refresh));

// Administration : rôle admin uniquement
router.post('/admin/users', authenticate, requireRole('admin'), asyncHandler(c.createUser));
router.post('/admin/roles', authenticate, requireRole('admin'), asyncHandler(c.grantRole));

module.exports = router;
