#!/usr/bin/env node
// MCP server over stdio, for clients that launch a local process (Claude Desktop, Claude Code, Cursor...).
// It signs in to the running API and acts with that user's permissions.
//
// Environment:
//   RAPADURA_API_URL   API root (default http://localhost:5000/api)
//   MCP_USERNAME / MCP_PASSWORD   credentials of the user the AI acts as (re-signs in when the session expires)
//   MCP_TOKEN          alternatively, a JWT from /api/auth/login
//
// Nothing may be written to stdout except MCP messages: log to stderr.
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { createModuleMcpServer } = require('./moduleMcpServer');
const { createApiClient, login } = require('./apiClient');

const baseUrl = process.env.RAPADURA_API_URL || 'http://localhost:5000/api';
const { MCP_USERNAME, MCP_PASSWORD, MCP_TOKEN } = process.env;
const hasCredentials = Boolean(MCP_USERNAME && MCP_PASSWORD);

if (!hasCredentials && !MCP_TOKEN) {
    console.error('Set MCP_USERNAME and MCP_PASSWORD (or MCP_TOKEN) for the MCP server to sign in.');
    process.exit(1);
}

let token = MCP_TOKEN || null;
const signIn = async () => {
    token = await login(baseUrl, MCP_USERNAME, MCP_PASSWORD);
};

const api = createApiClient({
    baseUrl,
    getToken: async () => {
        if (!token) await signIn();
        return token;
    },
    refreshToken: hasCredentials ? signIn : undefined
});

createModuleMcpServer(api)
    .connect(new StdioServerTransport())
    .then(() => console.error(`MCP server ready (API: ${baseUrl})`))
    .catch((error) => {
        console.error('MCP server failed to start:', error);
        process.exit(1);
    });
