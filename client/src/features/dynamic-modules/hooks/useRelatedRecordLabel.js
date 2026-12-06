import { useState, useEffect } from 'react';
import { fetchRecordLabel, getCachedRecordLabel } from '../utils/relatedRecordLabels';
import { isEmptyValue } from '../utils/fieldTypes';

/**
 * Resolves the display label (e.g. "Acme Corp") of the record a relationship field points to.
 * Returns null while loading or when the record can't be found.
 */
export default function useRelatedRecordLabel(relatedTable, recordId) {
    const hasValue = !isEmptyValue(recordId);
    const [label, setLabel] = useState(() =>
        (relatedTable && hasValue ? getCachedRecordLabel(relatedTable, recordId) : null) || null
    );

    useEffect(() => {
        if (!relatedTable || !hasValue) {
            setLabel(null);
            return undefined;
        }

        const cached = getCachedRecordLabel(relatedTable, recordId);
        if (cached) {
            setLabel(cached);
            return undefined;
        }

        let active = true;
        setLabel(null);
        fetchRecordLabel(relatedTable, recordId)
            .then((resolved) => { if (active) setLabel(resolved); })
            .catch((err) => console.warn(`[Relationship] Could not resolve ${relatedTable} #${recordId}`, err));

        return () => { active = false; };
    }, [relatedTable, recordId, hasValue]);

    return label;
}
