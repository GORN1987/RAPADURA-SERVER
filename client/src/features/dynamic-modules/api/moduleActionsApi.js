import api from '../../../api';

/*
 * Special features of a module the current user may run (server/moduleActions):
 * [{ key, name, description, icon, scope, submitLabel, hasPreview,
 *    steps: [{ key, title, description, fields: [{ key, label, type, options, default, required, helperText, showWhen, relatedTable }] }],
 *    fields }]
 * Without a record id these are the module's list actions; with one, the actions of that record.
 */
export const fetchModuleActions = async (tableName, recordId = null) => {
    const res = await api.get(`module-actions/${tableName}`, { params: recordId ? { recordId } : undefined });
    return res.data?.actions || [];
};

// What an action would do, for its review step → { sections, warnings } (nothing is saved)
export const previewModuleAction = async (tableName, key, input, recordId = null) => {
    const res = await api.post(`module-actions/${tableName}/${key}/preview`, { input, recordId });
    return res.data;
};

// Runs an action with its form values → { message, results: [{ label, status, detail, record? }] }
export const runModuleAction = async (tableName, key, input, recordId = null) => {
    const res = await api.post(`module-actions/${tableName}/${key}`, { input, recordId });
    return res.data;
};
