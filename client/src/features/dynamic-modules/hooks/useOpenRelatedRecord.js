import { useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getRecordPath } from '../utils/fieldTypes';
import { isDrawerOpen, setDrawerTransition } from '../utils/drawerTransitions';

/**
 * Opens a related record. When called from an open record drawer, the new record slides in on top of it
 * and closing it goes back to the record it was opened from.
 */
export default function useOpenRelatedRecord() {
    const navigate = useNavigate();
    const { pathname } = useLocation();

    return useCallback((tableName, id) => {
        const path = getRecordPath(tableName, id);
        if (path === pathname) return;

        const fromRecord = isDrawerOpen();
        if (fromRecord) setDrawerTransition('push');
        navigate(path, { state: fromRecord ? { fromRecord: true } : undefined });
    }, [navigate, pathname]);
}
