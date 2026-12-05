/*
 * Creates the standard value lists and turns the pick-list fields of the standard modules
 * (e.g. accounts.industry, cases.status) into LIST fields using them. Safe to run again:
 *  - a list that already exists (same name) is kept as it is, including items an admin changed
 *  - only fields still stored as plain text are converted; values records already hold that are
 *    not in the list are added to it, so every record stays valid
 *
 * Usage (from the server folder): node scripts/createStandardLists.js
 * (also run at the end of createStandardModules.js)
 */
require('dotenv').config();

const { executeQuery } = require('../db');
const valueListService = require('../services/valueListService');

// [id, value] pairs; ids are what records store
const LISTS = {
    'Account Type': [
        ['customer', 'Customer'], ['prospect', 'Prospect'], ['partner', 'Partner'], ['reseller', 'Reseller'],
        ['integrator', 'Integrator'], ['competitor', 'Competitor'], ['investor', 'Investor'], ['analyst', 'Analyst'],
        ['press', 'Press'], ['other', 'Other']
    ],
    Industry: [
        ['agriculture', 'Agriculture'], ['apparel', 'Apparel'], ['automotive', 'Automotive'], ['banking', 'Banking'],
        ['biotechnology', 'Biotechnology'], ['chemicals', 'Chemicals'], ['construction', 'Construction'],
        ['consulting', 'Consulting'], ['education', 'Education'], ['electronics', 'Electronics'], ['energy', 'Energy'],
        ['engineering', 'Engineering'], ['entertainment', 'Entertainment'], ['environmental', 'Environmental'],
        ['finance', 'Finance'], ['food_beverage', 'Food & Beverage'], ['government', 'Government'],
        ['healthcare', 'Healthcare'], ['hospitality', 'Hospitality'], ['insurance', 'Insurance'], ['legal', 'Legal'],
        ['manufacturing', 'Manufacturing'], ['media', 'Media'], ['not_for_profit', 'Not For Profit'],
        ['real_estate', 'Real Estate'], ['retail', 'Retail'], ['technology', 'Technology'],
        ['telecommunications', 'Telecommunications'], ['transportation', 'Transportation & Logistics'],
        ['utilities', 'Utilities'], ['other', 'Other']
    ],
    'Case Status': [
        ['new', 'New'], ['assigned', 'Assigned'], ['in_progress', 'In Progress'], ['pending_input', 'Pending Input'],
        ['resolved', 'Resolved'], ['closed', 'Closed'], ['rejected', 'Rejected'], ['duplicate', 'Duplicate']
    ],
    'Case Priority': [
        ['urgent', 'Urgent'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']
    ],
    'Case Type': [
        ['question', 'Question'], ['incident', 'Incident'], ['problem', 'Problem'], ['feature_request', 'Feature Request'],
        ['billing', 'Billing'], ['administration', 'Administration'], ['other', 'Other']
    ],
    'Case Origin': [
        ['email', 'Email'], ['phone', 'Phone'], ['web', 'Web Form'], ['chat', 'Chat'], ['social_media', 'Social Media'],
        ['in_person', 'In Person'], ['other', 'Other']
    ],
    Salutation: [
        ['mr', 'Mr.'], ['ms', 'Ms.'], ['mrs', 'Mrs.'], ['miss', 'Miss'], ['dr', 'Dr.'], ['prof', 'Prof.']
    ],
    'Lead Source': [
        ['cold_call', 'Cold Call'], ['existing_customer', 'Existing Customer'], ['self_generated', 'Self Generated'],
        ['employee', 'Employee'], ['partner', 'Partner'], ['public_relations', 'Public Relations'],
        ['direct_mail', 'Direct Mail'], ['email', 'Email'], ['campaign', 'Campaign'], ['conference', 'Conference'],
        ['trade_show', 'Trade Show'], ['web_site', 'Web Site'], ['social_media', 'Social Media'],
        ['word_of_mouth', 'Word of Mouth'], ['other', 'Other']
    ],
    'Document Status': [
        ['draft', 'Draft'], ['under_review', 'Under Review'], ['pending_approval', 'Pending Approval'],
        ['approved', 'Approved'], ['active', 'Active'], ['expired', 'Expired'], ['archived', 'Archived']
    ],
    'Document Category': [
        ['marketing', 'Marketing'], ['sales', 'Sales'], ['legal', 'Legal'], ['finance', 'Finance'],
        ['human_resources', 'Human Resources'], ['technical', 'Technical'], ['product', 'Product'],
        ['knowledge_base', 'Knowledge Base'], ['other', 'Other']
    ],
    'Document Subcategory': [
        ['brochure', 'Brochure'], ['collateral', 'Marketing Collateral'], ['faq', 'FAQ'], ['guide', 'Guide'],
        ['policy', 'Policy'], ['procedure', 'Procedure'], ['proposal', 'Proposal'], ['contract', 'Contract'],
        ['invoice', 'Invoice'], ['report', 'Report'], ['template', 'Template'], ['other', 'Other']
    ],
    'Document Type': [
        ['contract', 'Contract'], ['agreement', 'Agreement'], ['nda', 'NDA'], ['proposal', 'Proposal'],
        ['quote', 'Quote'], ['invoice', 'Invoice'], ['report', 'Report'], ['presentation', 'Presentation'],
        ['specification', 'Specification'], ['manual', 'Manual'], ['policy', 'Policy'], ['other', 'Other']
    ],
    'Lead Status': [
        ['new', 'New'], ['assigned', 'Assigned'], ['in_process', 'In Process'], ['qualified', 'Qualified'],
        ['converted', 'Converted'], ['recycled', 'Recycled'], ['unqualified', 'Unqualified'], ['dead', 'Dead']
    ],
    'Sales Stage': [
        ['prospecting', 'Prospecting'], ['qualification', 'Qualification'], ['needs_analysis', 'Needs Analysis'],
        ['value_proposition', 'Value Proposition'], ['decision_makers', 'Id. Decision Makers'],
        ['perception_analysis', 'Perception Analysis'], ['proposal', 'Proposal / Price Quote'],
        ['negotiation', 'Negotiation / Review'], ['closed_won', 'Closed Won'], ['closed_lost', 'Closed Lost']
    ],
    'Opportunity Type': [
        ['new_business', 'New Business'], ['existing_business', 'Existing Business'], ['renewal', 'Renewal'],
        ['upsell', 'Upsell'], ['cross_sell', 'Cross-sell']
    ],
    'Quote Stage': [
        ['draft', 'Draft'], ['negotiation', 'Negotiation'], ['delivered', 'Delivered'], ['on_hold', 'On Hold'],
        ['confirmed', 'Confirmed'], ['closed_accepted', 'Closed Accepted'], ['closed_lost', 'Closed Lost'],
        ['closed_dead', 'Closed Dead']
    ],
    'Payment Terms': [
        ['due_on_receipt', 'Due on Receipt'], ['net_15', 'Net 15'], ['net_30', 'Net 30'], ['net_45', 'Net 45'],
        ['net_60', 'Net 60'], ['net_90', 'Net 90'], ['prepaid', 'Prepaid'], ['other', 'Other']
    ],
    'Shipping Method': [
        ['standard', 'Standard'], ['express', 'Express'], ['overnight', 'Overnight'], ['pickup', 'Customer Pickup'],
        ['freight', 'Freight'], ['digital', 'Digital Delivery'], ['other', 'Other']
    ]
};

// [module, field, list]
const LIST_FIELDS = [
    ['accounts', 'account_type', 'Account Type'],
    ['accounts', 'industry', 'Industry'],
    ['cases', 'status', 'Case Status'],
    ['cases', 'priority', 'Case Priority'],
    ['cases', 'case_type', 'Case Type'],
    ['cases', 'origin', 'Case Origin'],
    ['contacts', 'salutation', 'Salutation'],
    ['contacts', 'lead_source', 'Lead Source'],
    ['documents', 'status', 'Document Status'],
    ['documents', 'category', 'Document Category'],
    ['documents', 'subcategory', 'Document Subcategory'],
    ['documents', 'document_type', 'Document Type'],
    ['leads', 'salutation', 'Salutation'],
    ['leads', 'status', 'Lead Status'],
    ['leads', 'lead_source', 'Lead Source'],
    ['leads', 'industry', 'Industry'],
    ['opportunities', 'sales_stage', 'Sales Stage'],
    ['opportunities', 'opportunity_type', 'Opportunity Type'],
    ['opportunities', 'lead_source', 'Lead Source'],
    ['quotes', 'stage', 'Quote Stage'],
    ['quotes', 'payment_terms', 'Payment Terms'],
    ['quotes', 'shipping_method', 'Shipping Method']
];

const ensureList = async (name) => {
    const existing = await executeQuery('SELECT id FROM value_lists WHERE name = ?', [name]);
    if (existing.length) return existing[0].id;
    const id = await valueListService.create({ name, items: LISTS[name].map(([key, label]) => ({ key, label })) });
    console.log(`Created list "${name}".`);
    return id;
};

// Stored values matching an item's id or value (any case) are rewritten to the id; the rest are added as items
const adoptExistingValues = async (tableName, fieldName, listId) => {
    const list = await valueListService.get(listId);
    const items = [...list.items];
    const values = await executeQuery(
        `SELECT DISTINCT \`${fieldName}\` AS value FROM \`${tableName}\` WHERE \`${fieldName}\` IS NOT NULL AND \`${fieldName}\` <> ''`
    );
    let added = false;
    for (const { value } of values) {
        const lower = String(value).toLowerCase();
        const match = items.find((item) => item.key.toLowerCase() === lower || item.label.toLowerCase() === lower);
        if (match) {
            if (match.key !== value) {
                await executeQuery(`UPDATE \`${tableName}\` SET \`${fieldName}\` = ? WHERE \`${fieldName}\` = ?`, [match.key, value]);
            }
        } else {
            items.push({ key: String(value).slice(0, 100), label: String(value) });
            added = true;
        }
    }
    if (added) {
        await valueListService.update(listId, { name: list.name, description: list.description, items });
        console.log(`Added the values already used by ${tableName}.${fieldName} to "${list.name}".`);
    }
};

const createStandardLists = async () => {
    await valueListService.ensureTables();

    for (const [tableName, fieldName, listName] of LIST_FIELDS) {
        const fields = await executeQuery(
            'SELECT field_type FROM registry_module_fields WHERE module_table_name = ? AND field_name = ?',
            [tableName, fieldName]
        );
        if (!fields.length || fields[0].field_type !== 'VARCHAR(255)') continue;

        const listId = await ensureList(listName);
        await adoptExistingValues(tableName, fieldName, listId);
        // LIST values live in a VARCHAR(255) column too, so only the registry changes
        await executeQuery(
            `UPDATE registry_module_fields SET field_type = 'LIST', list_id = ? WHERE module_table_name = ? AND field_name = ?`,
            [listId, tableName, fieldName]
        );
        console.log(`Converted ${tableName}.${fieldName} to a List field ("${listName}").`);
    }
};

module.exports = { createStandardLists };

if (require.main === module) {
    createStandardLists()
        .then(() => process.exit(0))
        .catch((err) => {
            console.error('Creating standard lists failed:', err);
            process.exit(1);
        });
}
