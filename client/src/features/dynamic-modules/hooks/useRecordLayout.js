import { useState, useEffect, useMemo } from 'react';
import { fetchModuleLayout } from '../api/moduleRecordsApi';
import { buildRecordLayout } from '../utils/layoutParser';
import useIsMobile from '../../../hooks/useIsMobile';

/**
 * Loads the saved layout for a module and merges it with the registered columns.
 * On phones the module's mobile layout is used (when it has one).
 * Returns the tabs to render and the flat list of visible fields (used for validation).
 */
export default function useRecordLayout(tableName, rawColumns) {
    const isMobile = useIsMobile();
    const [layoutConfig, setLayoutConfig] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;

        const loadLayout = async () => {
            setLoading(true);
            let config = null;

            try {
                config = await fetchModuleLayout(tableName);
            } catch (err) {
                console.warn(`[RecordDrawer] Failed to load layout for ${tableName}, applying default.`, err);
            }

            if (!isMounted) return;
            setLayoutConfig(config);
            setLoading(false);
        };

        loadLayout();

        return () => { isMounted = false; };
    }, [tableName]);

    // Rebuilt without refetching when the screen crosses the phone breakpoint
    const layout = useMemo(
        () => (loading ? { tabs: [], fields: [] } : buildRecordLayout(layoutConfig, rawColumns, tableName, { mobile: isMobile })),
        [loading, layoutConfig, rawColumns, tableName, isMobile]
    );

    return { tabs: layout.tabs, fields: layout.fields, loading };
}
