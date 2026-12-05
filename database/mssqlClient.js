const sql = require('mssql');
const { translate, buildMerge, describeType, bracket } = require('./mssqlTranslator');

/*
 * SQL Server / Azure SQL client with the same executeQuery contract as the MySQL one:
 *  - SELECT resolves to the rows
 *  - anything else resolves to { insertId, affectedRows }
 *
 * Environment: DB_HOST, DB_PORT (1433), DB_USER, DB_PASSWORD, DB_NAME, DB_ENCRYPT (true),
 * DB_TRUST_SERVER_CERTIFICATE (false; true for a local container with a self-signed certificate).
 *
 * Azure SQL serverless databases (the free offer) pause when idle: the first connection after a pause
 * is refused while the database resumes, so connecting is retried for up to ~2 minutes.
 */

// Database unavailable / resuming / throttled: the request never ran, so it is safe to retry
const TRANSIENT_ERRORS = new Set([4060, 40197, 40501, 40613, 49918, 49919, 49920, 10928, 10929]);
const CONNECT_ATTEMPTS = 12;
const CONNECT_RETRY_MS = 10000;
const MULTIPLE_CASCADE_PATHS = 1785;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const errorNumber = (err) => err?.number ?? err?.originalError?.info?.number;

// SQL Server often reports the cause first and a generic error last ("Could not create constraint")
const errorNumbers = (err) => [errorNumber(err), ...(err?.precedingErrors || []).map(errorNumber)].filter(Boolean);

const isConnectionError = (err) => ['ESOCKET', 'ECONNCLOSED', 'ENOTOPEN', 'ETIMEOUT', 'ECONNRESET'].includes(err?.code);

const config = () => ({
    server: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 1433,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    options: {
        encrypt: process.env.DB_ENCRYPT !== 'false',
        trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true'
    },
    pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    connectionTimeout: 30000,
    requestTimeout: 120000
});

let poolPromise = null;

const connect = async () => {
    let lastError;
    for (let attempt = 1; attempt <= CONNECT_ATTEMPTS; attempt += 1) {
        const pool = new sql.ConnectionPool(config());
        pool.on('error', (err) => console.error('SQL Server pool error:', err));
        try {
            await pool.connect();
            return pool;
        } catch (err) {
            lastError = err;
            const retry = TRANSIENT_ERRORS.has(errorNumber(err)) || isConnectionError(err) || err?.code === 'ELOGIN';
            if (!retry || attempt === CONNECT_ATTEMPTS) break;
            console.warn(`SQL Server not reachable yet (${err.message}); retrying in ${CONNECT_RETRY_MS / 1000}s...`);
            await sleep(CONNECT_RETRY_MS);
        }
    }
    throw lastError;
};

const getPool = () => {
    if (!poolPromise) {
        poolPromise = connect().catch((err) => {
            poolPromise = null;
            throw err;
        });
    }
    return poolPromise;
};

const resetPool = async () => {
    const pending = poolPromise;
    poolPromise = null;
    if (pending) {
        try {
            (await pending).close();
        } catch (e) {
            // already broken
        }
    }
};

const typeFor = (value) => {
    if (value === null || value === undefined) return [sql.NVarChar(1), null];
    if (typeof value === 'string') return [value.length > 4000 ? sql.NVarChar(sql.MAX) : sql.NVarChar(4000), value];
    if (typeof value === 'number') {
        if (Number.isInteger(value)) return [Math.abs(value) <= 2147483647 ? sql.Int : sql.BigInt, value];
        return [sql.Float, value];
    }
    if (typeof value === 'bigint') return [sql.BigInt, value.toString()];
    if (typeof value === 'boolean') return [sql.Int, value ? 1 : 0];
    if (value instanceof Date) return [sql.DateTime2(3), value];
    if (Buffer.isBuffer(value)) return [sql.VarBinary(sql.MAX), value];
    const json = JSON.stringify(value);
    return [json.length > 4000 ? sql.NVarChar(sql.MAX) : sql.NVarChar(4000), json];
};

/*
 * Runs T-SQL. With inputs it goes through sp_executesql; without, as a plain batch (needed for
 * statements that must start a batch, like CREATE TRIGGER).
 */
const run = async (text, inputs = []) => {
    for (let attempt = 1; ; attempt += 1) {
        try {
            const pool = await getPool();
            const request = pool.request();
            for (const { name, value } of inputs) {
                const [type, converted] = typeFor(value);
                request.input(name, type, converted);
            }
            return inputs.length ? await request.query(text) : await request.batch(text);
        } catch (err) {
            const transient = TRANSIENT_ERRORS.has(errorNumber(err)) || ['ECONNCLOSED', 'ENOTOPEN'].includes(err?.code);
            if (!transient || attempt >= 3) throw err;
            await resetPool();
            await sleep(2000 * attempt);
        }
    }
};

