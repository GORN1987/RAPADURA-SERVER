// MCP server exposing the dynamic modules (their records, links and audit log) as tools,
// so AI assistants can read and change records from plain-language instructions.
// Every tool goes through the REST API with the caller's token: the same permissions apply.
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 500;

const INSTRUCTIONS = `This server manages the records of a CRM-like app made of dynamic modules (database tables defined by admins).
Workflow: call list_modules to find the module's table_name, then describe_module to learn its fields
(types, required/read-only flags, LIST options, related modules) before creating or updating records.
- LIST fields take the "value" (key) of one of their options, not the label.
- RELATIONSHIP fields take the id of a record of their related module.
- "teams" (team-scoped modules) takes an array of team ids; omitted on create = Global team.
- FILE fields cannot be set through this server; PASSWORD fields can be set but are never returned.
Ask the user to confirm before deleting records.`;

const moduleArg = z.string().regex(/^[A-Za-z0-9_]+$/).describe('Module table name, as returned by list_modules (e.g. "contacts").');
const idArg = z.number().int().positive().describe('Record id.');
const dataArg = z.record(z.string(), z.any())
    .describe('Field values keyed by field name (see describe_module). Read-only and system fields are ignored.');
const filtersArg = z.array(z.object({
    field: z.string().describe('Field name, or "id".'),
    operator: z.enum(['=', '!=', '>', '<', 'CONTAINS', 'IN']).default('=')
        .describe('CONTAINS is a case-insensitive substring match; IN takes an array of values.'),
    value: z.union([z.string(), z.number(), z.boolean(), z.array(z.union([z.string(), z.number()]))])
})).default([]).describe('Conditions combined with AND. Unknown fields are ignored.');
const linkArgs = {
    module: moduleArg,
    id: idArg,
    relationshipId: z.number().int().positive().describe('relationshipId of one of the module\'s relationships (see describe_module).'),
    side: z.enum(['primary', 'related']).describe('side of that relationship, as listed by describe_module.')
};

const path = (...parts) => `/${parts.map((part) => encodeURIComponent(String(part))).join('/')}`;

// The REST API decorates columns for the UI; the AI only needs what describes the field
const describeColumn = (col) => ({
    name: col.name,
    type: col.type,
    label: col.label,
    isRequired: Boolean(col.isRequired),
    isReadOnly: Boolean(col.isReadOnly),
    ...(col.relatedTable && { relatedTable: col.relatedTable }),
    ...(col.options && { options: col.options })
});

// The API returns PASSWORD fields decrypted for the record forms; they never go to the AI
const withoutPasswords = ({ columns = [], rows = [] }) => {
    const secret = columns.filter((col) => col.type === 'PASSWORD').map((col) => col.name);
    if (!secret.length) return rows;
    return rows.map((row) => Object.fromEntries(Object.entries(row).filter(([key]) => !secret.includes(key))));
};

const toResult = (value) => ({ content: [{ type: 'text', text: JSON.stringify(value, null, 2) }] });

// API errors become tool errors the model can read and recover from
const tool = (handler) => async (args) => {
    try {
        return toResult(await handler(args));
    } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error.message }] };
    }
};

/**
 * @param {{ request: (method: string, path: string, body?: object) => Promise<object> }} api
 */
