const express = require('express');
const valueListController = require('../controllers/valueListController');

// Value list configuration. Admin access is enforced at mount time; record forms get the items of
// their LIST fields with the module schema (column `options`).
const router = express.Router();

router.get('/', valueListController.list);
router.post('/', valueListController.create);
router.get('/:id', valueListController.get);
router.put('/:id', valueListController.update);
router.delete('/:id', valueListController.remove);

module.exports = router;
