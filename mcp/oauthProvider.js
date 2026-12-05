// OAuth 2.1 authorization server for the MCP endpoint, so AI apps (claude.ai / Claude Desktop custom
// connectors, ChatGPT...) can connect with just the server URL: the user signs in with their app
// credentials on a login page and the AI gets that user's permissions.
//
// - Clients register themselves (dynamic client registration); stored in MySQL.
// - Access tokens are the app's usual JWTs (short-lived), so /api and /mcp accept them unchanged.
// - Refresh tokens are random, stored hashed in MySQL and rotated on every use; refreshing re-reads
//   the user's permissions.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { InvalidGrantError, InvalidTokenError } = require('@modelcontextprotocol/sdk/server/auth/errors.js');
const { executeQuery } = require('../db');
const authController = require('../controllers/authController');
const { renderLoginPage } = require('./loginPage');

const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_session_key';
const CLIENTS_TABLE = 'mcp_oauth_clients';
const REFRESH_TOKENS_TABLE = 'mcp_oauth_refresh_tokens';

const ACCESS_TOKEN_SECONDS = 60 * 60;
const REFRESH_TOKEN_DAYS = 30;
const LOGIN_REQUEST_MS = 10 * 60 * 1000;
const AUTHORIZATION_CODE_MS = 5 * 60 * 1000;
// Refresh tokens of the System Admin login (no user record) are stored with this user id
const SYSTEM_ADMIN_ID = 0;

const randomToken = () => crypto.randomBytes(32).toString('base64url');
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

// Short-lived, so kept in memory: pending login pages and issued authorization codes
// (a restart only means the user signs in again)
const loginRequests = new Map();
const authorizationCodes = new Map();

const takeUnexpired = (map, key) => {
    const entry = map.get(key);
    map.delete(key);
    return entry && entry.expiresAt > Date.now() ? entry : null;
};

setInterval(() => {
    const now = Date.now();
    for (const map of [loginRequests, authorizationCodes]) {
        for (const [key, entry] of map) if (entry.expiresAt <= now) map.delete(key);
    }
}, 60 * 1000).unref();

const ensureTables = async () => {
    await executeQuery(`
        CREATE TABLE IF NOT EXISTS \`${CLIENTS_TABLE}\` (
            client_id VARCHAR(64) PRIMARY KEY,
            client_info TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    await executeQuery(`
        CREATE TABLE IF NOT EXISTS \`${REFRESH_TOKENS_TABLE}\` (
            token_hash CHAR(64) PRIMARY KEY,
            client_id VARCHAR(64) NOT NULL,
            user_id INT NOT NULL,
            expires_at DATETIME NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX (user_id)
        )
    `);
};

const clientsStore = {
    async getClient(clientId) {
        const rows = await executeQuery(`SELECT client_info FROM \`${CLIENTS_TABLE}\` WHERE client_id = ?`, [clientId]);
        return rows.length ? JSON.parse(rows[0].client_info) : undefined;
    },
    async registerClient(client) {
        await executeQuery(
            `INSERT INTO \`${CLIENTS_TABLE}\` (client_id, client_info) VALUES (?, ?)`,
            [client.client_id, JSON.stringify(client)]
        );
        return client;
    }
};

// Issues an access token (JWT) and a new refresh token for the session claims
const issueTokens = async (clientId, claims) => {
    const accessToken = jwt.sign({ ...claims, client_id: clientId }, JWT_SECRET, { expiresIn: ACCESS_TOKEN_SECONDS });
    const refreshToken = randomToken();
    await executeQuery(
        `INSERT INTO \`${REFRESH_TOKENS_TABLE}\` (token_hash, client_id, user_id, expires_at)
         VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? DAY))`,
        [hashToken(refreshToken), clientId, claims.id || SYSTEM_ADMIN_ID, REFRESH_TOKEN_DAYS]
    );
    return {
        access_token: accessToken,
        token_type: 'bearer',
        expires_in: ACCESS_TOKEN_SECONDS,
        refresh_token: refreshToken
    };
};

