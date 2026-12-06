const express = require('express');
const dashboardController = require('../controllers/dashboardController');

const router = express.Router();

router.get('/', dashboardController.getAllDashboards);
router.post('/', dashboardController.createDashboard);
router.put('/:id', dashboardController.updateDashboard);

module.exports = router;
