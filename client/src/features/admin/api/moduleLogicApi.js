import api from '../../../api';

// Custom logic owned by a module: [{ key, name, description, enabled, config, settings: [{ key, label, type, options, helperText }] }]
export const fetchModuleLogic = async (tableName) => {
    const res = await api.get(`module-logic/${tableName}`);
    return res.data?.logic || [];
};

// { enabled, config: { <setting key>: value } }
export const saveModuleLogic = (tableName, key, payload) => api.put(`module-logic/${tableName}/${key}`, payload);
