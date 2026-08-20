const imapService = require('./imapService');
const { executeQuery } = require('../db');

class EmailService {
    // Business formatting rule helper
    toMySQLDate(date) {
        return new Date(date)
            .toISOString()
            .slice(0, 19)
            .replace('T', ' ');
    }

    async processAndFetchEmails(username, password, imapServer) {
        // Interacts with your external IMAP system
        return await imapService.fetchAndSaveEmails(username, password, imapServer);
    }

    async saveEmailsToDB(emails) {
        console.log(`[Service] Formatting and batches-saving ${emails.length} items...`);

        const query = `
            INSERT INTO unread_emails
            (mail_uuid, sender_email, subject, received_at, snippet, is_read, raw_body)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
            sender_email=VALUES(sender_email),
            subject=VALUES(subject),
            received_at=VALUES(received_at),
            snippet=VALUES(snippet),
            is_read=VALUES(is_read),
            raw_body=VALUES(raw_body)
        `;

        for (const email of emails) {
            await executeQuery(query, [
                email.mail_uuid,
                email.sender_email,
                email.subject,
                this.toMySQLDate(email.received_at),
                email.snippet,
                0,
                email.raw_body
            ]);
        }
    }

    async getPaginatedEmails(page, limit, sort) {
        const offset = (page - 1) * limit;
        const order = sort.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

        const dataQuery = `SELECT * FROM unread_emails ORDER BY received_at ${order} LIMIT ? OFFSET ?`;
        const countQuery = `SELECT COUNT(*) as total FROM unread_emails`;

        const [rows, countResult] = await Promise.all([
            executeQuery(dataQuery, [Number(limit), Number(offset)]),
            executeQuery(countQuery)
        ]);

        const totalItems = countResult[0].total;

        return {
            emails: rows,
            totalItems,
            totalPages: Math.ceil(totalItems / limit)
        };
    }
}

module.exports = new EmailService();