const emailService = require('../services/emailService');

class EmailController {
    async triggerFetch(req, res) {
        const { username, password, imapServer } = req.body;

        if (!username || !password || !imapServer) {
            return res.status(400).json({ error: 'Missing credentials or IMAP server details.' });
        }

        try {
            const count = await emailService.processAndFetchEmails(username, password, imapServer);
            return res.json({ success: true, message: `Successfully processed ${count} emails.` });
        } catch (error) {
            console.error('Operation Failed:', error);
            return res.status(500).json({ success: false, message: `Failed to process: ${error.message}` });
        }
    }

    async getEmails(req, res) {
        try {
            const page = parseInt(req.query.page, 10) || 1;
            const limit = parseInt(req.query.limit, 10) || 10;
            const sort = req.query.sort || 'DESC';

            const result = await emailService.getPaginatedEmails(page, limit, sort);

            return res.json({
                success: true,
                currentPage: page,
                ...result
            });
        } catch (error) {
            console.error('Failed to retrieve emails:', error);
            return res.status(500).json({ success: false, message: 'Failed to retrieve emails.' });
        }
    }
}

module.exports = new EmailController();