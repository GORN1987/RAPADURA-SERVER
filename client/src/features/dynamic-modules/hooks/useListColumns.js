import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchListPreferences, fetchModuleLayout, saveListVisibleColumns } from '../api/moduleRecordsApi';

// Used when the server can't keep preferences (e.g. the built-in admin login, which has no user record)
const localKey = (tableName) => `listVisibleColumns:${tableName}`;

const readLocal = (tableName) => {
    try {
        const parsed = JSON.parse(localStorage.getItem(localKey(tableName)) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
};

const writeLocal = (tableName, names) => {
    try {
        if (names.length) localStorage.setItem(localKey(tableName), JSON.stringify(names));
        else localStorage.removeItem(localKey(tableName));
    } catch (e) {
        // Storage unavailable: the choice just won't survive a reload
    }
};

const getLayoutListColumns = (layoutResponse) => {
    const layout = layoutResponse?.layout || layoutResponse || {};
    return Array.isArray(layout.listViewColumns) ? layout.listViewColumns : [];
};

// The named columns that exist, in the given order
const pickColumns = (columns, names) => {
    const byName = new Map(columns.map((col) => [col.name, col]));
    return names.map((name) => byName.get(name)).filter(Boolean);
};

/**
 * Columns shown in a module list view.
 *  - Default: the layout's "List View Columns" (Layout Designer), or every field when the layout sets none.
 *  - Each user can show / hide columns and drag them into another order; that choice is saved for them
 *    and replaces the default until they reset it.
 */
export default function useListColumns(tableName, columns) {
    const [layoutNames, setLayoutNames] = useState([]);
    const [userNames, setUserNames] = useState([]);
    const [storedOnServer, setStoredOnServer] = useState(true);

    useEffect(() => {
        let cancelled = false;
        setLayoutNames([]);
        setUserNames([]);

        fetchModuleLayout(tableName)
            .then((res) => { if (!cancelled) setLayoutNames(getLayoutListColumns(res)); })
            .catch((err) => console.warn(`Failed loading the list layout of ${tableName}:`, err));

        fetchListPreferences(tableName)
            .then(({ stored, visibleColumns }) => {
                if (cancelled) return;
                setStoredOnServer(stored);
                setUserNames(stored ? visibleColumns : readLocal(tableName));
            })
            .catch((err) => {
                console.warn(`Failed loading the list columns of ${tableName}:`, err);
                if (!cancelled) {
                    setStoredOnServer(false);
                    setUserNames(readLocal(tableName));
                }
            });

        return () => { cancelled = true; };
    }, [tableName]);

    const defaultColumns = useMemo(() => {
        const fromLayout = pickColumns(columns, layoutNames);
        return fromLayout.length ? fromLayout : columns;
    }, [columns, layoutNames]);

    const userColumns = useMemo(() => pickColumns(columns, userNames), [columns, userNames]);
    const isCustomized = userColumns.length > 0;
    const visibleColumns = isCustomized ? userColumns : defaultColumns;

    const persist = useCallback((names) => {
        setUserNames(names);
        if (!storedOnServer) {
            writeLocal(tableName, names);
            return;
        }
        saveListVisibleColumns(tableName, names)
            .then(({ stored }) => { if (!stored) writeLocal(tableName, names); })
            .catch((err) => {
                console.warn(`Failed saving the list columns of ${tableName}:`, err);
                writeLocal(tableName, names);
            });
    }, [tableName, storedOnServer]);

    const visibleNames = useMemo(() => visibleColumns.map((col) => col.name), [visibleColumns]);

    // Moves column `sourceName` before / after column `targetName`
    const moveColumn = useCallback((sourceName, targetName, placeAfter = false) => {
        if (!sourceName || sourceName === targetName) return;
        if (!visibleNames.includes(sourceName) || !visibleNames.includes(targetName)) return;

        const next = visibleNames.filter((name) => name !== sourceName);
        next.splice(next.indexOf(targetName) + (placeAfter ? 1 : 0), 0, sourceName);
        if (next.join(',') !== visibleNames.join(',')) persist(next);
    }, [visibleNames, persist]);

    // Shows a hidden column at the end, or hides a visible one (at least one column always stays)
    const toggleColumn = useCallback((name) => {
        if (visibleNames.includes(name)) {
            if (visibleNames.length > 1) persist(visibleNames.filter((visible) => visible !== name));
        } else {
            persist([...visibleNames, name]);
        }
    }, [visibleNames, persist]);

    const resetColumns = useCallback(() => persist([]), [persist]);

    return { visibleColumns, allColumns: columns, moveColumn, toggleColumn, resetColumns, isCustomized };
}
