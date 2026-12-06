const { simpleParser } = require('mailparser');

/*
 * Turns a stored / parsed email body into displayable content.
 *
 * Some messages reach the parser without their top-level headers, so what gets stored is the raw
 * MIME body: multipart boundaries, part headers, base64 attachments, or HTML still in
 * quoted-printable encoding (=3D, soft line breaks). Such bodies are re-parsed here with the
 * missing header rebuilt, which yields the real HTML / text and drops attachment data.
 */

const SNIPPET_LENGTH = 150;

// "--boundary" on the first non-empty line, followed by part headers
const getLeadingBoundary = (raw) => {
    const match = /^\s*--([^\s"]{1,200})\s*\r?\n/.exec(raw);
    return match && /^content-type:/im.test(raw.slice(0, 4000)) ? match[1] : null;
};

const isQuotedPrintable = (raw) => /=3D/i.test(raw) || /=\r?\n/.test(raw);

const looksLikeHtml = (raw) => /<(html|body|div|p|br|table|span|a)\b/i.test(raw);

const getHtmlCharset = (raw) => {
    const match = /charset\s*=\s*["']?([a-z0-9_-]+)/i.exec(raw.slice(0, 4000));
    return match ? match[1] : 'utf-8';
};

const decodeEntities = (text) => text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");

// Whole body as plain text with collapsed whitespace (text part preferred, else the HTML stripped)
const toPlainText = ({ html, text }) => {
    const source = text || decodeEntities(String(html || '')
        .replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<[^>]+>/g, ' '));
    return source.replace(/\s+/g, ' ').trim();
};

// Plain-text preview for list cards
const toSnippet = (body) => {
    const compact = toPlainText(body);
    return compact.length > SNIPPET_LENGTH ? `${compact.slice(0, SNIPPET_LENGTH)}…` : compact;
};

// Characters already lost before the body was stored (U+FFFD) would be re-decoded as "ï¿½" by
// non-UTF-8 parts, so they travel through the parser as a control character and are put back after
const LOST_CHAR = /�/g;
const LOST_CHAR_TOKEN = '\u0001';
const protectLostChars = (raw) => raw.replace(LOST_CHAR, LOST_CHAR_TOKEN);
const restoreLostChars = (value) => (typeof value === 'string' ? value.replace(/\u0001/g, '�') : value);

const fromParsed = (parsed) => ({
    html: restoreLostChars(parsed.html || parsed.textAsHtml || ''),
    text: restoreLostChars(parsed.text || ''),
    attachments: (parsed.attachments || []).map((att) => ({
        filename: att.filename || 'attachment',
        contentType: att.contentType,
        size: att.size
    }))
});

/**
 * { html, text, attachments, repaired } for a stored body. `repaired` is true when the body was
 * raw MIME / quoted-printable and had to be decoded.
 */
const normalizeBody = async (rawBody) => {
    const raw = String(rawBody || '');

    const boundary = getLeadingBoundary(raw);
    if (boundary) {
        const header = `MIME-Version: 1.0\r\nContent-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n`;
        return { ...fromParsed(await simpleParser(header + protectLostChars(raw))), repaired: true };
    }

    if (isQuotedPrintable(raw)) {
        const type = looksLikeHtml(raw) ? 'text/html' : 'text/plain';
        const header = `MIME-Version: 1.0\r\nContent-Type: ${type}; charset=${getHtmlCharset(raw)}\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n`;
        return { ...fromParsed(await simpleParser(header + protectLostChars(raw))), repaired: true };
    }

    return looksLikeHtml(raw)
        ? { html: raw, text: '', attachments: [], repaired: false }
        : { html: '', text: raw, attachments: [], repaired: false };
};

module.exports = { normalizeBody, toSnippet, toPlainText };
