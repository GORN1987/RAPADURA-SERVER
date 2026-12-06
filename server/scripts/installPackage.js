/*
 * Installs a module package from server/packages. A package installs once: it is refused when it is
 * already installed or when any of its modules already exists.
 *
 * Usage (from the server folder):
 *   node scripts/installPackage.js [name]           -> default name: standard-crm
 *   node scripts/installPackage.js [name] --adopt   -> the modules already exist (created before
 *                                                      packages): only record the package as installed
 */
require('dotenv').config({ quiet: true });

const fs = require('fs');
const path = require('path');
const { runSystemSetup } = require('../services/systemSetup');
const { installPackage, PackageError } = require('../services/packageService');

const args = process.argv.slice(2);
const adopt = args.includes('--adopt');
const name = args.find((arg) => !arg.startsWith('--')) || 'standard-crm';

const run = async () => {
    const file = path.join(__dirname, '..', 'packages', `${name}.json`);
    if (!fs.existsSync(file)) throw new PackageError(`No package file ${path.relative(process.cwd(), file)}.`);
    const pkg = JSON.parse(fs.readFileSync(file, 'utf8'));

    // Users and teams must exist before modules can link to them
    await runSystemSetup();
    const result = await installPackage(pkg, { adopt, log: (line) => console.log(line) });
    if (!result.adopted) console.log(`Package "${pkg.name}" ${pkg.version} installed.`);
};

run()
    .then(() => process.exit(0))
    .catch((err) => {
        console.error(err instanceof PackageError ? err.message : err);
        process.exit(1);
    });
