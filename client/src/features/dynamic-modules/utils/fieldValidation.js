import {
    formatEmailList, getBaseType, getFieldLabel, isEmailField, isEmptyValue, isNumericField, isPasswordField, isValidEmail,
    parseEmailList
} from './fieldTypes';

// EMAIL columns are VARCHAR(255): every address of the list counts
const MAX_EMAIL_LIST_LENGTH = 255;

// `isExisting`: the record is already saved, so a blank password keeps the stored one
export const validateField = (col, value, { isExisting = false } = {}) => {
    const isEmpty = isEmptyValue(value);

    if (col.isRequired && isEmpty && !(isExisting && isPasswordField(col))) {
        return `${getFieldLabel(col)} is required.`;
    }

    if (isEmpty) return '';

    if (isEmailField(col)) {
        const invalid = parseEmailList(value).find((address) => !isValidEmail(address));
        if (invalid) return `"${invalid}" is not a valid email address.`;
        if (formatEmailList(value).length > MAX_EMAIL_LIST_LENGTH) {
            return `The addresses can't exceed ${MAX_EMAIL_LIST_LENGTH} characters in total.`;
        }
    }

    if (isNumericField(col)) {
        const numVal = Number(value);
        if (isNaN(numVal)) return 'Must be a valid number.';
        if (col.min !== undefined && numVal < col.min) return `Value must be at least ${col.min}.`;
        if (col.max !== undefined && numVal > col.max) return `Value cannot exceed ${col.max}.`;
    }

    if (['string', 'varchar', 'text'].includes(getBaseType(col))) {
        const strVal = String(value);
        if (col.minLength && strVal.length < col.minLength) return `Must be at least ${col.minLength} characters.`;
        if (col.maxLength && strVal.length > col.maxLength) return `Cannot exceed ${col.maxLength} characters.`;
    }

    return '';
};
