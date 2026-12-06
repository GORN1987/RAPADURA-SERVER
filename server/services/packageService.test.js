jest.mock('../db', () => ({ executeQuery: jest.fn() }));
jest.mock('./moduleService', () => ({ createModuleSchema: jest.fn(), saveModuleLayout: jest.fn(), deleteModuleSchema: jest.fn() }));
jest.mock('./relationshipService', () => ({ createRelationship: jest.fn(), deleteRelationship: jest.fn() }));
jest.mock('./valueListService', () => ({ ensureTables: jest.fn(), create: jest.fn(), remove: jest.fn() }));

const { executeQuery } = require('../db');
const moduleService = require('./moduleService');
const relationshipService = require('./relationshipService');
const { installPackage } = require('./packageService');

const pkg = {
    name: 'standard-crm',
    version: '1.0.0',
    requires: ['users'],
    valueLists: [],
    modules: [{ tableName: 'accounts', displayName: 'Accounts', icon: 'Business', fields: [], layout: { tabs: [] } }],
    relationships: [{ type: 'one_to_many', primaryTable: 'users', relatedTable: 'accounts', fieldName: 'assigned_user' }]
};

// Answers the guard queries from a fake database state
const fakeDatabase = ({ installed = false, modules = [] } = {}) => {
    executeQuery.mockImplementation(async (sql, params = []) => {
        if (sql.includes('FROM `registry_packages`')) return installed ? [{ name: pkg.name, version: '1.0.0' }] : [];
        if (sql.includes('FROM registry_modules') || sql.includes('INFORMATION_SCHEMA.TABLES')) {
            return [...modules, 'users'].includes(params[0]) ? [{ 1: 1 }] : [];
        }
        return { insertId: 1, affectedRows: 1 };
    });
};

const insertedPackageRows = () => executeQuery.mock.calls.filter(([sql]) => sql.startsWith('INSERT INTO `registry_packages`'));

describe('installPackage', () => {
    beforeEach(() => jest.clearAllMocks());

    test('installs modules, relationships and layouts and records the package', async () => {
        fakeDatabase();
        await installPackage(pkg);
        expect(moduleService.createModuleSchema).toHaveBeenCalledWith('Accounts', 'accounts', [], 'Business');
        expect(relationshipService.createRelationship).toHaveBeenCalledWith(pkg.relationships[0]);
        expect(moduleService.saveModuleLayout).toHaveBeenCalledWith('accounts', { tabs: [] });
        expect(insertedPackageRows()).toHaveLength(1);
    });

    test('refuses a package that is already installed', async () => {
        fakeDatabase({ installed: true });
        await expect(installPackage(pkg)).rejects.toThrow('cannot be installed twice');
        await expect(installPackage(pkg, { adopt: true })).rejects.toThrow('cannot be installed twice');
        expect(moduleService.createModuleSchema).not.toHaveBeenCalled();
        expect(insertedPackageRows()).toHaveLength(0);
    });

    test('refuses when a module of the package already exists', async () => {
        fakeDatabase({ modules: ['accounts'] });
        await expect(installPackage(pkg)).rejects.toThrow('these modules already exist: accounts');
        expect(moduleService.createModuleSchema).not.toHaveBeenCalled();
    });

    test('adopt only records the package when every module exists', async () => {
        fakeDatabase({ modules: ['accounts'] });
        await installPackage(pkg, { adopt: true });
        expect(moduleService.createModuleSchema).not.toHaveBeenCalled();
        expect(insertedPackageRows()).toHaveLength(1);
    });

    test('adopt is refused when modules are missing', async () => {
        fakeDatabase();
        await expect(installPackage(pkg, { adopt: true })).rejects.toThrow('do not exist: accounts');
    });

    test('a failed install removes what it created and the package record', async () => {
        fakeDatabase();
        relationshipService.createRelationship.mockRejectedValueOnce(new Error('boom'));
        await expect(installPackage(pkg)).rejects.toThrow('boom');
        expect(moduleService.deleteModuleSchema).toHaveBeenCalledWith('accounts');
        expect(executeQuery).toHaveBeenCalledWith('DELETE FROM `registry_packages` WHERE name = ?', ['standard-crm']);
    });
});
