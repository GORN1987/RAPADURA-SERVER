/*
 * Deletes every non-system module (system modules such as users and teams are kept),
 * removing their relationships first through the regular relationship logic.
 *
 * Usage (from the server folder): node scripts/deleteCustomModules.js
 */
require('dotenv').config();

const { executeQuery } = require('../db');
const moduleService = require('../services/moduleService');
const relationshipService = require('../services/relationshipService');

const run = async () => {
    await relationshipService.syncFieldRelationships();

    const modules = await executeQuery('SELECT table_name FROM registry_modules WHERE is_system = 0');
    const tables = modules.map((row) => row.table_name);
    if (!tables.length) {
        console.log('No custom modules to delete.');
        return;
    }

    const relationships = await executeQuery(
        'SELECT id FROM registry_relationships WHERE is_system = 0 AND (primary_table IN (?) OR related_table IN (?))',
        [tables, tables]
    );
    for (const { id } of relationships) {
        await relationshipService.deleteRelationship(id);
    }

    for (const table of tables) {
        await moduleService.deleteModuleSchema(table);
        console.log(`Deleted module "${table}".`);
    }
};

run()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error('Deleting custom modules failed:', err);
        process.exit(1);
    });
