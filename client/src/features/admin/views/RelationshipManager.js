import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    Alert, Box, Button, Checkbox, Chip, CircularProgress, Divider, FormControl, FormControlLabel,
    InputLabel, ListItemText, MenuItem, OutlinedInput, Paper, Select, Snackbar, Stack, Switch, Typography
} from '@mui/material';
import {
    Add as AddIcon,
    ArrowBack as ArrowBackIcon,
    Delete as DeleteIcon,
    Save as SaveIcon
} from '@mui/icons-material';
import CreateRelationshipDialog from '../components/CreateRelationshipDialog';
import { useDialogs } from '../../../components/ui/dialogs/DialogProvider';
import {
    fetchModuleRelationships, updateRelationshipSubpanels, deleteRelationship
} from '../api/relationshipsApi';

const BASE_PATH = '/admin/modules';

const TYPE_LABELS = {
    one_to_one: 'One to One',
    one_to_many: 'One to Many',
    many_to_many: 'Many to Many'
};

const humanize = (name = '') => name.replace(/_/g, ' ');

// Sentence describing the relationship from the point of view of the module being configured
const describeRelationship = (rel, currentTable) => {
    const { primaryDisplayName: primary, relatedDisplayName: related, type } = rel;
    const isPrimary = rel.primaryTable === currentTable;

    if (type === 'many_to_many') {
        return isPrimary
            ? `Each ${primary} can be linked to many ${related} records, and vice versa.`
            : `Each ${related} can be linked to many ${primary} records, and vice versa.`;
    }
    if (type === 'one_to_one') {
        return isPrimary
            ? `Each ${primary} has at most one ${related}.`
            : `Each ${related} belongs to one ${primary}.`;
    }
    return isPrimary
        ? `Each ${primary} has many ${related} records.`
        : `Each ${related} belongs to one ${primary}.`;
};

const SubpanelSettings = ({ title, description, value, columnOptions, onChange }) => (
    <Box sx={{ p: 2, bgcolor: 'surface.subtle', borderRadius: '8px', border: (theme) => `1px solid ${theme.palette.divider}` }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
            <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700, textTransform: 'capitalize' }}>{title}</Typography>
                <Typography variant="caption" color="text.secondary">{description}</Typography>
            </Box>
            <FormControlLabel
                control={<Switch checked={value.visible} onChange={(e) => onChange({ ...value, visible: e.target.checked })} />}
                label={value.visible ? 'Shown' : 'Hidden'}
                sx={{ mr: 0, flexShrink: 0 }}
            />
        </Box>

        <FormControl fullWidth size="small" sx={{ mt: 2 }} disabled={!value.visible}>
            <InputLabel>Columns</InputLabel>
            <Select
                multiple
                value={value.columns}
                onChange={(e) => onChange({ ...value, columns: e.target.value })}
                input={<OutlinedInput label="Columns" />}
                renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                        {selected.map((name) => (
                            <Chip key={name} label={humanize(name)} size="small" sx={{ textTransform: 'capitalize' }} />
                        ))}
                    </Box>
                )}
            >
                {columnOptions.map((col) => (
                    <MenuItem key={col.name} value={col.name}>
                        <Checkbox size="small" checked={value.columns.includes(col.name)} />
                        <ListItemText
                            primary={humanize(col.name)}
                            secondary={col.type}
                            slotProps={{ primary: { sx: { textTransform: 'capitalize' } } }}
                        />
                    </MenuItem>
                ))}
            </Select>
        </FormControl>
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
            {value.columns.length
                ? 'Columns are shown in the order they were selected. The record ID is always shown.'
                : 'No columns selected: the most descriptive columns are picked automatically.'}
        </Typography>
    </Box>
);

