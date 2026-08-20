const { executeQuery } = require('../db');
const crypto = require('crypto');

// Ensure you have these values in your environment variables (.env)
const ALGORITHM = 'aes-256-gcm';
const ENCRYPTION_KEY = Buffer.from(process.env.ENCRYPTION_KEY || 'd6F3E0a4F1b2C3d4E5f6A7b8C9d0E1f2', 'utf-8'); 
const IV_LENGTH = 12; // Standard for GCM

const validateIdentifier = (str) => /^[a-z0-9_]+$/.test(str);

const VALID_TYPES = [
    'VARCHAR(255)', 'TEXT', 'INT', 'DECIMAL(10,2)', 'BOOLEAN', 
    'DATETIME', 'RELATIONSHIP', 'EMAIL', 'URL', 'PASSWORD'
];

class ModuleService {
    
    /**
     * Helper to encrypt a sensitive plaintext value
     */
    encrypt(text) {
        if (!text) return null;
        const iv = crypto.randomBytes(IV_LENGTH);
        const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
        
        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        
        const authTag = cipher.getAuthTag().toString('hex');
        
        return `${iv.toString('hex')}:${authTag}:${encrypted}`;
    }

    /**
     * Helper to decrypt an encrypted storage payload
     */
    decrypt(encryptedData) {
        if (!encryptedData) return null;
        try {
            const [ivHex, authTagHex, encryptedHex] = encryptedData.split(':');
            if (!ivHex || !authTagHex || !encryptedHex) return encryptedData; 

            const iv = Buffer.from(ivHex, 'hex');
            const authTag = Buffer.from(authTagHex, 'hex');
            const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
            
            decipher.setAuthTag(authTag);
            
            let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
            decrypted += decipher.final('utf8');
            return decrypted;
        } catch (err) {
            console.error('Decryption failed, returning raw string payload:', err.message);
            return encryptedData; 
        }
    }

    /**
     * Stores or updates the custom JSON layout design for a given module table
     */
    async saveModuleLayout(tableName, layoutObj) {
        if (!validateIdentifier(tableName)) {
            throw new Error('Invalid table parameter.');
        }

        const layoutJsonString = JSON.stringify(layoutObj);

        const sql = `
            INSERT INTO registry_module_layouts (module_table_name, layout_json)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE layout_json = ?
        `;

        await executeQuery(sql, [tableName, layoutJsonString, layoutJsonString]);
        return true;
    }

    /**
     * Retrieves the custom layout for a module. Returns null if none is configured.
     */
    async getModuleLayout(tableName) {
        if (!validateIdentifier(tableName)) {
            throw new Error('Invalid table parameter.');
        }

        const sql = `SELECT layout_json FROM registry_module_layouts WHERE module_table_name = ?`;
        const rows = await executeQuery(sql, [tableName]);

        if (rows.length === 0) {
            return null;
        }

        try {
            return JSON.parse(rows[0].layout_json);
        } catch (e) {
            console.error('Failed parsing layout JSON configuration from DB:', e);
            return null;
        }
    }

    /**
     * Helper to fetch password-type keys assigned to a specific module table
     */
    async getPasswordFieldsForTable(tableName) {
        const sql = `SELECT field_name FROM registry_module_fields WHERE module_table_name = ? AND field_type = 'PASSWORD'`;
        const rows = await executeQuery(sql, [tableName]);
        return rows.map(row => row.field_name.toLowerCase());
    }

    getPhysicalType(type) {
        if (type === 'RELATIONSHIP') return 'INT';
        if (['EMAIL', 'URL', 'PASSWORD'].includes(type)) return 'VARCHAR(255)';
        return type;
    }

