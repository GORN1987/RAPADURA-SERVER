const express = require('express');
const moduleActionController = require('../controllers/moduleActionController');

// Module actions (server/moduleActions). Each action checks who may run it (admins by default).
const router = express.Router();

router.get('/:tableName', moduleActionController.list);
router.post('/:tableName/:key/preview', moduleActionController.preview);
router.post('/:tableName/:key', moduleActionController.run);

module.exports = router;
