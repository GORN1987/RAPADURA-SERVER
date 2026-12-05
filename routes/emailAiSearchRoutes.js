const express = require('express');
const controller = require('../controllers/emailAiSearchController');

// AI search of the emails through Ollama. Auth is applied at mount time; each user sees their own searches.
const router = express.Router();

router.get('/', controller.list);
router.post('/', controller.start);
router.patch('/flags/:flagId', controller.setFlagStatus);
router.get('/:id', controller.get);
router.post('/:id/cancel', controller.cancel);
router.delete('/:id', controller.remove);

module.exports = router;