// --- Schema lookups -------------------------------------------------------------------------------

const uniqueKeysCache = new Map();

// Unique keys (primary key included, identity-only keys excluded) of a table: [[col, ...], ...]
const getUniqueKeys = async (table) => {
    const cacheKey = table.toLowerCase();
    if (uniqueKeysCache.has(cacheKey)) return uniqueKeysCache.get(cacheKey);

    const result = await run(
        `SELECT i.index_id AS indexId, c.name AS col, c.is_identity AS isIdentity
         FROM sys.indexes i
         JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
         JOIN sys.columns c ON c.object_id = i.object_id AND c.column_id = ic.column_id
         WHERE i.object_id = OBJECT_ID(@table) AND i.is_unique = 1 AND ic.is_included_column = 0
         ORDER BY i.index_id, ic.key_ordinal`,
        [{ name: 'table', value: table }]
    );
    const byIndex = new Map();
    for (const row of result.recordset) {
        if (!byIndex.has(row.indexId)) byIndex.set(row.indexId, []);
        byIndex.get(row.indexId).push(row);
    }
    const keys = [...byIndex.values()]
        .filter((cols) => !cols.some((col) => col.isIdentity))
        .map((cols) => cols.map((col) => col.col));
    uniqueKeysCache.set(cacheKey, keys);
    return keys;
};

const tableExists = async (table) => {
    const result = await run('SELECT OBJECT_ID(@table, N\'U\') AS id', [{ name: 'table', value: table }]);
    return result.recordset[0].id !== null;
};

const getColumn = async (table, column) => {
    const result = await run(
        `SELECT DATA_TYPE AS type, CHARACTER_MAXIMUM_LENGTH AS size, NUMERIC_PRECISION AS precision,
                NUMERIC_SCALE AS scale, IS_NULLABLE AS nullable
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = SCHEMA_NAME() AND TABLE_NAME = @table AND COLUMN_NAME = @column`,
        [{ name: 'table', value: table }, { name: 'column', value: column }]
    );
    return result.recordset[0] || null;
};

const getPrimaryKey = async (table) => {
    const result = await run(
        `SELECT c.name AS col FROM sys.indexes i
         JOIN sys.index_columns ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
         JOIN sys.columns c ON c.object_id = i.object_id AND c.column_id = ic.column_id
         WHERE i.object_id = OBJECT_ID(@table) AND i.is_primary_key = 1 ORDER BY ic.key_ordinal`,
        [{ name: 'table', value: table }]
    );
    return result.recordset.map((row) => row.col);
};

// Whether the stored column already has the type / nullability of a mapped definition
const sameColumn = (current, definition) => {
    const target = describeType(definition);
    if (current.type.toLowerCase() !== target.type) return false;
    if ((current.nullable === 'YES') !== target.nullable) return false;
    if (['nvarchar', 'nchar', 'varchar', 'char', 'varbinary'].includes(target.type) && target.size !== null) {
        return Number(current.size) === target.size;
    }
    if (['decimal', 'numeric'].includes(target.type) && target.size !== null) {
        return Number(current.precision) === target.size && Number(current.scale) === (target.scale ?? 0);
    }
    return true;
};

// Drops what SQL Server won't drop or alter a column with: defaults, foreign keys, indexes
const dropColumnDependencies = (table, column, { keepIndexes = false } = {}) => run(
    `DECLARE @sql NVARCHAR(MAX) = N'';
     SELECT @sql += N'ALTER TABLE ' + QUOTENAME(@table) + N' DROP CONSTRAINT ' + QUOTENAME(dc.name) + N';'
       FROM sys.default_constraints dc
       JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id
       WHERE dc.parent_object_id = OBJECT_ID(@table) AND c.name = @column;
     SELECT @sql += N'ALTER TABLE ' + QUOTENAME(@table) + N' DROP CONSTRAINT ' + QUOTENAME(fk.name) + N';'
       FROM sys.foreign_keys fk
       WHERE fk.parent_object_id = OBJECT_ID(@table) AND @keepIndexes = 0 AND EXISTS (
         SELECT 1 FROM sys.foreign_key_columns fkc
         JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
         WHERE fkc.constraint_object_id = fk.object_id AND c.name = @column);
     SELECT @sql += N'DROP INDEX ' + QUOTENAME(i.name) + N' ON ' + QUOTENAME(@table) + N';'
       FROM sys.indexes i
       WHERE i.object_id = OBJECT_ID(@table) AND i.is_primary_key = 0 AND i.name IS NOT NULL AND @keepIndexes = 0
         AND EXISTS (SELECT 1 FROM sys.index_columns ic
                     JOIN sys.columns c ON c.object_id = ic.object_id AND c.column_id = ic.column_id
                     WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND c.name = @column);
     EXEC sp_executesql @sql;`,
    [{ name: 'table', value: table }, { name: 'column', value: column }, { name: 'keepIndexes', value: keepIndexes ? 1 : 0 }]
);

