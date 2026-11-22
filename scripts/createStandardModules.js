/*
 * Creates the standard CRM modules (Accounts, Contacts, Cases, Documents) with their standard
 * fields, relationships and record layouts, using the same services as the Module Builder and
 * Relationship Manager. Safe to run again: existing modules / relationships / layouts are kept.
 *
 *  - Accounts 1 ── * Cases            (cases.account)
 *  - Accounts 1 ── * Contacts         (contacts.main_account: the contact's main account)
 *  - Accounts * ── * Contacts         (every account the contact is related to)
 *  - Cases    * ── * Contacts
 *  - Accounts 1 ── * Accounts         (accounts.parent_account)
 *  - Contacts 1 ── * Contacts         (contacts.reports_to)
 *  - Documents * ── * Accounts / Contacts / Cases
 *  - Users    1 ── * Accounts / Contacts / Cases / Documents (assigned_user)
 *
 * Usage (from the server folder): node scripts/createStandardModules.js
 */
require('dotenv').config();

const { executeQuery } = require('../db');
const moduleService = require('../services/moduleService');
const relationshipService = require('../services/relationshipService');
const { createStandardLists } = require('./createStandardLists');

const text = (name, extra = {}) => ({ name, type: 'VARCHAR(255)', ...extra });
const typed = (type) => (name, extra = {}) => ({ name, type, ...extra });
const longText = typed('TEXT');
const email = typed('EMAIL');
const url = typed('URL');
const int = typed('INT');
const decimal = typed('DECIMAL(10,2)');
const bool = typed('BOOLEAN');
const datetime = typed('DATETIME');
const file = typed('FILE');

const hidden = { showInList: false };

const addressFields = (prefix) => [
    text(`${prefix}_street`, hidden),
    text(`${prefix}_city`),
    text(`${prefix}_state`, hidden),
    text(`${prefix}_postal_code`, hidden),
    text(`${prefix}_country`)
];
const addressFieldNames = (prefix) => addressFields(prefix).map((field) => field.name);

const MODULES = [
    {
        tableName: 'accounts',
        displayName: 'Accounts',
        icon: 'Business',
        fields: [
            text('name', { isRequired: true }),
            text('account_type'),
            text('industry'),
            decimal('annual_revenue', hidden),
            int('employees', hidden),
            url('website'),
            email('email'),
            text('phone_office'),
            text('phone_alternate', hidden),
            text('phone_fax', hidden),
            ...addressFields('billing'),
            ...addressFields('shipping').map((field) => ({ ...field, showInList: false })),
            longText('description', hidden)
        ],
        layout: {
            tabs: [
                {
                    title: 'Overview',
                    columns: [
                        { width: '50%', fields: ['name', 'account_type', 'industry', 'parent_account', 'assigned_user'] },
                        { width: '50%', fields: ['website', 'email', 'phone_office', 'phone_alternate', 'phone_fax'] }
                    ]
                },
                {
                    title: 'Addresses',
                    columns: [
                        { width: '50%', fields: addressFieldNames('billing') },
                        { width: '50%', fields: addressFieldNames('shipping') }
                    ]
                },
                {
                    title: 'More Information',
                    columns: [
                        { width: '50%', fields: ['annual_revenue', 'employees'] },
                        { width: '50%', fields: ['description'] }
                    ]
                }
            ],
            listViewColumns: ['name', 'account_type', 'industry', 'billing_city', 'billing_country', 'phone_office']
        }
    },
    {
        tableName: 'contacts',
        displayName: 'Contacts',
        icon: 'Contacts',
        fields: [
            text('first_name'),
            text('last_name', { isRequired: true }),
            text('salutation', hidden),
            text('title'),
            text('department', hidden),
            email('email'),
            text('phone_work'),
            text('phone_mobile'),
            datetime('birthdate', hidden),
            text('lead_source', hidden),
            ...addressFields('mailing'),
            bool('do_not_call', hidden),
            bool('email_opt_out', hidden),
            longText('description', hidden)
        ],
        layout: {
            tabs: [
                {
                    title: 'Overview',
                    columns: [
                        { width: '50%', fields: ['salutation', 'first_name', 'last_name', 'title', 'department', 'main_account'] },
                        { width: '50%', fields: ['email', 'phone_work', 'phone_mobile', 'reports_to', 'assigned_user'] }
                    ]
                },
                {
                    title: 'Address',
                    columns: [{ width: '50%', fields: addressFieldNames('mailing') }]
                },
                {
                    title: 'More Information',
                    columns: [
                        { width: '50%', fields: ['birthdate', 'lead_source', 'do_not_call', 'email_opt_out'] },
                        { width: '50%', fields: ['description'] }
                    ]
                }
            ],
            listViewColumns: ['first_name', 'last_name', 'title', 'main_account', 'email', 'phone_work']
        }
    },
    {
        tableName: 'cases',
        displayName: 'Cases',
        icon: 'SupportAgent',
        fields: [
            text('subject', { isRequired: true }),
            text('status'),
            text('priority'),
            text('case_type'),
            text('origin', hidden),
            longText('description', hidden),
            longText('resolution', hidden),
            datetime('closed_at', hidden)
        ],
        layout: {
            tabs: [
                {
                    title: 'Overview',
                    columns: [
                        { width: '50%', fields: ['subject', 'account', 'case_type', 'origin'] },
                        { width: '50%', fields: ['status', 'priority', 'assigned_user', 'closed_at'] }
                    ]
                },
                {
                    title: 'Details',
                    columns: [
                        { width: '50%', fields: ['description'] },
                        { width: '50%', fields: ['resolution'] }
                    ]
                }
            ],
            listViewColumns: ['subject', 'account', 'status', 'priority', 'case_type']
        }
    },
    {
        tableName: 'documents',
        displayName: 'Documents',
        icon: 'Description',
        fields: [
            text('name', { isRequired: true }),
            file('file', { isRequired: true }),
            text('status'),
            text('category'),
            text('subcategory', hidden),
            text('document_type', hidden),
            text('revision', hidden),
            datetime('publish_date', hidden),
            datetime('expiration_date', hidden),
            longText('description', hidden)
        ],
        layout: {
            tabs: [
                {
                    title: 'Overview',
                    columns: [
                        { width: '50%', fields: ['name', 'file', 'status', 'revision', 'assigned_user'] },
                        { width: '50%', fields: ['category', 'subcategory', 'document_type', 'publish_date', 'expiration_date'] }
                    ]
                },
                {
                    title: 'Details',
                    columns: [{ width: '100%', fields: ['description'] }]
                }
            ],
            listViewColumns: ['name', 'file', 'status', 'category', 'publish_date']
        }
    }
];

