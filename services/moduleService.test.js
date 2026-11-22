// Mock the db module BEFORE importing the service
jest.mock('../db', () => ({
    executeQuery: jest.fn()
}));

const { executeQuery } = require('../db');
const moduleService = require('../services/moduleService');

describe('ModuleService Unit Tests', () => {
    
    beforeEach(() => {
        jest.clearAllMocks();
    });

    // -------------------------------------------------------------
    // ENCRYPTION / DECRYPTION TESTS
    // -------------------------------------------------------------
    describe('Encryption & Decryption', () => {
        test('should correctly encrypt and decrypt a string', () => {
            const rawText = 'superSecretPassword123!';
            const encrypted = moduleService.encrypt(rawText);

            expect(encrypted).not.toEqual(rawText);
            expect(encrypted).toContain(':'); // Format: iv:authTag:encryptedHex

            const decrypted = moduleService.decrypt(encrypted);
            expect(decrypted).toBe(rawText);
        });

        test('should return null for empty text inputs', () => {
            expect(moduleService.encrypt(null)).toBeNull();
            expect(moduleService.decrypt(null)).toBeNull();
        });

        test('should fallback to raw input string if decryption payload format is invalid', () => {
            const malformedEncryptedText = 'not-a-valid-encrypted-string';
            const result = moduleService.decrypt(malformedEncryptedText);
            expect(result).toBe(malformedEncryptedText);
        });
    });

    // -------------------------------------------------------------
    // LAYOUT DESIGN TESTS
    // -------------------------------------------------------------
    describe('saveModuleLayout & getModuleLayout', () => {
        test('should sanitize table name and execute INSERT ON DUPLICATE KEY UPDATE', async () => {
            executeQuery.mockResolvedValue({ affectedRows: 1 });

            const tableName = 'users_list';
            const layoutObj = { tabs: [{ id: 1, title: 'Main' }] };

            const result = await moduleService.saveModuleLayout(tableName, layoutObj);

            expect(result).toBe(true);
            expect(executeQuery).toHaveBeenCalledWith(
                expect.stringContaining('INSERT INTO registry_module_layouts'),
                [tableName, JSON.stringify(layoutObj), JSON.stringify(layoutObj)]
            );
        });

        test('should throw an error for unsafe table names in saveModuleLayout', async () => {
            await expect(
                moduleService.saveModuleLayout('users; DROP TABLE users--', {})
            ).rejects.toThrow('Invalid table parameter.');
        });

        test('should retrieve and parse layout JSON object from DB', async () => {
            const mockLayout = { tabs: [{ id: 'general' }] };
            executeQuery.mockResolvedValue([{ layout_json: JSON.stringify(mockLayout) }]);

            const layout = await moduleService.getModuleLayout('contacts');

            expect(layout).toEqual(mockLayout);
            expect(executeQuery).toHaveBeenCalledWith(
                expect.stringContaining('SELECT layout_json FROM registry_module_layouts'),
                ['contacts']
            );
        });

        test('should return null if no layout is found in DB', async () => {
            executeQuery.mockResolvedValue([]);

            const layout = await moduleService.getModuleLayout('contacts');
            expect(layout).toBeNull();
        });
    });

    // -------------------------------------------------------------
    // SCHEMA CREATION TESTS
    // -------------------------------------------------------------
    describe('createModuleSchema', () => {
        test('should build and execute valid dynamic CREATE TABLE and metadata queries', async () => {
            executeQuery.mockResolvedValue({ affectedRows: 1 });

            const fields = [
                { name: 'full_name', type: 'VARCHAR(255)', isRequired: true, showInList: true },
                { name: 'user_email', type: 'EMAIL', isRequired: false, showInList: false }
            ];

            const result = await moduleService.createModuleSchema('User Profiles', 'user_profiles', fields);

            expect(result).toBe(true);
            
            // Fixed expectation: 'id' in 'columnDefinitions' is created without backticks
            expect(executeQuery).toHaveBeenNthCalledWith(
                1,
                expect.stringContaining('CREATE TABLE `user_profiles` (id INT AUTO_INCREMENT PRIMARY KEY, `full_name` VARCHAR(255) NOT NULL, `user_email` VARCHAR(255) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);')
            );

            // Checks module register call
            expect(executeQuery).toHaveBeenNthCalledWith(
                2,
                expect.stringContaining('INSERT INTO registry_modules'),
                ['User Profiles', 'user_profiles']
            );
        });

        test('should reject creation if field name violates SQL identifier safety checks', async () => {
            const invalidFields = [{ name: 'first_name;--', type: 'TEXT' }];

            await expect(
                moduleService.createModuleSchema('Bad Table', 'bad_table', invalidFields)
            ).rejects.toThrow('Unsafe field name detected');
        });
    });

    // -------------------------------------------------------------
    // DATA FETCHING & DECRYPTION TESTS
    // -------------------------------------------------------------
    describe('getModuleDataAndSchema', () => {
        test('should fetch schema and never return password field values', async () => {
            // Mock Schema Metadata response
            executeQuery.mockResolvedValueOnce([
                { name: 'username', type: 'VARCHAR(255)', relatedTable: null, isRequired: 1, isReadOnly: 0, showInList: 1 },
                { name: 'access_key', type: 'PASSWORD', relatedTable: null, isRequired: 0, isReadOnly: 0, showInList: 0 }
            ]);

            // Encrypt secret for row data mock
            const secretVal = 'mySuperSecretKey123';
            const encryptedSecret = moduleService.encrypt(secretVal);

            // Mock Records Query response
            executeQuery.mockResolvedValueOnce([
                { id: 1, username: 'john_doe', access_key: encryptedSecret }
            ]);

            const response = await moduleService.getModuleDataAndSchema('api_keys');

            expect(response.columns.length).toBe(3); // id + username + access_key
            expect(response.rows[0].access_key).toBeNull(); // Write-only: neither plaintext nor ciphertext
            expect(response.rows[0].username).toBe('john_doe');
        });
    });

    // -------------------------------------------------------------
    // RECORD INSERTION TESTS
    // -------------------------------------------------------------
    describe('insertModuleRecord', () => {
        test('should encrypt PASSWORD fields before inserting data', async () => {
            // Mock password field search
            executeQuery.mockResolvedValueOnce([{ field_name: 'user_password' }]);
            // Mock INSERT execution
            executeQuery.mockResolvedValueOnce({ insertId: 10 });

            const inputData = { username: 'alex', user_password: 'plainTextPassword99' };
            await moduleService.insertModuleRecord('accounts', inputData);

            const secondCallArgs = executeQuery.mock.calls[1][1];
            expect(secondCallArgs[0]).toBe('alex');
            expect(secondCallArgs[1]).not.toBe('plainTextPassword99'); // Must be encrypted
            expect(secondCallArgs[1]).toContain(':'); // Cipher structure check
        });

        test('should reject insertion if row payload contains unsafe column names', async () => {
            const maliciousData = { 'id; DROP TABLE accounts;--': 'value' };

            await expect(
                moduleService.insertModuleRecord('accounts', maliciousData)
            ).rejects.toThrow('Unsafe column injection');
        });
    });
});