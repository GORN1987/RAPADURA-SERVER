import React, { useEffect, useState } from 'react';
import {
    Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle,
    Divider, FormControlLabel, FormHelperText, MenuItem, TextField, Typography
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon, Edit as EditIcon } from '@mui/icons-material';
import ValueListEditorDialog from './ValueListEditorDialog';
import { fetchValueLists } from '../api/valueListsApi';

export const FIELD_TYPES = [
    { value: 'VARCHAR(255)', label: 'Text (String)' },
    { value: 'TEXT', label: 'Long Text' },
    { value: 'INT', label: 'Integer Number' },
    { value: 'DECIMAL(10,2)', label: 'Decimal Number' },
    { value: 'BOOLEAN', label: 'Boolean (True/False)' },
    { value: 'DATETIME', label: 'Date & Time' },
    { value: 'EMAIL', label: 'Email Address (Multi)' },
    { value: 'URL', label: 'Web URL Address' },
    { value: 'PASSWORD', label: 'Secure Password Hash' },
    { value: 'FILE', label: 'File (Upload)' },
    { value: 'LIST', label: 'List (Pick from a value list)' },
    { value: 'RELATIONSHIP', label: 'Relationship (One to Many)' }
];

export const getFieldTypeLabel = (type) => FIELD_TYPES.find((opt) => opt.value === type)?.label || type;

// Column names managed by the system (record id, out-of-the-box dates, teams)
const RESERVED_NAMES = ['id', 'teams', 'date_entered', 'date_modified', 'created_at', 'updated_at'];

const toColumnName = (value) => value.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '');

/**
 * Every setting of one module field, edited on a copy: "Apply" hands the changed field back,
 * "Cancel" discards it. `field.isNew` marks fields that are not saved yet (their column name can change);
 * `canDelete` shows the delete button (fields already in the list).
 */