const triggerName = (table) => `trg_${table}_on_update`.slice(0, 128);

/*
 * MySQL's ON UPDATE CURRENT_TIMESTAMP: one AFTER UPDATE trigger per table sets the listed columns
 * on every update that doesn't set them itself. The columns are kept in a comment of the trigger, so
 * adding one later keeps the others.
 */
const ensureOnUpdateTrigger = async (table, columns) => {
    const name = triggerName(table);
    const existing = await run('SELECT OBJECT_DEFINITION(OBJECT_ID(@name)) AS definition', [{ name: 'name', value: name }]);
    const stored = (existing.recordset[0].definition || '').match(/on-update-columns:\s*([^*]*)\*\//);
    const all = [...new Set([...(stored ? stored[1].split(',').map((c) => c.trim()).filter(Boolean) : []), ...columns])];

    const primaryKey = await getPrimaryKey(table);
    if (!primaryKey.length) {
        console.warn(`Table ${table} has no primary key: ${all.join(', ')} won't update automatically.`);
        return;
    }

    const flags = all.map((col, i) => `DECLARE @set${i} BIT = 0; IF UPDATE(${bracket(col)}) SET @set${i} = 1;`).join('\n');
    const sets = all.map((col, i) => `${bracket(col)} = CASE WHEN @set${i} = 1 THEN x.${bracket(col)} ELSE CURRENT_TIMESTAMP END`).join(', ');
    const join = primaryKey.map((col) => `x.${bracket(col)} = i.${bracket(col)}`).join(' AND ');

    await run(`CREATE OR ALTER TRIGGER ${bracket(name)} ON ${bracket(table)} AFTER UPDATE AS
/* on-update-columns: ${all.join(',')} */
BEGIN
    SET NOCOUNT ON;
    IF NOT EXISTS (SELECT 1 FROM inserted) RETURN;
    ${flags}
    UPDATE x SET ${sets} FROM ${bracket(table)} x JOIN inserted i ON ${join};
END`);
};

// --- DDL operations -------------------------------------------------------------------------------

const operations = {
    async createIndex({ table, name, columns, unique }) {
        const columnList = columns.map(bracket).join(', ');
        // MySQL unique keys ignore NULLs; SQL Server's only do when filtered
        const filter = unique ? ` WHERE ${columns.map((col) => `${bracket(col)} IS NOT NULL`).join(' AND ')}` : '';
        await run(`CREATE ${unique ? 'UNIQUE ' : ''}INDEX ${bracket(name)} ON ${bracket(table)} (${columnList})${filter}`);
    },

    async addForeignKey({ table, name, columns, refTable, refColumns, onDelete }) {
        const base = `ALTER TABLE ${bracket(table)} ADD CONSTRAINT ${bracket(name)} FOREIGN KEY (${columns}) REFERENCES ${bracket(refTable)} (${refColumns})`;
        try {
            await run(onDelete ? `${base} ON DELETE ${onDelete}` : base);
        } catch (err) {
            // SQL Server refuses cascading actions on cyclic or doubled paths (e.g. users.reports_to -> users):
            // the key is kept without the action, which moduleService.deleteModuleRecord applies instead
            if (!errorNumbers(err).includes(MULTIPLE_CASCADE_PATHS) || !onDelete) throw err;
            await run(base);
        }
    },

    async onUpdateTrigger({ table, columns }) {
        await ensureOnUpdateTrigger(table, columns);
    },

    async addColumn({ table, column }) {
        await run(`ALTER TABLE ${bracket(table)} ADD ${bracket(column.name)} ${column.definition}`);
        if (column.unique) await operations.createIndex({ table, name: `uq_${table}_${column.name}`, columns: [column.name], unique: true });
        if (column.onUpdate) await ensureOnUpdateTrigger(table, [column.name]);
    },

    async modifyColumn({ table, column }) {
        const current = await getColumn(table, column.name);
        if (!current) throw new Error(`Column ${table}.${column.name} does not exist.`);
        if (!sameColumn(current, column.definition)) {
            const target = describeType(column.definition);
            await dropColumnDependencies(table, column.name, { keepIndexes: true });
            const typeAndNull = column.definition.replace(/\s+DEFAULT\s+(\(\S*\)|'[^']*'|\S+)/i, '');
            await run(`ALTER TABLE ${bracket(table)} ALTER COLUMN ${bracket(column.name)} ${typeAndNull}`);
            if (target.defaultSql) {
                await run(`ALTER TABLE ${bracket(table)} ADD DEFAULT ${target.defaultSql} FOR ${bracket(column.name)}`);
            }
        }
        if (column.onUpdate) await ensureOnUpdateTrigger(table, [column.name]);
    },

    async changeColumn({ table, from, column }) {
        if (from.toLowerCase() !== column.name.toLowerCase()) {
            await run('EXEC sp_rename @from, @to, \'COLUMN\'', [
                { name: 'from', value: `${table}.${from}` },
                { name: 'to', value: column.name }
            ]);
        }
        await operations.modifyColumn({ table, column });
    },

    async dropConstraint({ table, name }) {
        await run(`ALTER TABLE ${bracket(table)} DROP CONSTRAINT ${bracket(name)}`);
    },

    async dropIndex({ table, name }) {
        await run(`DROP INDEX ${bracket(name)} ON ${bracket(table)}`);
    },

    async dropColumn({ table, name }) {
        await dropColumnDependencies(table, name);
        await run(`ALTER TABLE ${bracket(table)} DROP COLUMN ${bracket(name)}`);
    }
};

const runOperations = async (list) => {
    for (const operation of list) await operations[operation.op](operation);
};

// --- executeQuery ---------------------------------------------------------------------------------

const okResult = (rowsAffected = [], insertId = 0) => ({
    insertId: insertId === null || insertId === undefined ? 0 : Number(insertId),
    affectedRows: rowsAffected[0] || 0
});

const executeQuery = async (sqlText, params = []) => {
    const statement = translate(sqlText, params);

    switch (statement.kind) {
        case 'select': {
            const result = await run(statement.text, statement.inputs);
            return result.recordset || [];
        }
        case 'insert': {
            const result = await run(`${statement.text}; SELECT SCOPE_IDENTITY() AS insertId;`, statement.inputs);
            return okResult(result.rowsAffected, result.recordset?.[0]?.insertId);
        }
        case 'upsert': {
            const keys = await getUniqueKeys(statement.upsert.table);
            const merge = buildMerge(statement.upsert, keys);
            const result = await run(`${merge.replace(/;$/, '')}; SELECT SCOPE_IDENTITY() AS insertId;`, statement.inputs);
            return okResult(result.rowsAffected, result.recordset?.[0]?.insertId);
        }
        case 'createTable': {
            if (statement.ifNotExists && await tableExists(statement.table)) return okResult();
            await run(statement.createSql);
            uniqueKeysCache.clear();
            await runOperations(statement.operations);
            uniqueKeysCache.clear();
            return okResult();
        }
        case 'alterTable': {
            await runOperations(statement.operations);
            uniqueKeysCache.clear();
            return okResult();
        }
        default: {
            const result = await run(statement.text, statement.inputs);
            if (/^\s*(DROP|TRUNCATE)\b/i.test(statement.text)) uniqueKeysCache.clear();
            return okResult([result.rowsAffected.reduce((sum, n) => sum + n, 0)]);
        }
    }
};

/*
 * Foreign keys, as [{ tableName, name }]: those pointing at `referencedTable` (except from
 * `excludeTable`), or those on `table`.`column`.
 */
const listForeignKeys = async ({ referencedTable = null, excludeTable = null, table = null, column = null } = {}) => {
    const result = await run(
        `SELECT DISTINCT OBJECT_NAME(fk.parent_object_id) AS tableName, fk.name AS name
         FROM sys.foreign_keys fk
         JOIN sys.foreign_key_columns fkc ON fkc.constraint_object_id = fk.object_id
         JOIN sys.columns c ON c.object_id = fkc.parent_object_id AND c.column_id = fkc.parent_column_id
         WHERE (@referencedTable IS NULL OR fk.referenced_object_id = OBJECT_ID(@referencedTable))
           AND (@excludeTable IS NULL OR fk.parent_object_id <> OBJECT_ID(@excludeTable))
           AND (@table IS NULL OR fk.parent_object_id = OBJECT_ID(@table))
           AND (@column IS NULL OR c.name = @column)`,
        [
            { name: 'referencedTable', value: referencedTable },
            { name: 'excludeTable', value: excludeTable },
            { name: 'table', value: table },
            { name: 'column', value: column }
        ]
    );
    return result.recordset;
};

const close = () => resetPool();

module.exports = { executeQuery, listForeignKeys, close };