    async createModuleSchema(displayName, tableName, fields) {
        if (!validateIdentifier(tableName)) {
            throw new Error('Invalid or unsafe module name layout.');
        }

        const columnDefinitions = ['id INT AUTO_INCREMENT PRIMARY KEY'];
        const foreignKeys = [];

        for (const field of fields) {
            const cleanedName = field.name.trim();
            if (!validateIdentifier(cleanedName)) {
                throw new Error(`Unsafe field name detected: "${cleanedName}"`);
            }
            if (!VALID_TYPES.includes(field.type)) {
                throw new Error(`Unauthorized column data type selection: "${field.type}"`);
            }

            const nullConstraint = field.isRequired ? 'NOT NULL' : 'NULL';
            const physicalType = this.getPhysicalType(field.type);

            if (field.isRelationship || field.type === 'RELATIONSHIP') {
                if (!validateIdentifier(field.relatedTable)) {
                    throw new Error(`Invalid related table destination: "${field.relatedTable}"`);
                }
                columnDefinitions.push(`\`${cleanedName}\` INT ${nullConstraint}`);
                foreignKeys.push(`CONSTRAINT \`fk_${tableName}_${cleanedName}\` FOREIGN KEY (\`${cleanedName}\`) REFERENCES \`${field.relatedTable}\`(\`id\`) ON DELETE SET NULL`);
            } else {
                columnDefinitions.push(`\`${cleanedName}\` ${physicalType} ${nullConstraint}`);
            }
        }

        columnDefinitions.push('created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP');
        const allDefinitions = [...columnDefinitions, ...foreignKeys];
        
        const createTableSql = `CREATE TABLE \`${tableName}\` (${allDefinitions.join(', ')});`;
        const registrySql = `INSERT INTO registry_modules (display_name, table_name) VALUES (?, ?)`;

        await executeQuery(createTableSql);
        await executeQuery(registrySql, [displayName.trim(), tableName]);

        for (const field of fields) {
            const showInList = field.showInList ?? field.show_in_list ?? field.in_list_view ?? true;
            const insertFieldSql = `
                INSERT INTO registry_module_fields 
                (module_table_name, field_name, field_type, related_table, is_required, is_read_only, show_in_list)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `;
            await executeQuery(insertFieldSql, [
                tableName, 
                field.name.trim(), 
                field.type,
                (field.type === 'RELATIONSHIP' || field.isRelationship) ? field.relatedTable : null,
                field.isRequired ? 1 : 0,
                field.isReadOnly ? 1 : 0,
                showInList ? 1 : 0
            ]);
        }

        return true;
    }

