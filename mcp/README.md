# MCP server

Exposes the dynamic modules to AI assistants (Claude, Cursor, ChatGPT…) through the
[Model Context Protocol](https://modelcontextprotocol.io), so they can read and change records
from plain-language instructions ("create a contact named Ann at Acme", "close every open ticket of Bob").

The tools call the REST API with a user's token, so the AI has exactly that user's module
permissions and team visibility. New modules and fields are picked up automatically.

| Tool | REST call |
| --- | --- |
| `list_modules` | `GET /api/modules` |
| `describe_module` | fields (types, required, LIST options) and relationships of a module |
| `search_records`, `get_record` | `POST /api/modules/:module/search` |
| `create_record` | `POST /api/modules/:module/records` |
| `update_record` | `PUT /api/modules/:module/records/:id` |
| `delete_record` | `DELETE /api/modules/:module/records/:id` |
| `list_linked_records`, `link_records`, `unlink_records` | `/api/modules/:module/record/:id/links/:relId/:side` |
| `get_record_audit` | `GET /api/modules/:module/records/:id/audit` |

Create a dedicated user for the AI and give it only the module permissions it needs.

## Local clients (stdio)

The API must be running (`node index.js`). Claude Code:

```sh
claude mcp add rapadura -e MCP_USERNAME=ai_user -e MCP_PASSWORD=secret -e RAPADURA_API_URL=http://localhost:5000/api -- node C:/Users/Admin/Documents/email-scraper-app/server/mcp/stdio.js
```

Claude Desktop (`claude_desktop_config.json`), Cursor and others:

```json
{
  "mcpServers": {
    "rapadura": {
      "command": "node",
      "args": ["C:/Users/Admin/Documents/email-scraper-app/server/mcp/stdio.js"],
      "env": {
        "RAPADURA_API_URL": "http://localhost:5000/api",
        "MCP_USERNAME": "ai_user",
        "MCP_PASSWORD": "secret"
      }
    }
  }
}
```

The server signs in again when the session expires.

## Remote clients (HTTP + OAuth)

The API also serves MCP at `/mcp` (Streamable HTTP, stateless), with a built-in OAuth 2.1 server:
AI apps only need the URL. When connecting, a browser page asks for the app's username (or email)
and password; the AI then acts as that user. Sessions renew themselves for 30 days.

1. Expose the server over https (e.g. `ngrok http 5000`; a free static domain keeps the URL stable).
2. Set the public address in `server/.env` and restart the server:
   ```
   MCP_PUBLIC_URL=https://your-subdomain.ngrok-free.app
   ```
   (Without it, `http://localhost:<PORT>` is used, which only works for clients on this machine.)
3. Add the connector:
   - **Claude Desktop / claude.ai**: Settings → Connectors → Add custom connector →
     URL `https://your-subdomain.ngrok-free.app/mcp` (leave the OAuth client fields empty) → Connect, then sign in.
   - **Claude Code**: `claude mcp add --transport http rapadura https://your-subdomain.ngrok-free.app/mcp`,
     then `/mcp` → Authenticate.

ngrok's free plan shows a "You are about to visit" page before the sign-in page: click Visit Site.

Clients that cannot do OAuth can still send `Authorization: Bearer <token from /api/auth/login>`.

Signed-in AI apps are stored in the `mcp_oauth_clients` and `mcp_oauth_refresh_tokens` tables;
deleting a user's rows from `mcp_oauth_refresh_tokens` signs those apps out within the hour.