const oauthProvider = {
    clientsStore,

    // Shows the login page; the sign-in is completed by handleLogin
    async authorize(client, params, res) {
        const requestId = randomToken();
        loginRequests.set(requestId, { clientId: client.client_id, params, expiresAt: Date.now() + LOGIN_REQUEST_MS });
        res.type('html').send(renderLoginPage({ requestId, clientName: client.client_name }));
    },

    async challengeForAuthorizationCode(client, authorizationCode) {
        const entry = authorizationCodes.get(authorizationCode);
        if (!entry || entry.clientId !== client.client_id) throw new InvalidGrantError('Invalid authorization code.');
        return entry.params.codeChallenge;
    },

    async exchangeAuthorizationCode(client, authorizationCode, codeVerifier, redirectUri) {
        const entry = takeUnexpired(authorizationCodes, authorizationCode);
        if (!entry || entry.clientId !== client.client_id) throw new InvalidGrantError('Invalid or expired authorization code.');
        if (redirectUri && redirectUri !== entry.params.redirectUri) throw new InvalidGrantError('redirect_uri does not match.');
        return issueTokens(client.client_id, entry.claims);
    },

    async exchangeRefreshToken(client, refreshToken) {
        const tokenHash = hashToken(refreshToken);
        const rows = await executeQuery(
            `SELECT user_id FROM \`${REFRESH_TOKENS_TABLE}\` WHERE token_hash = ? AND client_id = ? AND expires_at > NOW()`,
            [tokenHash, client.client_id]
        );
        if (!rows.length) throw new InvalidGrantError('Invalid or expired refresh token.');
        // Rotation: each refresh token works once
        await executeQuery(`DELETE FROM \`${REFRESH_TOKENS_TABLE}\` WHERE token_hash = ?`, [tokenHash]);

        const userId = rows[0].user_id;
        const claims = userId === SYSTEM_ADMIN_ID
            ? (process.env.ADMIN_USER ? authController.systemAdminClaims() : null)
            : await authController.getUserClaims(userId);
        if (!claims) throw new InvalidGrantError('The user of this session no longer exists.');
        return issueTokens(client.client_id, claims);
    },

    // Accepts the OAuth access tokens and the app's own session tokens (/api/auth/login)
    async verifyAccessToken(token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            return { token, clientId: decoded.client_id || 'app-session', scopes: [], expiresAt: decoded.exp };
        } catch (error) {
            throw new InvalidTokenError('Invalid or expired token.');
        }
    },

    // Access tokens expire on their own within the hour; revoking ends the refresh token
    async revokeToken(client, { token }) {
        await executeQuery(
            `DELETE FROM \`${REFRESH_TOKENS_TABLE}\` WHERE token_hash = ? AND client_id = ?`,
            [hashToken(token), client.client_id]
        );
    }
};

// POST of the login page: checks the credentials and sends the browser back to the AI app with a code
const handleLogin = async (req, res) => {
    const { request_id: requestId, username, password, action } = req.body || {};
    const request = loginRequests.get(requestId);
    if (!request || request.expiresAt <= Date.now()) {
        loginRequests.delete(requestId);
        return res.status(400).type('html').send(renderLoginPage({ expired: true }));
    }

    const { params, clientId } = request;
    const redirect = (query) => {
        loginRequests.delete(requestId);
        const url = new URL(params.redirectUri);
        Object.entries({ ...query, state: params.state }).forEach(([key, value]) => {
            if (value !== undefined) url.searchParams.set(key, value);
        });
        res.redirect(302, url.href);
    };

    if (action === 'deny') return redirect({ error: 'access_denied', error_description: 'The user denied access.' });

    try {
        const session = username && password ? await authController.authenticate(username, password) : null;
        if (!session?.claims) {
            const client = await clientsStore.getClient(clientId);
            const error = session?.passwordChangeRequired
                ? 'Your password is temporary: sign in to Rapadura CRM first to choose a new one.'
                : 'Invalid username or password.';
            return res.status(401).type('html').send(renderLoginPage({ requestId, clientName: client?.client_name, username, error }));
        }

        const code = randomToken();
        authorizationCodes.set(code, { clientId, params, claims: session.claims, expiresAt: Date.now() + AUTHORIZATION_CODE_MS });
        return redirect({ code });
    } catch (error) {
        console.error('MCP OAuth sign-in failure:', error);
        return redirect({ error: 'server_error', error_description: 'Sign-in failed.' });
    }
};

module.exports = { oauthProvider, handleLogin, ensureTables };
