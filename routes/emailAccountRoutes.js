const express = require('express');
const emailAccountController = require('../controllers/emailAccountController');

// Outbound (SMTP / Exchange) and inbound (IMAP) mail accounts. Admin access is enforced at mount
// time; the Microsoft sign-in callback is mounted publicly in routes/index.js.
const router = express.Router();

router.get('/', emailAccountController.list);
router.post('/', emailAccountController.create);
router.get('/:id', emailAccountController.get);
router.put('/:id', emailAccountController.update);
router.delete('/:id', emailAccountController.remove);
router.post('/:id/default', emailAccountController.setDefault);
router.post('/:id/test', emailAccountController.test);
router.post('/:id/sync', emailAccountController.sync);
router.post('/:id/exchange/authorize', emailAccountController.exchangeAuthorize);
router.delete('/:id/exchange/connection', emailAccountController.exchangeDisconnect);

module.exports = router;