    async getModuleDataAndSchema(tableName, filters = []) {
        if (!validateIdentifier(tableName)) {
            throw new Error('Invalid table identifier.');
        }

        const metadataSql = `
            SELECT field_name as name, field_type as type, related_table as relatedTable, 
                   is_required as isRequired, is_read_only as isReadOnly, show_in_list as showInList
            FROM registry_module_fields
            WHERE module_table_name = ?
        `;
        const registeredFields = await executeQuery(metadataSql, [tableName]);

        const columns = registeredFields.map(field => ({
            name: field.name,
            type: field.type, 
            isRelationship: field.type === 'RELATIONSHIP',
            relatedTable: field.relatedTable,
            isRequired: field.isRequired === 1,
            isReadOnly: field.isReadOnly === 1,
            showInList: field.showInList !== undefined ? field.showInList === 1 : true
        }));

        columns.unshift({ 
            name: 'id', 
            type: 'INT', 
            isRelationship: false, 
            relatedTable: null, 
            isRequired: true, 
            isReadOnly: true,
            showInList: true 
        });

        let dataSql = `SELECT * FROM \`${tableName}\``;
        const whereClauses = [];
        const queryValues = [];
        const validColumnNames = registeredFields.map(f => f.name.toLowerCase());
        validColumnNames.push('id');

        const passwordFields = registeredFields.filter(f => f.type === 'PASSWORD').map(f => f.name.toLowerCase());

        if (Array.isArray(filters) && filters.length > 0) {
            const ALLOWED_OPERATORS = ['=', '!=', '>', '<', 'LIKE', 'IN'];

            for (const f of filters) {
                const columnClean = f.field.trim().toLowerCase();
                const opClean = f.operator.trim().toUpperCase();

                if (!validColumnNames.includes(columnClean)) continue; 
                if (!ALLOWED_OPERATORS.includes(opClean)) continue;

                let targetValue = f.value;
                if (passwordFields.includes(columnClean) && opClean === '=') {
                    targetValue = this.encrypt(targetValue);
                }

                if (opClean === 'IN') {
                    let valuesArray = Array.isArray(targetValue) ? targetValue : String(targetValue).split(',').map(v => v.trim());
                    if (valuesArray.length === 0) continue;

                    const placeholders = valuesArray.map(() => '?').join(', ');
                    whereClauses.push(`\`${columnClean}\` IN (${placeholders})`);
                    queryValues.push(...valuesArray);
                } else {
                    whereClauses.push(`\`${columnClean}\` ${opClean} ?`);
                    const processedValue = opClean === 'LIKE' ? `%${targetValue}%` : targetValue;
                    queryValues.push(processedValue);
                }
            }
        }

        if (whereClauses.length > 0) {
            dataSql += ` WHERE ${whereClauses.join(' AND ')}`;
        }
        dataSql += ` ORDER BY id DESC;`;

        const rows = await executeQuery(dataSql, queryValues);

        if (passwordFields.length > 0) {
            for (const row of rows) {
                for (const key of Object.keys(row)) {
                    if (passwordFields.includes(key.toLowerCase()) && row[key]) {
                        row[key] = this.decrypt(row[key]);
                    }
                }
            }
        }

        return { columns, rows };
    }

    async updateModuleSchema(displayName, tableName, fields) {
        if (!validateIdentifier(tableName)) {
            throw new Error('Invalid table identifier parameters.');
        }

        const physicalColumnsRows = await executeQuery(
            'SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?',
            [tableName]
        );
        const existingPhysicalColumns = physicalColumnsRows.map(row => row.COLUMN_NAME.toLowerCase());

        await executeQuery('DELETE FROM registry_module_fields WHERE module_table_name = ?', [tableName]);

        const alterQueries = [];
        const foreignKeysToCreate = [];

        for (const field of fields) {
            const cleanedName = field.name.trim();
            const lowerCleanedName = cleanedName.toLowerCase();
            const isRel = field.type === 'RELATIONSHIP' || field.isRelationship;
            
            const columnTypeString = this.getPhysicalType(field.type);
            const nullConstraint = field.isRequired ? 'NOT NULL' : 'NULL';
            const showInList = field.showInList ?? field.show_in_list ?? field.in_list_view ?? true;

            if (!validateIdentifier(cleanedName)) {
                throw new Error(`Unsafe field name detected: "${cleanedName}"`);
            }

            const insertFieldSql = `
                INSERT INTO registry_module_fields 
                (module_table_name, field_name, field_type, related_table, is_required, is_read_only, show_in_list)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `;
            await executeQuery(insertFieldSql, [
                tableName, 
                cleanedName, 
                field.type,
                isRel ? field.relatedTable : null,
                field.isRequired ? 1 : 0,
                field.isReadOnly ? 1 : 0,
                showInList ? 1 : 0
            ]);

            if (lowerCleanedName === 'id') continue;

            if (existingPhysicalColumns.includes(lowerCleanedName)) {
                alterQueries.push(`MODIFY \`${cleanedName}\` ${columnTypeString} ${nullConstraint}`);
            } else {
                alterQueries.push(`ADD \`${cleanedName}\` ${columnTypeString} ${nullConstraint}`);
                
                if (isRel && field.relatedTable) {
                    if (!validateIdentifier(field.relatedTable)) {
                        throw new Error(`Invalid related table destination: "${field.relatedTable}"`);
                    }
                    foreignKeysToCreate.push(
                        `ADD CONSTRAINT \`fk_${tableName}_${cleanedName}_${Date.now()}\` FOREIGN KEY (\`${cleanedName}\`) REFERENCES \`${field.relatedTable}\`(\`id\`) ON DELETE SET NULL`
                    );
                }
            }
        }

        if (alterQueries.length > 0) {
            const alterTableSql = `ALTER TABLE \`${tableName}\` ${alterQueries.join(', ')};`;
            await executeQuery(alterTableSql);
        }

        if (foreignKeysToCreate.length > 0) {
            const alterFkSql = `ALTER TABLE \`${tableName}\` ${foreignKeysToCreate.join(', ')};`;
            await executeQuery(alterFkSql);
        }

        await executeQuery('UPDATE registry_modules SET display_name = ? WHERE table_name = ?', [displayName.trim(), tableName]);
        return true;
    }

