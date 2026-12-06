import React from 'react';
import { FormControl, InputLabel, Select, MenuItem, ListItemText, Chip, Box } from '@mui/material';
import { BASE_SOURCE } from '../utils/reportDefinition';

const KIND_LABELS = {
    id: 'ID',
    text: 'Text',
    number: 'Number',
    date: 'Date',
    boolean: 'Yes / No',
    reference: 'Link'
};

/**
 * Two selects: where the field comes from (the module or one of its relationships) and the field.
 */
export default function SourceFieldSelect({ sources, source, field, onChange, disabledFields = [] }) {
    const currentSource = sources.find((s) => s.key === source);

    return (
        <>
            <FormControl size="small" sx={{ minWidth: 220, flex: 1 }}>
                <InputLabel>From</InputLabel>
                <Select
                    value={currentSource ? source : ''}
                    label="From"
                    onChange={(e) => onChange({ source: e.target.value, field: '' })}
                    renderValue={(value) => sources.find((s) => s.key === value)?.label || ''}
                >
                    {sources.map((s) => (
                        <MenuItem key={s.key} value={s.key}>
                            <ListItemText
                                primary={s.key === BASE_SOURCE ? `${s.label} (this module)` : s.label}
                                secondary={s.description}
                            />
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>

            <FormControl size="small" sx={{ minWidth: 200, flex: 1 }} disabled={!currentSource}>
                <InputLabel>Field</InputLabel>
                <Select
                    value={currentSource?.fields.some((f) => f.name === field) ? field : ''}
                    label="Field"
                    onChange={(e) => onChange({ source, field: e.target.value })}
                >
                    {(currentSource?.fields || []).map((f) => (
                        <MenuItem key={f.name} value={f.name} disabled={disabledFields.includes(f.name)}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 2 }}>
                                <span>{f.label}</span>
                                <Chip label={KIND_LABELS[f.kind] || f.kind} size="small" variant="outlined" />
                            </Box>
                        </MenuItem>
                    ))}
                </Select>
            </FormControl>
        </>
    );
}
