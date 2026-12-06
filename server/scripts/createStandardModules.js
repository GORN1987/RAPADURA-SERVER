/*
 * Creates the standard CRM modules (Accounts, Contacts, Cases, Documents, Leads, Opportunities,
 * Quotes) with their standard fields, relationships and record layouts, using the same services as
 * the Module Builder and Relationship Manager. Safe to run again: existing modules / relationships /
 * layouts are kept, so running it on an installation that has the older modules only adds the new ones.
 *
 *  - Accounts 1 ── * Cases            (cases.account)
 *  - Accounts 1 ── * Contacts         (contacts.main_account: the contact's main account)
 *  - Accounts * ── * Contacts         (every account the contact is related to)
 *  - Cases    * ── * Contacts
 *  - Accounts 1 ── * Accounts         (accounts.parent_account)
 *  - Contacts 1 ── * Contacts         (contacts.reports_to)
 *  - Documents * ── * Accounts / Contacts / Cases
 *  - Accounts 1 ── * Opportunities    (opportunities.account)
 *  - Opportunities * ── * Contacts
 *  - Opportunities 1 ── * Quotes      (quotes.opportunity)
 *  - Accounts 1 ── * Quotes / Contacts 1 ── * Quotes (quotes.billing_account / billing_contact)
 *  - Accounts / Contacts / Opportunities 1 ── * Leads (leads.converted_*: what the lead became)
 *  - Documents * ── * Opportunities / Quotes
 *  - Users    1 ── * Accounts / Contacts / Cases / Documents / Leads / Opportunities / Quotes (assigned_user)
 *
 * Usage (from the server folder): node scripts/createStandardModules.js
 */
require('dotenv').config();

const { executeQuery } = require('../db');
const moduleService = require('../services/moduleService');
const relationshipService = require('../services/relationshipService');
const { createStandardLists } = require('./createStandardLists');
const { STANDARD_LAYOUTS } = require('../services/standardLayouts');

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
        ]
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
        ]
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
        ]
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
        ]
    },
    {
        tableName: 'leads',
        displayName: 'Leads',
        icon: 'Campaign',
        fields: [
            text('salutation', hidden),
            text('first_name'),
            text('last_name', { isRequired: true }),
            text('title'),
            text('department', hidden),
            text('account_name'),
            text('status'),
            text('lead_source'),
            text('industry', hidden),
            email('email'),
            text('phone_work'),
            text('phone_mobile', hidden),
            url('website', hidden),
            decimal('annual_revenue', hidden),
            int('employees', hidden),
            ...addressFields('primary'),
            bool('do_not_call', hidden),
            bool('email_opt_out', hidden),
            longText('status_description', hidden),
            longText('description', hidden),
            datetime('converted_at', hidden)
        ]
    },
    {
        tableName: 'opportunities',
        displayName: 'Opportunities',
        icon: 'TrendingUp',
        fields: [
            text('name', { isRequired: true }),
            decimal('amount'),
            datetime('expected_close_date'),
            text('sales_stage'),
            int('probability', hidden),
            text('opportunity_type', hidden),
            text('lead_source', hidden),
            text('next_step', hidden),
            text('loss_reason', hidden),
            datetime('closed_at', hidden),
            longText('description', hidden)
        ]
    },
    {
        tableName: 'quotes',
        displayName: 'Quotes',
        icon: 'RequestQuote',
        fields: [
            text('name', { isRequired: true }),
            text('quote_number'),
            text('stage'),
            datetime('valid_until'),
            text('payment_terms', hidden),
            text('shipping_method', hidden),
            decimal('subtotal', hidden),
            decimal('discount', hidden),
            decimal('tax', hidden),
            decimal('shipping', hidden),
            decimal('total'),
            ...addressFields('billing').map((field) => ({ ...field, showInList: false })),
            ...addressFields('shipping').map((field) => ({ ...field, showInList: false })),
            longText('terms_conditions', hidden),
            longText('description', hidden)
        ]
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
    { primaryTable: 'users', relatedTable: 'documents', fieldName: 'assigned_user' },
    { primaryTable: 'users', relatedTable: 'leads', fieldName: 'assigned_user' },
    { primaryTable: 'accounts', relatedTable: 'leads', fieldName: 'converted_account' },
    { primaryTable: 'contacts', relatedTable: 'leads', fieldName: 'converted_contact' },
    { primaryTable: 'opportunities', relatedTable: 'leads', fieldName: 'converted_opportunity' },
    { primaryTable: 'accounts', relatedTable: 'opportunities', fieldName: 'account' },
    { primaryTable: 'users', relatedTable: 'opportunities', fieldName: 'assigned_user' },
    { primaryTable: 'opportunities', relatedTable: 'quotes', fieldName: 'opportunity' },
    { primaryTable: 'accounts', relatedTable: 'quotes', fieldName: 'billing_account' },
    { primaryTable: 'contacts', relatedTable: 'quotes', fieldName: 'billing_contact' },
    { primaryTable: 'users', relatedTable: 'quotes', fieldName: 'assigned_user' }
];

const MANY_TO_MANY = [
    { primaryTable: 'accounts', relatedTable: 'contacts' },
    { primaryTable: 'cases', relatedTable: 'contacts' },
    { primaryTable: 'documents', relatedTable: 'accounts' },
    { primaryTable: 'documents', relatedTable: 'contacts' },
    { primaryTable: 'documents', relatedTable: 'cases' },
    { primaryTable: 'opportunities', relatedTable: 'contacts' },
    { primaryTable: 'documents', relatedTable: 'opportunities' },
    { primaryTable: 'documents', relatedTable: 'quotes' }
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

    for (const { tableName } of MODULES) {
        if (await moduleService.getModuleLayout(tableName)) continue;
        await moduleService.saveModuleLayout(tableName, STANDARD_LAYOUTS[tableName]);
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
