const { executeQuery } = require('../../db');
const emailAccountService = require('../../services/emailAccountService');
const outboundEmailService = require('../../services/outboundEmailService');
const emailLogService = require('../../services/emailLogService');
const { getPrimaryEmail } = require('../../services/emailAddresses');

/*
 * Emails a user at their primary address when a record is assigned to them: a record is created
 * with, or changed to, that user in one of the chosen user fields (by default every
 * "assigned_user" field). Configured from the Users module (Module Logic).
 */

const PLACEHOLDERS = ['user', 'record', 'module', 'assigned_by', 'link'];
const DEFAULT_SUBJECT = 'Assigned to you: {{module}} "{{record}}"';
const DEFAULT_BODY = 'Hi {{user}},\n\n{{assigned_by}} assigned the {{module}} record "{{record}}" to you.\n\nOpen it here: {{link}}';

// Columns that name a record, best first
const NAME_COLUMNS = ['name', 'display_name', 'full_name', 'subject', 'title', 'user_name', 'username'];
// Modules with their own pages (see the client's getRecordPath)
const SYSTEM_MODULE_PATHS = { users: '/users', teams: '/admin/teams' };

const clientUrl = () => (process.env.CLIENT_ORIGIN || 'http://localhost:3000').replace(/\/+$/, '');
const humanize = (name) => String(name).replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const recordLabel = (row) => {
    const column = NAME_COLUMNS.find((name) => row?.[name]);
    if (column) return String(row[column]);
    const person = [row?.first_name, row?.last_name].filter(Boolean).join(' ');
    return person || getPrimaryEmail(row?.email) || `#${row?.id}`;
};

const personName = (user) => (
    user.display_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || user.user_name || getPrimaryEmail(user.email)
);

// Relationship fields pointing at users: [{ value: 'accounts.assigned_user', label, field }]
const getUserFieldOptions = async () => {
    const rows = await executeQuery(`
        SELECT f.module_table_name AS tableName, f.field_name AS field, m.display_name AS moduleName
        FROM registry_module_fields f
        LEFT JOIN registry_modules m ON m.table_name = f.module_table_name
        WHERE f.field_type = 'RELATIONSHIP' AND f.related_table = 'users'
        ORDER BY m.display_name, f.field_name
    `);
    return rows.map((row) => ({
        value: `${row.tableName}.${row.field}`,
        label: `${row.moduleName || humanize(row.tableName)} › ${humanize(row.field)}`,
        field: row.field
    }));
};

const getUser = async (id) => {
    const rows = await executeQuery('SELECT * FROM users WHERE id = ?', [id]);
    return rows[0] || null;
};

// Who made the change, as shown in the message
const describeActor = async (actor) => {
    if (actor?.id) {
        const user = await getUser(actor.id);
        if (user) return personName(user);
    }
    if (actor?.email) return actor.email;
    return actor?.is_admin ? 'An administrator' : 'Someone';
};

// Replaces {{placeholder}}s; the HTML version escapes the values and links the record
const render = (template, values) => {
    const pattern = new RegExp(`\\{\\{\\s*(${PLACEHOLDERS.join('|')})\\s*\\}\\}`, 'g');
    const text = String(template).replace(pattern, (match, key) => values[key]);
    const html = escapeHtml(template)
        .replace(pattern, (match, key) => (key === 'link'
            ? `<a href="${escapeHtml(values.link)}">${escapeHtml(values.link)}</a>`
            : escapeHtml(values[key])))
        .replace(/\r?\n/g, '<br>');
    return { text, html };
};

