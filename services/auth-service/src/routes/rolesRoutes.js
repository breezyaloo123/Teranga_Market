const express = require('express');
const rolesController = require('../controllers/rolescontroller');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.get('/roles', rolesController.listRoles);
router.post('/roles', rolesController.addRole);
router.delete('/roles/:id', rolesController.removeRole);

module.exports = router;
