/*
 * Rebuilds the list preview (snippet) of every stored email from its decoded body. Emails whose
 * headers didn't parse were saved with raw MIME text as their preview. Bodies are not changed.
 *
 * Usage (from the server folder): node scripts/rebuildEmailSnippets.js
 */
require('dotenv').config();

const { executeQuery } = require('../db');
const { normalizeBody, toSnippet } = require('../services/emailBodyService');

const run = async () => {
    const ids = await executeQuery('SELECT id FROM unread_emails ORDER BY id');
    let updated = 0;

    // One body at a time: some are several MB
    for (const { id } of ids) {
        const [row] = await executeQuery('SELECT raw_body, snippet FROM unread_emails WHERE id = ?', [id]);
        const snippet = toSnippet(await normalizeBody(row.raw_body)) || 'No preview available.';
        if (snippet !== row.snippet) {
            await executeQuery('UPDATE unread_emails SET snippet = ? WHERE id = ?', [snippet, id]);
            updated += 1;
        }
    }
    console.log(`Rebuilt ${updated} of ${ids.length} previews.`);
};

run()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error('Rebuilding email previews failed:', err);
        process.exit(1);
    });