function RelationshipCard({ rel, currentTable, moduleColumns, onSaved, onDeleted, notify }) {
    const [draft, setDraft] = useState(rel.subpanels);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const { confirm } = useDialogs();

    useEffect(() => { setDraft(rel.subpanels); }, [rel.subpanels]);

    const isDirty = JSON.stringify(draft) !== JSON.stringify(rel.subpanels);
    const isLinkField = rel.type !== 'many_to_many';

    // Each subpanel lives on one module and lists the records of the other one
    const sides = Object.keys(rel.subpanels).map((side) => {
        const ownerName = side === 'primary' ? rel.primaryDisplayName : rel.relatedDisplayName;
        const targetTable = side === 'primary' ? rel.relatedTable : rel.primaryTable;
        const targetName = side === 'primary' ? rel.relatedDisplayName : rel.primaryDisplayName;
        return {
            side,
            title: `Subpanel on ${ownerName} records`,
            description: `Lists the related ${targetName} records.`,
            columnOptions: (moduleColumns[targetTable] || []).filter((col) => !(isLinkField && col.name === rel.fkField))
        };
    });

    const handleSave = async () => {
        setSaving(true);
        try {
            await updateRelationshipSubpanels(rel.id, draft);
            notify('Subpanel settings saved.');
            onSaved();
        } catch (err) {
            notify(err.response?.data?.message || 'Failed to save subpanel settings.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        const confirmed = await confirm({
            title: 'Delete this relationship?',
            message: isLinkField
                ? `The link field "${rel.fkField}" will be removed from ${rel.relatedDisplayName}, including all of its stored links. This cannot be undone.`
                : `The join table "${rel.joinTable}" and all links between ${rel.primaryDisplayName} and ${rel.relatedDisplayName} records will be removed. This cannot be undone.`,
            confirmText: 'Delete Relationship',
            tone: 'danger'
        });
        if (!confirmed) return;

        setDeleting(true);
        try {
            await deleteRelationship(rel.id);
            notify('Relationship deleted.');
            onDeleted();
        } catch (err) {
            notify(err.response?.data?.message || 'Failed to delete relationship.', 'error');
            setDeleting(false);
        }
    };

    return (
        <Paper sx={{ p: { xs: 2, sm: 3 }, borderRadius: '12px', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.05)' }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 2, flexWrap: 'wrap' }}>
                <Box sx={{ minWidth: 0 }}>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1, flexWrap: 'wrap' }}>
                        <Chip label={TYPE_LABELS[rel.type] || rel.type} size="small" color="secondary" sx={{ fontWeight: 600 }} />
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, textTransform: 'capitalize' }}>
                            {rel.primaryDisplayName} {rel.type === 'many_to_many' ? '↔' : '→'} {rel.relatedDisplayName}
                        </Typography>
                    </Stack>
                    <Typography variant="body2" color="text.secondary" sx={{ textTransform: 'none' }}>
                        {describeRelationship(rel, currentTable)}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        {isLinkField ? 'Link field: ' : 'Join table: '}
                        <Box component="span" sx={{ fontFamily: 'monospace' }}>
                            {isLinkField ? `${rel.relatedTable}.${rel.fkField}` : rel.joinTable}
                        </Box>
                        {rel.isRequired && ' (required)'}
                    </Typography>
                </Box>
                {rel.isSystem ? (
                    <Chip label="System" size="small" color="primary" variant="outlined" sx={{ flexShrink: 0 }} />
                ) : (
                    <Button
                        color="error"
                        variant="outlined"
                        size="small"
                        startIcon={deleting ? <CircularProgress size={14} color="inherit" /> : <DeleteIcon />}
                        onClick={handleDelete}
                        disabled={deleting}
                        sx={{ textTransform: 'none', flexShrink: 0 }}
                    >
                        Delete
                    </Button>
                )}
            </Box>

            <Divider sx={{ my: 2 }} />

            <Stack spacing={2}>
                {sides.map(({ side, title, description, columnOptions }) => (
                    <SubpanelSettings
                        key={side}
                        title={title}
                        description={description}
                        value={draft[side]}
                        columnOptions={columnOptions}
                        onChange={(next) => setDraft((prev) => ({ ...prev, [side]: next }))}
                    />
                ))}
            </Stack>

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
                {isDirty && (
                    <Button color="inherit" onClick={() => setDraft(rel.subpanels)} sx={{ textTransform: 'none' }}>
                        Discard
                    </Button>
                )}
                <Button
                    variant="contained"
                    startIcon={<SaveIcon />}
                    onClick={handleSave}
                    disabled={!isDirty || saving}
                    sx={{ bgcolor: 'primary.main', '&:hover': { bgcolor: 'primary.dark' }, textTransform: 'none', fontWeight: 600 }}
                >
                    Save Subpanel Settings
                </Button>
            </Box>
        </Paper>
    );
}

