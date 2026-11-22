const express = require('express');
const teamController = require('../controllers/teamController');

const router = express.Router();

// Options for the record "Teams" field
router.get('/options', teamController.getOptions);

module.exports = router;
