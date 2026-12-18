const express = require('express');
const userController = require('../controllers/usercontroller');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

// Routes publiques (sans jeton) : inscription crée automatiquement un rôle "customer"
router.post('/users/login', userController.login);
router.post('/auth/login', userController.login);
router.post('/users', userController.addUser);
router.post('/auth/register', userController.addUser);

// Profil personnel (tout utilisateur connecté)
router.get('/users/me', authenticate, userController.getProfile);
router.get('/auth/me', authenticate, userController.getProfile);

// Administration des utilisateurs et des rôles (réservé aux admins)
router.get('/users', authenticate, requireRole('admin'), userController.listUsers);
router.get('/users/:email', authenticate, requireRole('admin'), userController.getUserByEmail);
router.put('/users/:id', authenticate, requireRole('admin'), userController.updateUser);
router.delete('/users/:id', authenticate, requireRole('admin'), userController.deleteUser);
router.post('/users/:id/roles', authenticate, requireRole('admin'), userController.addUserRole);
router.delete('/users/:id/roles/:roleName', authenticate, requireRole('admin'), userController.deleteUserRole);

module.exports = router;
