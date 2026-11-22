const express = require('express');
const moduleLogicController = require('../controllers/moduleLogicController');

// Settings of the custom module logic (server/moduleLogic). Admin access is enforced at mount time.
const router = express.Router();

router.get('/:tableName', moduleLogicController.list);
router.put('/:tableName/:key', moduleLogicController.save);

module.exports = router;
