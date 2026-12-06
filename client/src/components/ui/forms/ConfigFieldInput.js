import React from 'react';
import {
    Checkbox, FormControl, FormControlLabel, FormHelperText, InputLabel, ListItemText, MenuItem, Select, TextField
} from '@mui/material';

/**
 * One input of a server-defined form: module logic settings (server/moduleLogic) and module action
 * forms (server/moduleActions) describe their inputs as
 *     { key, label, type: boolean | text | textarea | number | date | select | multiselect, options: [{ value, label }], required, helperText }
 * (date values are "YYYY-MM-DD" strings)
 */
export default function ConfigFieldInput({ field: setting, value, onChange, disabled = false }) {
    const options = setting.options || [];

    if (setting.type === 'boolean') {
        return (
            <FormControlLabel
                control={<Checkbox checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />}
                label={setting.label}
            />
        );
    }

    if (setting.type === 'select' || setting.type === 'multiselect') {
        const multiple = setting.type === 'multiselect';
        const labelOf = (optionValue) => options.find((option) => String(option.value) === String(optionValue))?.label ?? optionValue;
        return (
            <FormControl fullWidth size="small" required={Boolean(setting.required)} disabled={disabled}>
                <InputLabel shrink>{setting.label}</InputLabel>
                <Select
                    multiple={multiple}
                    label={setting.label}
                    notched
                    value={multiple ? (Array.isArray(value) ? value : []) : (value ?? '')}
                    onChange={(e) => onChange(e.target.value)}
                    displayEmpty={!multiple}
                    renderValue={multiple ? (selected) => selected.map(labelOf).join(', ') : (selected) => labelOf(selected)}
                >
                    {options.map((option) => (
                        <MenuItem key={option.value} value={option.value}>
                            {multiple && <Checkbox size="small" checked={(value || []).includes(option.value)} />}
                            <ListItemText primary={option.label} />
                        </MenuItem>
                    ))}
                </Select>
                {setting.helperText && <FormHelperText>{setting.helperText}</FormHelperText>}
            </FormControl>
        );
    }

    return (
        <TextField
            fullWidth
            size="small"
            label={setting.label}
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            required={Boolean(setting.required)}
            disabled={disabled}
            type={setting.type === 'number' || setting.type === 'date' ? setting.type : undefined}
            multiline={setting.type === 'textarea'}
            minRows={setting.type === 'textarea' ? 4 : undefined}
            helperText={setting.helperText}
            slotProps={setting.type === 'date' ? { inputLabel: { shrink: true } } : undefined}
        />
    );
}
