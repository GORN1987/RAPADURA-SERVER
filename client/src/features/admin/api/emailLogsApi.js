import api from '../../../api';

// filters: { level, category, search, from, to, page, limit } → { logs, total }
export const fetchEmailLogs = async (filters = {}) => {
    const res = await api.get('email-logs', { params: filters });
    return { logs: res.data?.logs || [], total: res.data?.total || 0 };
};

// { days, counts: [{ level, category, count }], topErrors: [{ category, action, message, count, lastSeen }] }
export const fetchEmailLogSummary = async (days = 7) => {
    const res = await api.get('email-logs/summary', { params: { days } });
    return res.data;
};

// [{ severity: 'error' | 'warning' | 'info' | 'ok', area, title, detail, fix }]; live contacts the outbound servers
export const runEmailDiagnostics = async (live = false) => {
    const res = await api.get('email-logs/diagnostics', { params: live ? { live: 1 } : {} });
    return res.data?.checks || [];
};

// { enabled, minLevel, retentionDays }
export const fetchEmailLogSettings = async () => {
    const res = await api.get('email-logs/settings');
    return res.data?.settings;
};

export const saveEmailLogSettings = (settings) => api.put('email-logs/settings', settings);

export const clearEmailLogs = () => api.delete('email-logs');
