const Imap = require('node-imap');
const { simpleParser } = require('mailparser');
const emailService = require('./emailService');
class ImapService {
    fetchAndSaveEmails(username, password, imapServer) {
        const imap = new Imap({
            user: username,
            password: password,
            host: imapServer,
            port: 993,
            tls: { rejectUnauthorized: false }
        });

        let emailList = [];
        let mailCount = 0;

        return new Promise((resolve, reject) => {
            imap.once('ready', () => {
                console.log('Successfully connected and authenticated.');

                imap.openBox('INBOX', true, (err, box) => {
                    if (err) return reject(err);

                    imap.search(['UNSEEN'], (err, results) => {
                        if (err) return reject(err);

                        console.log(`Found ${results.length} unread emails.`);

                        if (!results.length) {
                            imap.end();
                            return resolve(0);
                        }

                        // Cap results at 20 max per batch execution
                        const targetResults = results.slice(0, 20);
                        
                        const fetch = imap.fetch(targetResults, {
                            bodies: '',
                            struct: true
                        });

                        fetch.on('message', (msg, seqno) => {
                            msg.on('body', (stream) => {
                                simpleParser(stream, async (err, parsed) => {
                                    if (err) {
                                        console.error(`Error parsing message ${seqno}:`, err);
                                        mailCount++;
                                        return;
                                    }

                                    const htmlBody = parsed.html || parsed.textAsHtml || parsed.text || '';

                                    const emailData = {
                                        mail_uuid: `uuid-${seqno}-${Date.now()}`,
                                        sender_email: parsed.from ? parsed.from.text : `sender-${seqno}@example.com`,
                                        subject: parsed.subject || `Subject ${seqno}`,
                                        received_at: parsed.date ? parsed.date.toISOString() : new Date().toISOString(),
                                        snippet: parsed.text ? parsed.text.substring(0, 150) : 'No preview layout.',
                                        raw_body: htmlBody
                                    };

                                    emailList.push(emailData);
                                    mailCount++;

                                    if (mailCount === targetResults.length) {
                                        try {
                                            await emailService.saveEmailsToDB(emailList);
                                            resolve(mailCount);
                                        } catch (dbErr) {
                                            reject(dbErr);
                                        } finally {
                                            imap.end();
                                        }
                                    }
                                });
                            });
                        });

                        fetch.on('error', (err) => {
                            reject(err);
                            imap.end();
                        });
                    });
                });
            });

            imap.on('error', (err) => {
                reject(new Error(`IMAP Connection Error: ${err.message}`));
            });

            imap.on('end', () => {
                console.log('IMAP connection ended.');
            });

            imap.connect();
        });
    }
}

module.exports = new ImapService();