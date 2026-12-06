const express = require('express');
const userController = require('../controllers/userController');

// User & permission management. Admin access is enforced at mount time.
const router = express.Router();

router.get('/:userId/permissions', userController.getUserPermissions);
router.put('/:userId/permissions', userController.saveUserPermissions);

module.exports = router;
