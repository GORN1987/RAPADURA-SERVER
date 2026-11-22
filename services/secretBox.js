const crypto = require('crypto');

/*
 * Encrypts credentials kept in the database (mail server passwords, OAuth secrets and tokens) with
 * AES-256-GCM. The key comes from EMAIL_SECRET_KEY, falling back to JWT_SECRET; changing it makes
 * the stored secrets unreadable, so they must be entered again.
 */

const KEY_SOURCE = process.env.EMAIL_SECRET_KEY || process.env.JWT_SECRET || 'your_super_secret_session_key';
const KEY = crypto.createHash('sha256').update(KEY_SOURCE).digest();
const PREFIX = 'v1';

if (!process.env.EMAIL_SECRET_KEY) {
    console.warn('EMAIL_SECRET_KEY is not set: stored email credentials are encrypted with the fallback key.');
}

// "v1:<iv>:<tag>:<data>" (base64 parts)
const encryptSecret = (plain) => {
    if (plain === null || plain === undefined || plain === '') return null;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', KEY, iv);
    const data = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
    return [PREFIX, iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
};

// null when there is nothing stored or it can't be decrypted with the current key
const decryptSecret = (stored) => {
    if (!stored) return null;
    const [prefix, iv, tag, data] = String(stored).split(':');
    if (prefix !== PREFIX || !iv || !tag || data === undefined) return null;
    try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', KEY, Buffer.from(iv, 'base64'));
        decipher.setAuthTag(Buffer.from(tag, 'base64'));
        return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
    } catch (err) {
        console.error('Could not decrypt a stored email credential (was the key changed?):', err.message);
        return null;
    }
};

module.exports = { encryptSecret, decryptSecret };
