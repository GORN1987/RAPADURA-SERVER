// Sign-in page shown when an AI app connects to the MCP server (OAuth authorization step)

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

const renderLoginPage = ({ requestId, clientName, username, error, expired } = {}) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in · Rapadura</title>
<style>
    :root { color-scheme: light dark; --bg: #f4f5f7; --card: #fff; --text: #1d2330; --muted: #5f6b7a; --border: #d5dae1; --accent: #1f6feb; --error: #c62828; }
    @media (prefers-color-scheme: dark) { :root { --bg: #14171c; --card: #1e232b; --text: #e7eaee; --muted: #9aa5b1; --border: #343c47; --accent: #4c8dff; --error: #ff6b6b; } }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 16px; background: var(--bg); color: var(--text); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
    main { width: 100%; max-width: 380px; background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 28px; }
    h1 { margin: 0 0 4px; font-size: 20px; }
    p { margin: 0 0 20px; color: var(--muted); }
    label { display: block; margin-bottom: 14px; font-weight: 600; font-size: 13px; }
    input { display: block; width: 100%; margin-top: 6px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: transparent; color: inherit; font: inherit; }
    input:focus { outline: 2px solid var(--accent); outline-offset: -1px; }
    .error { margin-bottom: 16px; color: var(--error); font-weight: 600; }
    .actions { display: flex; gap: 10px; margin-top: 20px; }
    button { flex: 1; padding: 10px; border-radius: 8px; border: 1px solid var(--border); background: transparent; color: inherit; font: inherit; font-weight: 600; cursor: pointer; }
    button[value="allow"] { background: var(--accent); border-color: var(--accent); color: #fff; }
</style>
</head>
<body>
<main>
${expired ? `
    <h1>Sign-in expired</h1>
    <p>This sign-in request is no longer valid. Start the connection again from your AI app.</p>
` : `
    <h1>Sign in to Rapadura</h1>
    <p><strong>${escapeHtml(clientName || 'An AI app')}</strong> wants to access your modules and records with your permissions.</p>
    ${error ? `<div class="error" role="alert">${escapeHtml(error)}</div>` : ''}
    <form method="post" action="/oauth/login">
        <input type="hidden" name="request_id" value="${escapeHtml(requestId)}">
        <label>Username or email<input name="username" autocomplete="username" value="${escapeHtml(username)}" required autofocus></label>
        <label>Password<input name="password" type="password" autocomplete="current-password" required></label>
        <div class="actions">
            <button type="submit" name="action" value="deny" formnovalidate>Deny</button>
            <button type="submit" name="action" value="allow">Allow</button>
        </div>
    </form>
`}
</main>
</body>
</html>`;

module.exports = { renderLoginPage };
