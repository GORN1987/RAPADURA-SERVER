import api from '../../../api';

// { accounts: [{ id, direction, name, type, isDefault, settings }], exchangeRedirectUri } — secrets come back as has* flags
export const fetchEmailAccounts = async () => {
    const res = await api.get('email-accounts');
    return { accounts: res.data?.accounts || [], exchangeRedirectUri: res.data?.exchangeRedirectUri || '' };
};

export const fetchEmailAccount = async (id) => {
    const res = await api.get(`email-accounts/${id}`);
    return res.data?.account || null;
};

// { direction (new accounts only), name, type, isDefault, settings: {...} }; blank secrets keep the saved ones.
// Resolves to the account id
export const saveEmailAccount = async (id, payload) => {
    if (id) {
        await api.put(`email-accounts/${id}`, payload);
        return id;
    }
    const res = await api.post('email-accounts', payload);
    return res.data?.id;
};

export const deleteEmailAccount = (id) => api.delete(`email-accounts/${id}`);

export const setDefaultEmailAccount = (id) => api.post(`email-accounts/${id}/default`);

// Outbound accounts: sends a test message; resolves to { accountName, from }
export const sendTestEmail = async (id, to) => {
    const res = await api.post(`email-accounts/${id}/test`, { to });
    return res.data;
};

// Inbound accounts: imports unread mail; resolves to { message }
export const syncEmailAccount = async (id) => {
    const res = await api.post(`email-accounts/${id}/sync`);
    return res.data;
};

// Exchange accounts: resolves to the Microsoft sign-in URL
export const startExchangeSignIn = async (id) => {
    const res = await api.post(`email-accounts/${id}/exchange/authorize`);
    return res.data?.url;
};

export const disconnectExchange = (id) => api.delete(`email-accounts/${id}/exchange/connection`);