const notifyAssignee = async (context, assigneeId, field) => {
    const { tableName, recordId, after, user: actor, config } = context;
    const logContext = { source: 'assignment_notification', tableName, recordId, field, assigneeId, assignedBy: actor?.id || actor?.email };

    const assignee = await getUser(assigneeId);
    const to = getPrimaryEmail(assignee?.email);
    if (!to) {
        await emailLogService.warning('notification', 'assignment', assignee
            ? `Not sent: user "${personName(assignee) || `#${assigneeId}`}" has no email address (${tableName} #${recordId}).`
            : `Not sent: assigned user #${assigneeId} doesn't exist (${tableName} #${recordId}).`, { details: logContext });
        return;
    }

    const [module] = await executeQuery('SELECT display_name FROM registry_modules WHERE table_name = ?', [tableName]);
    const values = {
        user: personName(assignee),
        record: recordLabel(after),
        module: module?.display_name || humanize(tableName),
        assigned_by: await describeActor(actor),
        link: `${clientUrl()}${SYSTEM_MODULE_PATHS[tableName] || `/modules/${tableName}`}/${recordId}`
    };

    const subject = render(config.subject || DEFAULT_SUBJECT, values).text;
    const { text, html } = render(config.body || DEFAULT_BODY, values);
    await outboundEmailService.sendMail({ to, subject, text, html }, config.outboundAccountId || null, { ...logContext, record: values.record });
};

// Notifies the users newly set in the configured fields of the saved record
const handleSave = async (context) => {
    const { tableName, after, before, user: actor, config } = context;
    const prefix = `${tableName}.`;
    const fields = (config.fields || []).filter((value) => value.startsWith(prefix)).map((value) => value.slice(prefix.length));

    const notified = new Set();
    for (const field of fields) {
        const assigneeId = Number(after?.[field]);
        if (!assigneeId || notified.has(assigneeId)) continue;
        if (before && !context.changed(field)) continue;
        if (!config.notifySelf && actor?.id && Number(actor.id) === assigneeId) {
            await emailLogService.info('notification', 'assignment', `Not sent: user #${assigneeId} assigned ${tableName} #${context.recordId} to themselves (self-notifications are off).`, {
                details: { source: 'assignment_notification', tableName, recordId: context.recordId, field, assigneeId }
            });
            continue;
        }

        notified.add(assigneeId);
        try {
            await notifyAssignee(context, assigneeId, field);
        } catch (err) {
            // Sending failures are already in the email log
            if (!err.emailLogged) {
                await emailLogService.error('notification', 'assignment', `Notification of user #${assigneeId} for ${tableName} #${context.recordId} failed: ${err.message}`, {
                    details: { source: 'assignment_notification', tableName, recordId: context.recordId, field, assigneeId },
                    error: err
                });
            }
        }
    }
};

module.exports = {
    key: 'assignment_notification',
    name: 'Assignment Notification',
    description: 'Emails users at their primary email address when a record is assigned to them.',
    // Records of any module can be assigned to a user
    triggers: '*',
    defaultEnabled: false,

    settings: async () => {
        const fieldOptions = await getUserFieldOptions();
        const accounts = await emailAccountService.list('outbound');
        return [
            {
                key: 'fields',
                label: 'Assignment Fields',
                type: 'multiselect',
                options: fieldOptions.map(({ value, label }) => ({ value, label })),
                default: fieldOptions.filter((option) => option.field === 'assigned_user').map((option) => option.value),
                helperText: 'User fields that assign a record. The user set in one of them is notified.'
            },
            {
                key: 'outboundAccountId',
                label: 'Send From',
                type: 'select',
                options: [
                    { value: '', label: 'Default outbound account' },
                    ...accounts.map((account) => ({ value: String(account.id), label: `${account.name}${account.isDefault ? ' (default)' : ''}` }))
                ],
                default: '',
                helperText: 'Outbound accounts are managed in Admin › Email Settings.'
            },
            {
                key: 'notifySelf',
                label: 'Notify users who assign a record to themselves',
                type: 'boolean',
                default: false
            },
            {
                key: 'subject',
                label: 'Subject',
                type: 'text',
                default: DEFAULT_SUBJECT,
                helperText: `Placeholders: ${PLACEHOLDERS.map((key) => `{{${key}}}`).join(', ')}`
            },
            {
                key: 'body',
                label: 'Message',
                type: 'textarea',
                default: DEFAULT_BODY,
                helperText: `Placeholders: ${PLACEHOLDERS.map((key) => `{{${key}}}`).join(', ')}`
            }
        ];
    },

    hooks: {
        afterCreate: handleSave,
        afterUpdate: handleSave
    }
};