// Link fields are created through the Relationship Manager logic so they also show subpanels
const LINK_FIELDS = [
    { primaryTable: 'accounts', relatedTable: 'accounts', fieldName: 'parent_account' },
    { primaryTable: 'users', relatedTable: 'accounts', fieldName: 'assigned_user' },
    { primaryTable: 'accounts', relatedTable: 'contacts', fieldName: 'main_account' },
    { primaryTable: 'contacts', relatedTable: 'contacts', fieldName: 'reports_to' },
    { primaryTable: 'users', relatedTable: 'contacts', fieldName: 'assigned_user' },
    { primaryTable: 'accounts', relatedTable: 'cases', fieldName: 'account' },
    { primaryTable: 'users', relatedTable: 'cases', fieldName: 'assigned_user' },
    { primaryTable: 'users', relatedTable: 'documents', fieldName: 'assigned_user' }
];

const MANY_TO_MANY = [
    { primaryTable: 'accounts', relatedTable: 'contacts' },
    { primaryTable: 'cases', relatedTable: 'contacts' },
    { primaryTable: 'documents', relatedTable: 'accounts' },
    { primaryTable: 'documents', relatedTable: 'contacts' },
    { primaryTable: 'documents', relatedTable: 'cases' }
];

const moduleExists = async (tableName) =>
    (await executeQuery('SELECT 1 FROM registry_modules WHERE table_name = ?', [tableName])).length > 0;

const run = async () => {
    for (const { tableName, displayName, icon, fields } of MODULES) {
        if (await moduleExists(tableName)) {
            await executeQuery('UPDATE registry_modules SET icon = ? WHERE table_name = ? AND icon IS NULL', [icon, tableName]);
            console.log(`Module "${tableName}" already exists, skipped.`);
            continue;
        }
        await moduleService.createModuleSchema(displayName, tableName, fields, icon);
        console.log(`Created module "${tableName}".`);
    }

    for (const link of LINK_FIELDS) {
        const existing = await executeQuery(
            'SELECT 1 FROM registry_relationships WHERE related_table = ? AND fk_field = ?',
            [link.relatedTable, link.fieldName]
        );
        if (existing.length) continue;
        await relationshipService.createRelationship({ type: 'one_to_many', ...link });
        console.log(`Created link field ${link.relatedTable}.${link.fieldName} -> ${link.primaryTable}.`);
    }

    for (const pair of MANY_TO_MANY) {
        const existing = await executeQuery(
            `SELECT 1 FROM registry_relationships WHERE rel_type = 'many_to_many'
             AND ((primary_table = ? AND related_table = ?) OR (primary_table = ? AND related_table = ?))`,
            [pair.primaryTable, pair.relatedTable, pair.relatedTable, pair.primaryTable]
        );
        if (existing.length) continue;
        await relationshipService.createRelationship({ type: 'many_to_many', ...pair });
        console.log(`Created many-to-many ${pair.primaryTable} <-> ${pair.relatedTable}.`);
    }

    for (const { tableName, layout } of MODULES) {
        if (await moduleService.getModuleLayout(tableName)) continue;
        await moduleService.saveModuleLayout(tableName, layout);
        console.log(`Saved layout for "${tableName}".`);
    }

    // Pick-list fields (status, industry, …) become List fields with their standard values
    await createStandardLists();
};

run()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error('Creating standard modules failed:', err);
        process.exit(1);
    });
