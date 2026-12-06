import api from '../../../api';

// All relationships where `tableName` is on either side, plus the registered fields of every module involved
export const fetchModuleRelationships = async (tableName) => {
    const res = await api.get('relationships', { params: { module: tableName } });
    return {
        relationships: res.data?.relationships || [],
        moduleColumns: res.data?.moduleColumns || {}
    };
};

// { type: 'one_to_one' | 'one_to_many' | 'many_to_many', primaryTable, relatedTable, fieldName? }
export const createRelationship = (payload) => api.post('relationships', payload);

// subpanels: { primary?: { visible, columns }, related?: { visible, columns } }
export const updateRelationshipSubpanels = (id, subpanels) => api.put(`relationships/${id}`, { subpanels });

export const deleteRelationship = (id) => api.delete(`relationships/${id}`);