// /admin/modules/:tableName/relationships
export default function RelationshipManager({ modulesList, modulesLoaded }) {
    const { tableName } = useParams();
    const navigate = useNavigate();
    const currentModule = modulesList.find((mod) => mod.table_name === tableName);

    const [relationships, setRelationships] = useState([]);
    const [moduleColumns, setModuleColumns] = useState({});
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [createOpen, setCreateOpen] = useState(false);
    const [notification, setNotification] = useState({ open: false, message: '', severity: 'success' });

    const notify = (message, severity = 'success') => setNotification({ open: true, message, severity });

    const loadRelationships = useCallback(async () => {
        setLoadError('');
        try {
            const result = await fetchModuleRelationships(tableName);
            setRelationships(result.relationships);
            setModuleColumns(result.moduleColumns);
        } catch (err) {
            console.error('Failed loading relationships:', err);
            setLoadError(err.response?.data?.message || 'Failed to load relationships.');
        } finally {
            setLoading(false);
        }
    }, [tableName]);

    useEffect(() => { loadRelationships(); }, [loadRelationships]);

    if (!currentModule) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', my: 6 }}>
                {modulesLoaded
                    ? <Typography color="text.secondary">Module "{tableName}" was not found.</Typography>
                    : <CircularProgress />}
            </Box>
        );
    }

    return (
        <Box sx={{ p: 2, maxWidth: 1100, mx: 'auto' }}>
            <Snackbar
                open={notification.open}
                autoHideDuration={4000}
                onClose={() => setNotification((prev) => ({ ...prev, open: false }))}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            >
                <Alert severity={notification.severity} onClose={() => setNotification((prev) => ({ ...prev, open: false }))} sx={{ width: '100%' }}>
                    {notification.message}
                </Alert>
            </Snackbar>

            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 3, gap: 2, flexWrap: 'wrap' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap', minWidth: 0 }}>
                    <Button
                        variant="outlined"
                        color="inherit"
                        startIcon={<ArrowBackIcon />}
                        onClick={() => navigate(BASE_PATH)}
                        sx={{ textTransform: 'none', borderRadius: '6px' }}
                    >
                        Back to Modules
                    </Button>
                    <Box>
                        <Typography variant="h5" sx={{ fontWeight: 'bold' }}>
                            Relationships: {currentModule.display_name}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            Link this module to others and choose how related records appear on its records.
                        </Typography>
                    </Box>
                </Box>
                <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={() => setCreateOpen(true)}
                    sx={{ bgcolor: 'primary.main', '&:hover': { bgcolor: 'primary.dark' }, textTransform: 'none', flexShrink: 0 }}
                >
                    New Relationship
                </Button>
            </Box>

            {loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', my: 6 }}><CircularProgress /></Box>
            ) : loadError ? (
                <Alert severity="error">{loadError}</Alert>
            ) : relationships.length === 0 ? (
                <Paper sx={{ p: 4, textAlign: 'center', borderRadius: '12px' }}>
                    <Typography color="text.secondary">
                        {currentModule.display_name} has no relationships yet. Click "New Relationship" to create one.
                    </Typography>
                </Paper>
            ) : (
                <Stack spacing={2}>
                    {relationships.map((rel) => (
                        <RelationshipCard
                            key={rel.id}
                            rel={rel}
                            currentTable={tableName}
                            moduleColumns={moduleColumns}
                            onSaved={loadRelationships}
                            onDeleted={loadRelationships}
                            notify={notify}
                        />
                    ))}
                </Stack>
            )}

            <CreateRelationshipDialog
                open={createOpen}
                currentModule={currentModule}
                modulesList={modulesList}
                onClose={() => setCreateOpen(false)}
                onCreated={() => {
                    setCreateOpen(false);
                    notify('Relationship created.');
                    loadRelationships();
                }}
            />
        </Box>
    );
}
