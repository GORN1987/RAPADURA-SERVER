require('dotenv').config();

/*
 * Database access. DB_CLIENT picks the engine:
 *  - mysql (default): MySQL / MariaDB through mysql2
 *  - mssql: SQL Server / Azure SQL; the services' MySQL-style SQL is translated (database/mssqlTranslator)
 *
 * executeQuery(sql, params) resolves to the rows of a SELECT, otherwise to { insertId, affectedRows }.
 */

const dialect = String(process.env.DB_CLIENT || 'mysql').toLowerCase() === 'mssql' ? 'mssql' : 'mysql';

let client;
if (dialect === 'mssql') {
    client = require('./database/mssqlClient');
} else {
    const mysql = require('mysql2');

    const pool = mysql.createPool({
        connectionLimit: 10,
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME
    });

    pool.on('error', (err) => {
        console.error('MySQL Pool Error:', err);
    });

    /**
     * Low-level utility to execute raw SQL syntax directly against the connection pool
     */
    const executeQuery = async (sql, params = []) => {
        const [result] = await pool.promise().query(sql, params);
        return result;
    };

    const listForeignKeys = ({ referencedTable = null, excludeTable = null, table = null, column = null } = {}) => executeQuery(
        `SELECT DISTINCT TABLE_NAME AS tableName, CONSTRAINT_NAME AS name FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
         WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
           AND (? IS NULL OR REFERENCED_TABLE_NAME = ?)
           AND (? IS NULL OR TABLE_NAME <> ?)
           AND (? IS NULL OR TABLE_NAME = ?)
           AND (? IS NULL OR COLUMN_NAME = ?)`,
        [referencedTable, referencedTable, excludeTable, excludeTable, table, table, column, column]
    );

    client = { executeQuery, listForeignKeys, close: () => pool.promise().end() };
}

/*
 * SQL fragments that differ between the engines (used where the services build expressions).
 */
const SQL = {
    mysql: {
        // Calendar day of a date/time expression
        dateOnly: (expr) => `DATE(${expr})`,
        // 'YYYY-MM-DD' / 'YYYY-MM' / 'YYYY' label of a date/time expression
        dateGroup: (expr, unit) => `DATE_FORMAT(${expr}, '${{ day: '%Y-%m-%d', month: '%Y-%m', year: '%Y' }[unit]}')`,
        average: (expr) => `AVG(${expr})`,
        // Whether `needle` is one of the addresses of a ", "-separated list column
        inList: (needle, listColumn) => `FIND_IN_SET(${needle}, REPLACE(${listColumn}, ', ', ',')) > 0`
    },
    mssql: {
        dateOnly: (expr) => `CAST(${expr} AS DATE)`,
        dateGroup: (expr, unit) => `CONVERT(CHAR(${{ day: 10, month: 7, year: 4 }[unit]}), ${expr}, 23)`,
        // AVG of integers would be an integer in SQL Server
        average: (expr) => `AVG(CAST(${expr} AS FLOAT))`,
        inList: (needle, listColumn) => `CHARINDEX(CONCAT(',', ${needle}, ','), CONCAT(',', REPLACE(${listColumn}, ', ', ','), ',')) > 0`
    }
}[dialect];

module.exports = {
    executeQuery: client.executeQuery,
    listForeignKeys: client.listForeignKeys,
    closeDatabase: client.close,
    dialect,
    SQL
};
