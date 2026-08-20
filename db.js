const mysql = require('mysql2');
require('dotenv').config();

const pool = mysql.createPool({
    connectionLimit: 10,
    host: process.env.DB_HOST,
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

module.exports = { executeQuery };