const createModuleMcpServer = (api) => {
    const server = new McpServer({ name: 'rapadura-modules', version: '1.0.0' }, { instructions: INSTRUCTIONS });

    const search = async (module, filters) => {
        const result = await api.request('POST', `${path('modules', module)}/search`, { filters });
        return { columns: result.columns, rows: withoutPasswords(result) };
    };

    server.registerTool('list_modules', {
        title: 'List modules',
        description: 'Lists every module (display name, table_name, whether it is a system module).',
        annotations: { readOnlyHint: true }
    }, tool(async () => {
        const { modules } = await api.request('GET', '/modules');
        return modules.map(({ display_name, table_name, is_system }) => ({
            displayName: display_name,
            tableName: table_name,
            isSystem: Boolean(is_system)
        }));
    }));

    server.registerTool('describe_module', {
        title: 'Describe module',
        description: 'Returns the fields of a module (type, required, read-only, LIST options, related module) and its relationships to other modules.',
        inputSchema: { module: moduleArg },
        annotations: { readOnlyHint: true }
    }, tool(async ({ module }) => {
        // No record has id 0, so this returns the columns without loading the records
        const [{ columns }, { subpanels }] = await Promise.all([
            search(module, [{ field: 'id', operator: '=', value: 0 }]),
            api.request('GET', `${path('modules', module)}/relationships`)
        ]);
        return {
            module,
            fields: columns.map(describeColumn),
            relationships: subpanels.map((panel) => ({
                relationshipId: panel.relationshipId,
                side: panel.side,
                type: panel.type,
                targetModule: panel.targetTable,
                targetDisplayName: panel.targetDisplayName,
                ...(panel.fkField && { fkField: panel.fkField })
            }))
        };
    }));

    server.registerTool('search_records', {
        title: 'Search records',
        description: 'Lists the records of a module visible to the user, newest first, optionally filtered.',
        inputSchema: {
            module: moduleArg,
            filters: filtersArg,
            limit: z.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
            offset: z.number().int().min(0).default(0)
        },
        annotations: { readOnlyHint: true }
    }, tool(async ({ module, filters, limit, offset }) => {
        const { rows } = await search(module, filters);
        return { total: rows.length, offset, records: rows.slice(offset, offset + limit) };
    }));

    server.registerTool('get_record', {
        title: 'Get record',
        description: 'Returns one record of a module by id.',
        inputSchema: { module: moduleArg, id: idArg },
        annotations: { readOnlyHint: true }
    }, tool(async ({ module, id }) => {
        const { rows } = await search(module, [{ field: 'id', operator: '=', value: id }]);
        if (!rows.length) throw new Error(`Record ${id} of "${module}" not found or not accessible.`);
        return rows[0];
    }));

    server.registerTool('create_record', {
        title: 'Create record',
        description: 'Creates a record in a module and returns its id. Call describe_module first to know the fields.',
        inputSchema: { module: moduleArg, data: dataArg }
    }, tool(async ({ module, data }) => {
        const { id, message } = await api.request('POST', `${path('modules', module)}/records`, data);
        return { id, message };
    }));

    server.registerTool('update_record', {
        title: 'Update record',
        description: 'Updates the given fields of a record; fields left out keep their values.',
        inputSchema: { module: moduleArg, id: idArg, data: dataArg },
        annotations: { idempotentHint: true }
    }, tool(async ({ module, id, data }) => {
        const { message } = await api.request('PUT', path('modules', module, 'records', id), data);
        return { id, message };
    }));

    server.registerTool('delete_record', {
        title: 'Delete record',
        description: 'Permanently deletes a record. Confirm with the user first.',
        inputSchema: { module: moduleArg, id: idArg },
        annotations: { destructiveHint: true, idempotentHint: true }
    }, tool(async ({ module, id }) => {
        const { message } = await api.request('DELETE', path('modules', module, 'records', id));
        return { id, message };
    }));

    server.registerTool('list_linked_records', {
        title: 'List linked records',
        description: 'Lists the records linked to a record through one of its module\'s relationships.',
        inputSchema: linkArgs,
        annotations: { readOnlyHint: true }
    }, tool(async ({ module, id, relationshipId, side }) => {
        return withoutPasswords(await api.request('GET', path('modules', module, 'record', id, 'links', relationshipId, side)));
    }));

    server.registerTool('link_records', {
        title: 'Link records',
        description: 'Links a record to a record of the related module through a relationship.',
        inputSchema: { ...linkArgs, targetId: idArg.describe('Id of the record of the related module to link.') },
        annotations: { idempotentHint: true }
    }, tool(async ({ module, id, relationshipId, side, targetId }) =>
        api.request('POST', path('modules', module, 'record', id, 'links', relationshipId, side), { targetId })));

    server.registerTool('unlink_records', {
        title: 'Unlink records',
        description: 'Removes the link between a record and a record of the related module.',
        inputSchema: { ...linkArgs, targetId: idArg.describe('Id of the linked record to unlink.') },
        annotations: { destructiveHint: true, idempotentHint: true }
    }, tool(async ({ module, id, relationshipId, side, targetId }) =>
        api.request('DELETE', path('modules', module, 'record', id, 'links', relationshipId, side, targetId))));

    server.registerTool('get_record_audit', {
        title: 'Get record history',
        description: 'Returns the change history of a record\'s audited fields, newest first.',
        inputSchema: { module: moduleArg, id: idArg },
        annotations: { readOnlyHint: true }
    }, tool(async ({ module, id }) => {
        const { auditedFields, entries } = await api.request('GET', `${path('modules', module, 'records', id)}/audit`);
        return { auditedFields, entries };
    }));

    return server;
};

module.exports = { createModuleMcpServer };
