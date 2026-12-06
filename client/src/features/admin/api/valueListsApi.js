import api from '../../../api';

// Every value list: { id, name, description, itemCount, usedBy: [{ module, moduleName, field }] }
export const fetchValueLists = async () => {
    const res = await api.get('value-lists');
    return res.data?.lists || [];
};

// The list with its items: [{ key, label }]
export const fetchValueList = async (id) => {
    const res = await api.get(`value-lists/${id}`);
    return res.data?.list || null;
};

// { name, description, items: [{ key, label }] }; resolves to the list id
export const saveValueList = async (id, payload) => {
    if (id) {
        await api.put(`value-lists/${id}`, payload);
        return id;
    }
    const res = await api.post('value-lists', payload);
    return res.data?.id;
};

export const deleteValueList = (id) => api.delete(`value-lists/${id}`);
