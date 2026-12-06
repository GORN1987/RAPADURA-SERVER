import api from '../../../api';

// Every configured record template, or only the ones of `moduleName`
export const fetchTemplates = async (moduleName = null) => {
    const res = await api.get('templates', { params: moduleName ? { module: moduleName } : {} });
    return res.data?.templates || [];
};

export const fetchTemplate = async (id) => {
    const res = await api.get(`templates/${id}`);
    return res.data?.template || null;
};

// { name, module_name, body } — body is the template HTML
export const saveTemplate = (id, payload) => (
    id ? api.put(`templates/${id}`, payload) : api.post('templates', payload)
);

export const deleteTemplate = (id) => api.delete(`templates/${id}`);

// Stores an image in the server's upload folder; returns its absolute URL for use in the template
export const uploadTemplateImage = async (file) => {
    const res = await api.post('templates/images', file, { headers: { 'Content-Type': file.type || 'application/octet-stream' } });
    return new URL(res.data.path, api.defaults.baseURL).href;
};

// Fields of the module and of every module one relationship away: { module, links }
export const fetchTemplateFieldSources = async (tableName) => {
    const res = await api.get(`reports/schema/${tableName}`);
    return { module: res.data?.module || null, links: res.data?.links || [] };
};
