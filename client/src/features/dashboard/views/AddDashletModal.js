import React, { useState, useEffect } from 'react';
import {
    Dialog, DialogTitle, DialogContent, DialogActions,
    Button, TextField, FormControl, InputLabel, Select,
    MenuItem, Stack, Typography, Box, CircularProgress, Chip, 
    OutlinedInput, Checkbox, ListItemText, Tooltip
} from '@mui/material';
import BlockIcon from '@mui/icons-material/Block';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import api from '../../../api'; // Adjust path to your API utility

export default function AddDashletModal({ open, onClose, onSave, initialData }) {
    const isEditMode = Boolean(initialData);

    const [title, setTitle] = useState('');
    const [modules, setModules] = useState([]);
    const [selectedModule, setSelectedModule] = useState('');
    const [moduleFields, setModuleFields] = useState([]);
    const [loadingFields, setLoadingFields] = useState(false);

    // Columns are stored as a map or array of objects: { name: 'col_name', status: 'included' | 'excluded' }
    const [columnConfig, setColumnConfig] = useState({});

    // Filter UI States
    const [filterField, setFilterField] = useState('');
    const [filterOperator, setFilterOperator] = useState('=');
    const [filterValue, setFilterValue] = useState('');

    useEffect(() => {
        if (open) {
            api.get('modules')
                .then(res => setModules(res.data.modules || []))
                .catch(err => console.error("Failed loading modules:", err));

            if (initialData) {
                setTitle(initialData.title || '');
                setSelectedModule(initialData.module || '');
                
                // Reconstruct column configuration map from initialData
                const initialMap = {};
                (initialData.selectedColumns || []).forEach(col => { initialMap[col] = 'included'; });
                (initialData.excludedColumns || []).forEach(col => { initialMap[col] = 'excluded'; });
                setColumnConfig(initialMap);

                const filter = initialData.filters?.[0];
                if (filter) {
                    setFilterField(filter.field || '');
                    setFilterOperator(filter.operator || '=');
                    setFilterValue(filter.value || '');
                } else {
                    setFilterField('');
                    setFilterOperator('=');
                    setFilterValue('');
                }

                if (initialData.module) {
                    fetchModuleFields(initialData.module, false);
                }
            } else {
                setTitle('');
                setSelectedModule('');
                setColumnConfig({});
                setFilterField('');
                setFilterOperator('=');
                setFilterValue('');
            }
        }
    }, [open, initialData]);

    const fetchModuleFields = async (tableName, isNewModule = true) => {
        setLoadingFields(true);
        try {
            const res = await api.post(`modules/${tableName}/search`, { filters: [] });
            const fields = res.data.columns || [];
            setModuleFields(fields);
            
            if (isNewModule) {
                const defaultMap = {};
                fields.slice(0, 4).forEach(f => { defaultMap[f.name] = 'included'; });
                setColumnConfig(defaultMap);
            }
        } catch (error) {
            console.error("Failed loading module schema fields:", error);
        } finally {
            setLoadingFields(false);
        }
    };

    const handleModuleChange = (tableName) => {
        setSelectedModule(tableName);
        setFilterField('');
        setFilterValue('');
        if (tableName) {
            fetchModuleFields(tableName, true);
        } else {
            setModuleFields([]);
            setColumnConfig({});
        }
    };

    const toggleColumnStatus = (colName, e) => {
        e?.stopPropagation(); // Prevent the Select dropdown from closing
        setColumnConfig(prev => {
            const current = prev[colName];
            const next = { ...prev };
            
            if (!current) {
                next[colName] = 'included';
            } else if (current === 'included') {
                next[colName] = 'excluded';
            } else {
                delete next[colName]; // Remove completely from badge selection
            }
            return next;
        });
    };

    const handleFormSubmit = () => {
        if (!title || !selectedModule) return;

        const selectedColumns = Object.keys(columnConfig).filter(k => columnConfig[k] === 'included');
        const excludedColumns = Object.keys(columnConfig).filter(k => columnConfig[k] === 'excluded');

        const filters = filterField && String(filterValue).trim() !== '' 
            ? [{ field: filterField, operator: filterOperator, value: filterValue }] 
            : [];

        onSave({
            id: initialData?.id || `dashlet_${Date.now()}`,
            title,
            module: selectedModule,
            selectedColumns,
            excludedColumns,
            filters
        });

        onClose();
    };

    const configuredKeys = Object.keys(columnConfig);

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 700 }}>
                {isEditMode ? 'Edit Dashlet Configuration' : 'Add Dynamic Module Dashlet'}
            </DialogTitle>
            <DialogContent dividers>
                <Stack spacing={3}>
                    <TextField
                        label="Dashlet Title"
                        fullWidth
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Active VIP Accounts"
                    />

                    <FormControl fullWidth>
                        <InputLabel>Select Dynamic Module</InputLabel>
                        <Select
                            value={selectedModule}
                            label="Select Dynamic Module"
                            onChange={(e) => handleModuleChange(e.target.value)}
                        >
                            {modules.map((m) => (
                                <MenuItem key={m.table_name || m.tableName} value={m.table_name || m.tableName}>
                                    {(m.display_name || m.displayName || m.table_name || m.tableName).toUpperCase()}
                                </MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    {loadingFields && <CircularProgress size={24} sx={{ alignSelf: 'center' }} />}

                    {selectedModule && !loadingFields && (
                        <>
                            {/* Single Combo Box with Inline Badges & Exclusion Toggle */}
                            <FormControl fullWidth>
                                <InputLabel>Display & Exclude Columns</InputLabel>
                                <Select
                                    multiple
                                    value={configuredKeys}
                                    onChange={() => {}} // Badges and MenuItems manage state directly
                                    input={<OutlinedInput label="Display & Exclude Columns" />}
                                    renderValue={(selectedKeys) => (
                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.8 }}>
                                            {selectedKeys.map((colName) => {
                                                const status = columnConfig[colName];
                                                const isExcluded = status === 'excluded';

                                                return (
                                                    <Tooltip 
                                                        key={colName} 
                                                        title={isExcluded ? "Excluded (Click icon to remove)" : "Included (Click icon to exclude)"}
                                                    >
                                                        <Chip
                                                            label={
                                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                                    <span>{colName.toUpperCase()}</span>
                                                                    {isExcluded ? (
                                                                        <Typography variant="caption" sx={{ fontSize: '0.65rem', fontWeight: 700 }}>
                                                                            [EXCLUDED]
                                                                        </Typography>
                                                                    ) : null}
                                                                </Box>
                                                            }
                                                            size="small"
                                                            color={isExcluded ? 'error' : 'primary'}
                                                            variant={isExcluded ? 'outlined' : 'filled'}
                                                            onDelete={(e) => toggleColumnStatus(colName, e)}
                                                            deleteIcon={
                                                                isExcluded ? (
                                                                    <BlockIcon style={{ color: '#ef4444', fontSize: '1rem' }} />
                                                                ) : (
                                                                    <CheckCircleIcon sx={{ color: 'primary.contrastText', fontSize: '1rem' }} />
                                                                )
                                                            }
                                                        />
                                                    </Tooltip>
                                                );
                                            })}
                                        </Box>
                                    )}
                                >
                                    {moduleFields.map((f) => {
                                        const status = columnConfig[f.name];
                                        const isIncluded = status === 'included';
                                        const isExcluded = status === 'excluded';

                                        return (
                                            <MenuItem 
                                                key={f.name} 
                                                value={f.name}
                                                onClick={(e) => toggleColumnStatus(f.name, e)}
                                                sx={{ display: 'flex', justifyContent: 'space-between' }}
                                            >
                                                <Box sx={{ display: 'flex', alignItems: 'center' }}>
                                                    <Checkbox checked={isIncluded || isExcluded} indeterminate={isExcluded} />
                                                    <ListItemText primary={(f.label || f.name).toUpperCase()} />
                                                </Box>
                                                
                                                {status && (
                                                    <Chip 
                                                        label={status.toUpperCase()} 
                                                        size="small" 
                                                        color={isExcluded ? "error" : "primary"}
                                                        variant="outlined"
                                                    />
                                                )}
                                            </MenuItem>
                                        );
                                    })}
                                </Select>
                            </FormControl>

                            {/* Optional Module Data Filter */}
                            <Box sx={{ p: 2, border: (theme) => `1px solid ${theme.palette.divider}`, borderRadius: 2, bgcolor: 'surface.subtle' }}>
                                <Typography variant="subtitle2" sx={{ fontWeight: 600, mb: 1.5 }}>
                                    Module Data Filter (Optional)
                                </Typography>
                                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                                    <FormControl size="small" sx={{ minWidth: 130 }}>
                                        <InputLabel>Field</InputLabel>
                                        <Select
                                            value={filterField}
                                            label="Field"
                                            onChange={(e) => setFilterField(e.target.value)}
                                        >
                                            {moduleFields.map(f => (
                                                <MenuItem key={f.name} value={f.name}>{f.name.toUpperCase()}</MenuItem>
                                            ))}
                                        </Select>
                                    </FormControl>

                                    <FormControl size="small" sx={{ minWidth: 90 }}>
                                        <InputLabel>Op</InputLabel>
                                        <Select
                                            value={filterOperator}
                                            label="Op"
                                            onChange={(e) => setFilterOperator(e.target.value)}
                                            disabled={!filterField}
                                        >
                                            <MenuItem value="=">=</MenuItem>
                                            <MenuItem value="!=">!=</MenuItem>
                                            <MenuItem value="LIKE">Contains</MenuItem>
                                        </Select>
                                    </FormControl>

                                    <TextField
                                        size="small"
                                        label="Value"
                                        value={filterValue}
                                        onChange={(e) => setFilterValue(e.target.value)}
                                        disabled={!filterField}
                                        sx={{ flexGrow: 1 }}
                                    />
                                </Stack>
                            </Box>
                        </>
                    )}
                </Stack>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 2 }}>
                <Button onClick={onClose} color="inherit">Cancel</Button>
                <Button 
                    onClick={handleFormSubmit} 
                    variant="contained" 
                    disabled={!title || !selectedModule}
                >
                    {isEditMode ? 'Update Dashlet' : 'Create Dashlet'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}