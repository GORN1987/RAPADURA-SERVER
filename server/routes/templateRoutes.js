const express = require('express');
const templateController = require('../controllers/templateController');
const uploadService = require('../services/uploadService');

// Template configuration. Admin access is enforced at mount time; templates are used on records
// through the module routes.
const router = express.Router();

router.get('/', templateController.list);
router.post('/', templateController.create);
// The request body is the image file itself (stored in server/upload)
router.post('/images', express.raw({ type: '*/*', limit: uploadService.MAX_IMAGE_BYTES }), templateController.uploadImage);
router.get('/:id', templateController.get);
router.put('/:id', templateController.update);
router.delete('/:id', templateController.remove);

module.exports = router;
