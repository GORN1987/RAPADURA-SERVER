/*
 * Record template fields. The editor places each field as a non-editable chip; the server replaces
 * chips (and hand-typed {{token}} placeholders) with the record's values. A token is `<field>` for
 * the module's own fields or `<link key>.<field>` for a module one relationship away.
 */

export const BASE_SOURCE = 'base';

export const escapeHtml = (value) => String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const fieldToken = (sourceKey, fieldName) => (
    sourceKey === BASE_SOURCE ? fieldName : `${sourceKey}.${fieldName}`
);

export const fieldChipHtml = ({ token, label }) => (
    `<span class="template-field" data-template-field="${escapeHtml(token)}" contenteditable="false">${escapeHtml(label)}</span>`
);

// Two-column "Label | value" table listing every given field
export const fieldsTableHtml = (fields) => {
    const rows = fields.map((field) => (
        `<tr><td style="border:1px solid #d0d7de;padding:6px 10px;font-weight:600;">${escapeHtml(field.columnLabel)}</td>`
        + `<td style="border:1px solid #d0d7de;padding:6px 10px;">${fieldChipHtml(field)}</td></tr>`
    ));
    return `<table style="border-collapse:collapse;width:100%;"><tbody>${rows.join('')}</tbody></table><p><br></p>`;
};

export const emptyTableHtml = (rows = 3, cols = 3) => {
    const cell = '<td style="border:1px solid #d0d7de;padding:6px 10px;"><br></td>';
    const row = `<tr>${cell.repeat(cols)}</tr>`;
    return `<table style="border-collapse:collapse;width:100%;"><tbody>${row.repeat(rows)}</tbody></table><p><br></p>`;
};