    async getModuleRelationships(tableName) {
        if (!validateIdentifier(tableName)) throw new Error('Invalid table parameter.');
        const sql = `SELECT DISTINCT module_table_name AS childTable FROM registry_module_fields WHERE related_table = ?`;
        const rows = await executeQuery(sql, [tableName]);
        return rows.map(row => row.childTable);
    }

    async getAllModules() {
        return await executeQuery('SELECT display_name, table_name FROM registry_modules ORDER BY display_name ASC');
    }

    async deleteModuleRecord(tableName, recordId) {
        if (!validateIdentifier(tableName)) throw new Error('Invalid table.');
        if (!Number.isInteger(Number(recordId))) throw new Error('Record ID must be an integer.');
        return await executeQuery(`DELETE FROM \`${tableName}\` WHERE id = ?;`, [recordId]);
    }

    async insertModuleRecord(tableName, recordData) {
        if (!validateIdentifier(tableName)) throw new Error('Unsafe table identifier.');
        const fields = Object.keys(recordData);
        if (fields.length === 0) throw new Error('Cannot insert an empty record.');

        for (const field of fields) {
            if (!validateIdentifier(field)) throw new Error(`Unsafe column injection: "${field}"`);
        }

        const passwordFields = await this.getPasswordFieldsForTable(tableName);
        const finalRecordData = { ...recordData };

        for (const field of fields) {
            if (passwordFields.includes(field.toLowerCase()) && finalRecordData[field]) {
                finalRecordData[field] = this.encrypt(finalRecordData[field]);
            }
        }

        const columnsString = fields.map(field => `\`${field}\``).join(', ');
        const placeholders = fields.map(() => '?').join(', ');
        const values = fields.map(field => finalRecordData[field] === '' ? null : finalRecordData[field]);

        return await executeQuery(`INSERT INTO \`${tableName}\` (${columnsString}) VALUES (${placeholders});`, values);
    }

    async updateModuleRecord(tableName, recordId, recordData) {
        if (!validateIdentifier(tableName)) throw new Error('Unsafe table identifier.');
        if (!Number.isInteger(Number(recordId))) throw new Error('Record ID must be an integer.');
        
        const fields = Object.keys(recordData);
        if (fields.length === 0) throw new Error('Cannot update with an empty record payload.');

        for (const field of fields) {
            if (!validateIdentifier(field)) throw new Error(`Unsafe column injection: "${field}"`);
        }

        const passwordFields = await this.getPasswordFieldsForTable(tableName);
        const finalRecordData = { ...recordData };

        for (const field of fields) {
            if (passwordFields.includes(field.toLowerCase()) && finalRecordData[field]) {
                finalRecordData[field] = this.encrypt(finalRecordData[field]);
            }
        }

        const setString = fields.map(field => `\`${field}\` = ?`).join(', ');
        const values = fields.map(field => finalRecordData[field] === '' ? null : finalRecordData[field]);
        values.push(recordId);

        return await executeQuery(`UPDATE \`${tableName}\` SET ${setString} WHERE id = ?;`, values);
    }
}

module.exports = new ModuleService();