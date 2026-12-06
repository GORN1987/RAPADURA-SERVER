// CSV export helpers shared by list views and reports

// Spreadsheet apps run cells starting with these as formulas; such values are prefixed with '
// (plain numbers such as -5 or +3.2 are left as they are)
const FORMULA_START = /^[=+\-@\t\r]/;
const PLAIN_NUMBER = /^[-+]?\d+(\.\d+)?$/;

const escapeCsvCell = (value) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
};

/**
 * CSV text for `rows`. `columns` are { key, label }; `getValue(row, column)` overrides how a
 * cell is read (defaults to row[column.key]).
 */
export const buildCsv = (columns, rows, getValue = (row, col) => row[col.key]) => {
    const header = columns.map((col) => escapeCsvCell(col.label ?? col.key)).join(',');
    const body = rows.map((row) => columns.map((col) => escapeCsvCell(getValue(row, col))).join(','));
    return [header, ...body].join('\r\n');
};

// Saves CSV text as a file. The UTF-8 byte order mark makes Excel read accents (ç, ã, é) correctly.
export const downloadCsv = (filename, csvText) => {
    const blob = new Blob(['﻿', csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
};

// "accounts" -> "accounts_2026-10-24.csv"
export const csvFilename = (name) => {
    const safe = String(name || 'export').trim().replace(/[^\p{L}\p{N}_-]+/gu, '_').replace(/^_+|_+$/g, '') || 'export';
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${safe}_${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`;
};
