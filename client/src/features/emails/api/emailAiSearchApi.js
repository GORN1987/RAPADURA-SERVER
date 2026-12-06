import api from '../../../api';

// { searches: [{ id, query, status, total, processed, flagged, pending, ... }], configured, model }
export const fetchAiSearches = async () => {
    const res = await api.get('email-ai-search');
    return { searches: res.data?.searches || [], configured: Boolean(res.data?.configured), model: res.data?.model || '' };
};

export const startAiSearch = async (query) => (await api.post('email-ai-search', { query })).data.search;

// { search, flags: [{ id, emailId, reason, status, email }] }
export const fetchAiSearch = async (id) => {
    const res = await api.get(`email-ai-search/${id}`);
    return { search: res.data.search, flags: res.data.flags || [] };
};

export const cancelAiSearch = async (id) => (await api.post(`email-ai-search/${id}/cancel`)).data.search;

export const deleteAiSearch = (id) => api.delete(`email-ai-search/${id}`);

// status: 'pending' | 'confirmed' | 'dismissed'
export const setAiFlagStatus = (flagId, status) => api.patch(`email-ai-search/flags/${flagId}`, { status });

// --- Admin settings ---

export const fetchAiSettings = async () => (await api.get('ai-settings')).data.settings;

export const saveAiSettings = async (settings) => (await api.put('ai-settings', settings)).data.settings;

// { version, models: [{ name, parameterSize, family, sizeBytes, capabilities }] }
export const testOllama = async (ollamaUrl) => {
    const res = await api.post('ai-settings/test', { ollamaUrl });
    return { version: res.data.version, models: res.data.models || [] };
};
