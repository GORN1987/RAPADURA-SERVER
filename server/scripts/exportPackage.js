/*
 * Writes a module package (JSON) from the modules of the current database.
 *
 * Usage (from the server folder):
 *   node scripts/exportPackage.js                       -> packages/standard-crm.json, every non-system module
 *   node scripts/exportPackage.js <name> <version> [module ...]
 */
require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const { exportPackage } = require('../services/packageService');

const [name = 'standard-crm', version = '1.0.0', ...tableNames] = process.argv.slice(2);

exportPackage({ name, version, description: 'Standard CRM modules', tableNames })
    .then((pkg) => {
        const file = path.join(__dirname, '..', 'packages', `${name}.json`);
        fs.writeFileSync(file, `${JSON.stringify(pkg, null, 2)}\n`);
        console.log(`Exported ${pkg.modules.length} modules, ${pkg.relationships.length} relationships and ${pkg.valueLists.length} lists to ${path.relative(process.cwd(), file)}.`);
        process.exit(0);
    })
    .catch((err) => {
        console.error('Export failed:', err.message);
        process.exit(1);
    });
