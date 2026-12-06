import { useState, useEffect } from 'react';
import { isBooleanField, isTeamsField } from '../utils/fieldTypes';
import { validateField } from '../utils/fieldValidation';

const buildInitialValues = (rawColumns, initialValues) => {
    if (initialValues) return { ...initialValues };

    const initial = {};
    rawColumns.forEach((col) => {
        if (isTeamsField(col)) initial[col.name] = [];
        else initial[col.name] = isBooleanField(col) ? false : (col.defaultValue ?? '');
    });
    return initial;
};

/**
 * Holds record form values, validation errors and touched state.
 */
export default function useRecordForm(rawColumns, initialValues) {
    const [formData, setFormData] = useState({});
    const [errors, setErrors] = useState({});
    const [touched, setTouched] = useState({});
    const validationContext = { isExisting: Boolean(initialValues) };

    useEffect(() => {
        setFormData(buildInitialValues(rawColumns, initialValues));
    }, [initialValues, rawColumns]);

    // Pass { touch: true } for controls without a blur event (e.g. pickers) to validate immediately
    const handleFieldChange = (col, value, { touch = false } = {}) => {
        setFormData((prev) => ({ ...prev, [col.name]: value }));
        if (touch) {
            setTouched((prev) => ({ ...prev, [col.name]: true }));
        }
        if (touch || touched[col.name]) {
            setErrors((prev) => ({ ...prev, [col.name]: validateField(col, value, validationContext) }));
        }
    };

    const handleBlur = (col) => {
        setTouched((prev) => ({ ...prev, [col.name]: true }));
        setErrors((prev) => ({ ...prev, [col.name]: validateField(col, formData[col.name], validationContext) }));
    };

    // Marks every field as touched and returns whether the form is valid
    const validateAll = (fields) => {
        const allTouched = {};
        const newErrors = {};

        fields.forEach((col) => {
            allTouched[col.name] = true;
            const error = validateField(col, formData[col.name], validationContext);
            if (error) newErrors[col.name] = error;
        });

        setTouched(allTouched);
        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const getFieldError = (col) => (touched[col.name] ? errors[col.name] : '');

    return { formData, handleFieldChange, handleBlur, validateAll, getFieldError };
}
