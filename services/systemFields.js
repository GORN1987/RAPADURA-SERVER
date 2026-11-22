/*
 * Out-of-the-box fields of every module. The database fills them (date_entered when the record is
 * created, date_modified whenever the row changes); they are registered read-only, can't be removed
 * in the Module Builder, and values sent for them by clients are ignored.
 */
const SYSTEM_FIELDS = {
    date_entered: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP',
    date_modified: 'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP'
};

const SYSTEM_FIELD_NAMES = Object.keys(SYSTEM_FIELDS);

// Registered as DATETIME so the app shows and filters them as dates
const SYSTEM_FIELD_TYPE = 'DATETIME';

const isSystemField = (name) => SYSTEM_FIELD_NAMES.includes(String(name || '').trim().toLowerCase());

module.exports = { SYSTEM_FIELDS, SYSTEM_FIELD_NAMES, SYSTEM_FIELD_TYPE, isSystemField };
