const express = require('express');
const emailLogController = require('../controllers/emailLogController');

// Email log and diagnostics. Admin access is enforced at mount time.
const router = express.Router();

router.get('/', emailLogController.list);
router.delete('/', emailLogController.clear);
router.get('/summary', emailLogController.summary);
router.get('/diagnostics', emailLogController.diagnostics);
router.get('/settings', emailLogController.getSettings);
router.put('/settings', emailLogController.saveSettings);

module.exports = router;