export default function FieldSettingsDialog({ open, field, otherFieldNames = [], modules = [], canDelete = false, onApply, onDelete, onClose }) {
    const [draft, setDraft] = useState(field);
    const [nameTouched, setNameTouched] = useState(false);
    const [error, setError] = useState('');
    const [valueLists, setValueLists] = useState(null);
    // List open in the list editor: { id } (id null = new list)
    const [editingList, setEditingList] = useState(null);

    useEffect(() => {
        if (open) {
            setDraft(field);
            setNameTouched(Boolean(field?.name));
            setError('');
        }
    }, [open, field]);

    const needsLists = open && draft?.type === 'LIST';
    const loadValueLists = () => fetchValueLists()
        .then(setValueLists)
        .catch((err) => {
            console.error('Failed loading value lists:', err);
            setValueLists([]);
        });

    // The lists are loaded the first time the List type is shown
    useEffect(() => {
        if (needsLists && valueLists === null) loadValueLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [needsLists, valueLists]);

    if (!draft) return null;

    const isLocked = Boolean(draft.isSystemLocked);
    const canRename = draft.isNew && !isLocked;
    const isRelationship = draft.type === 'RELATIONSHIP';
    const isPassword = draft.type === 'PASSWORD';
    const isList = draft.type === 'LIST';

    const update = (changes) => setDraft((prev) => ({ ...prev, ...changes }));

    const handleLabelChange = (label) => {
        // New fields derive their column name from the label until it is typed by hand
        update(canRename && !nameTouched ? { label, name: toColumnName(label) } : { label });
    };

    const handleTypeChange = (type) => {
        // Password values are never audited
        update(type === 'PASSWORD' ? { type, isAudited: false } : { type });
    };

    const handleFlag = (flag, checked) => {
        if (flag === 'isRequired' && checked) return update({ isRequired: true, isReadOnly: false });
        if (flag === 'isReadOnly' && checked) return update({ isReadOnly: true, isRequired: false });
        return update({ [flag]: checked });
    };

    const handleApply = () => {
        const name = draft.name.trim();
        if (!draft.label.trim()) return setError('Enter a display label.');
        if (!name) return setError('Enter a column name.');
        if (canRename && RESERVED_NAMES.includes(name)) return setError(`"${name}" is reserved by the system. Choose another column name.`);
        if (otherFieldNames.includes(name)) return setError(`Another field already uses the column name "${name}".`);
        if (isRelationship && !draft.relatedTable) return setError('Choose the module this relationship points to.');
        if (isList && !draft.listId) return setError('Choose the value list this field picks from, or create one.');
        onApply({ ...draft, label: draft.label.trim(), name });
        return undefined;
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
            <DialogTitle sx={{ fontWeight: 700 }}>
                {draft.isNew && !draft.label ? 'New Field' : `Field settings: ${draft.label || draft.name}`}
            </DialogTitle>
            <DialogContent dividers>
                {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
                {isLocked && (
                    <Alert severity="info" sx={{ mb: 2 }}>
                        Every module needs its <b>Name</b> field, so only its read-only and audit options can change.
                    </Alert>
                )}

                <Box sx={{ display: 'grid', gap: 2 }}>
                    <TextField
                        label="Display Label"
                        required
                        autoFocus={!isLocked}
                        fullWidth
                        placeholder="e.g., Account Number"
                        value={draft.label}
                        onChange={(e) => handleLabelChange(e.target.value)}
                        disabled={isLocked}
                    />
                    <TextField
                        label="Database Column Name"
                        required
                        fullWidth
                        value={draft.name}
                        onChange={(e) => {
                            setNameTouched(true);
                            update({ name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') });
                        }}
                        disabled={!canRename}
                        helperText={canRename
                            ? 'Lowercase letters, numbers and underscores. It cannot be changed after the module is saved.'
                            : 'Saved fields keep their column name.'}
                        InputProps={{ sx: { fontFamily: 'monospace' } }}
                    />
                    <TextField
                        select
                        label="Type"
                        fullWidth
                        value={draft.type}
                        onChange={(e) => handleTypeChange(e.target.value)}
                        disabled={isLocked}
                    >
                        {FIELD_TYPES.map((opt) => (
                            <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                        ))}
                    </TextField>
                    {isRelationship && (
                        <TextField
                            select
                            required
                            label="Related Module"
                            fullWidth
                            value={draft.relatedTable || ''}
                            onChange={(e) => update({ relatedTable: e.target.value })}
                            helperText="Each record of this module can link to one record of the chosen module."
                        >
                            {modules.map((mod) => (
                                <MenuItem key={mod.table_name} value={mod.table_name}>{mod.display_name}</MenuItem>
                            ))}
                        </TextField>
                    )}
                    {isList && (
                        <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                            <TextField
                                select
                                required
                                label="Value List"
                                fullWidth
                                value={valueLists?.some((list) => list.id === draft.listId) ? draft.listId : ''}
                                onChange={(e) => update({ listId: e.target.value })}
                                helperText={valueLists === null
                                    ? 'Loading lists…'
                                    : 'Records store the ID of the picked item and show its value.'}
                            >
                                {(valueLists || []).map((list) => (
                                    <MenuItem key={list.id} value={list.id}>
                                        {list.name}
                                        <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                                            ({list.itemCount} {list.itemCount === 1 ? 'item' : 'items'})
                                        </Typography>
                                    </MenuItem>
                                ))}
                                {valueLists?.length === 0 && <MenuItem disabled value="">No lists yet: create one</MenuItem>}
                            </TextField>
                            <Button
                                variant="outlined"
                                startIcon={<EditIcon />}
                                disabled={!draft.listId}
                                onClick={() => setEditingList({ id: draft.listId })}
                                sx={{ textTransform: 'none', whiteSpace: 'nowrap', mt: 1 }}
                            >
                                Edit list
                            </Button>
                            <Button
                                variant="outlined"
                                startIcon={<AddIcon />}
                                onClick={() => setEditingList({ id: null })}
                                sx={{ textTransform: 'none', whiteSpace: 'nowrap', mt: 1 }}
                            >
                                New list
                            </Button>
                        </Box>
                    )}
                </Box>

                <Divider sx={{ my: 2.5 }} />
                <Typography variant="subtitle2" fontWeight={600} sx={{ mb: 0.5 }}>Options</Typography>

                <FormControlLabel
                    control={<Checkbox checked={!!draft.isRequired} onChange={(e) => handleFlag('isRequired', e.target.checked)} disabled={isLocked} />}
                    label="Required"
                />
                <FormHelperText sx={{ mt: -0.75, mb: 1, ml: 4 }}>Records can't be saved without a value.</FormHelperText>

                <FormControlLabel
                    control={<Checkbox checked={!!draft.isReadOnly} onChange={(e) => handleFlag('isReadOnly', e.target.checked)} />}
                    label="Read-Only"
                />
                <FormHelperText sx={{ mt: -0.75, mb: 1, ml: 4 }}>Shown on records but can't be edited. Can't be combined with Required.</FormHelperText>

                <FormControlLabel
                    control={<Checkbox checked={!!draft.isAudited} onChange={(e) => handleFlag('isAudited', e.target.checked)} disabled={isPassword} />}
                    label="Audit"
                />
                <FormHelperText sx={{ mt: -0.75, ml: 4 }}>
                    {isPassword ? 'Password fields cannot be audited.' : "Every change is logged in the record's audit log."}
                </FormHelperText>
            </DialogContent>
            <DialogActions sx={{ px: 3, py: 1.5 }}>
                {canDelete && !isLocked && (
                    <Button color="error" startIcon={<DeleteIcon />} onClick={() => onDelete(draft)} sx={{ mr: 'auto', textTransform: 'none' }}>
                        Delete field
                    </Button>
                )}
                <Button onClick={onClose} sx={{ textTransform: 'none' }}>Cancel</Button>
                <Button variant="contained" onClick={handleApply} sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Apply
                </Button>
            </DialogActions>

            <ValueListEditorDialog
                open={Boolean(editingList)}
                listId={editingList?.id ?? null}
                onSaved={(list) => {
                    setEditingList(null);
                    update({ listId: list.id });
                    loadValueLists();
                }}
                onClose={() => setEditingList(null)}
            />
        </Dialog>
    );
}
