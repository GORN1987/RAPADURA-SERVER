const express = require('express');
const relationshipController = require('../controllers/relationshipController');

// Relationship configuration. Admin access is enforced at mount time.
const router = express.Router();

router.get('/', relationshipController.listForModule);
router.post('/', relationshipController.create);
router.put('/:id', relationshipController.updateSubpanels);
router.delete('/:id', relationshipController.remove);

module.exports = router;
