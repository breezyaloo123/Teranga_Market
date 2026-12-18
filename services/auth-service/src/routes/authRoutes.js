'use strict';
const router = require('express').Router();
const c = require('../controllers/authController');
const { authenticate, requireRole } = require('../middleware/authenticate');
const { asyncHandler } = require('../utils/HttpError');

// Publiques
router.post('/auth/register', asyncHandler(c.register));
router.post('/auth/login', asyncHandler(c.login));
router.post('/auth/refresh', asyncHandler(c.refresh));

// Utilisateur authentifié
router.get('/auth/me', authenticate, asyncHandler(c.me));

// Administration : rôle admin uniquement
router.get('/admin/users', authenticate, requireRole('admin'), asyncHandler(c.getUsers));
router.post('/admin/users', authenticate, requireRole('admin'), asyncHandler(c.createUser));
router.get('/admin/roles', authenticate, requireRole('admin'), asyncHandler(c.getRoles));
router.post('/admin/roles', authenticate, requireRole('admin'), asyncHandler(c.grantRole));
router.delete('/admin/roles', authenticate, requireRole('admin'), asyncHandler(c.revokeRole));

module.exports = router;
