const express = require('express');
const reportController = require('../controllers/reportController');

// Saved reports are global; module permissions are checked per report in the controller.
const router = express.Router();

router.get('/', reportController.list);
router.post('/', reportController.create);
router.get('/schema/:tableName', reportController.getSchema);
router.post('/preview', reportController.preview);
router.get('/:id/execute', reportController.execute);
router.post('/:id/execute', reportController.execute);
router.put('/:id', reportController.update);
router.delete('/:id', reportController.remove);

module.exports = router;
