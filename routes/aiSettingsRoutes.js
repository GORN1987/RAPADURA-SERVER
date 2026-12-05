const express = require('express');
const controller = require('../controllers/emailAiSearchController');

// Ollama address and model of the AI features. Admin access is enforced at mount time.
const router = express.Router();

router.get('/', controller.getSettings);
router.put('/', controller.saveSettings);
router.post('/test', controller.test);

module.exports = router;
