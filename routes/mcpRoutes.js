const express = require('express');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const { mcpAuthRouter, getOAuthProtectedResourceMetadataUrl } = require('@modelcontextprotocol/sdk/server/auth/router.js');
const { requireBearerAuth } = require('@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js');
const { createModuleMcpServer } = require('../mcp/moduleMcpServer');
const { createApiClient } = require('../mcp/apiClient');
const { oauthProvider, handleLogin } = require('../mcp/oauthProvider');

// MCP endpoint (Streamable HTTP, stateless) at /mcp, plus the OAuth server AI apps use to sign in
// (/.well-known/*, /authorize, /token, /register, /revoke, /oauth/login). Mounted at the app root.
// MCP_PUBLIC_URL is the address AI apps reach the server at (e.g. the ngrok https URL).
const publicUrl = new URL(process.env.MCP_PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`);
const mcpUrl = new URL('/mcp', publicUrl);

const router = express.Router();

router.use(mcpAuthRouter({
    provider: oauthProvider,
    issuerUrl: publicUrl,
    resourceServerUrl: mcpUrl,
    resourceName: 'Rapadura modules'
}));
router.post('/oauth/login', express.urlencoded({ extended: false }), handleLogin);

// Without a valid token the 401 points the AI app to the OAuth metadata, which starts the sign-in
const requireToken = requireBearerAuth({
    verifier: oauthProvider,
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(mcpUrl)
});

const methodNotAllowed = (req, res) => res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed: this MCP server is stateless, use POST.' },
    id: null
});

router.post('/mcp', requireToken, async (req, res) => {
    // The tools call this same server's REST API over loopback, with the caller's token
    const api = createApiClient({
        baseUrl: `http://127.0.0.1:${req.socket.localPort}/api`,
        getToken: async () => req.auth.token
    });
    const server = createModuleMcpServer(api);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });

    res.on('close', () => {
        transport.close();
        server.close();
    });

    try {
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
    } catch (error) {
        console.error('MCP request failure:', error);
        if (!res.headersSent) {
            res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
        }
    }
});
router.get('/mcp', methodNotAllowed);
router.delete('/mcp', methodNotAllowed);

module.exports = router;
