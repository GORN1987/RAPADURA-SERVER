// src/features/admin/views/TemplateManager.js
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
    Alert, Box, Button, CircularProgress, FormControl, Grid, IconButton, InputLabel, MenuItem, Paper,
    Select, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import SaveIcon from '@mui/icons-material/Save';
import HtmlTemplateEditor from '../components/HtmlTemplateEditor';
import TemplateFieldPicker from '../components/TemplateFieldPicker';
import { deleteTemplate, fetchTemplate, fetchTemplates, saveTemplate, uploadTemplateImage } from '../api/templatesApi';
import { fieldChipHtml, fieldsTableHtml } from '../utils/templateFields';
import { formatDateTime } from '../../dynamic-modules/utils/fieldTypes';
import { useDialogs } from '../../../components/ui/dialogs/DialogProvider';

const BASE_PATH = '/admin/templates';
const ALL_MODULES = '';

function TemplateList({ modules, moduleName }) {
    const navigate = useNavigate();
    const [templates, setTemplates] = useState([]);
    const [loaded, setLoaded] = useState(false);
    const [moduleFilter, setModuleFilter] = useState(ALL_MODULES);
    const dialogs = useDialogs();

    const loadTemplates = async () => {
        try {
            setTemplates(await fetchTemplates());
        } catch (err) {
            console.error('Failed to fetch templates:', err);
        } finally {
            setLoaded(true);
        }
    };

    useEffect(() => { loadTemplates(); }, []);

    const handleDelete = async (template) => {
        const confirmed = await dialogs.confirm({
            title: 'Delete template?',
            message: `"${template.name}" will be removed from every record's Actions menu. This cannot be undone.`,
            confirmText: 'Delete',
            tone: 'danger'
        });
        if (!confirmed) return;
        try {
            await deleteTemplate(template.id);
            dialogs.notify('Template deleted.');
            loadTemplates();
        } catch (err) {
            dialogs.alert({ title: "Couldn't delete the template", message: err.response?.data?.message || 'Failed to delete the template.', tone: 'error' });
        }
    };

    const visible = moduleFilter === ALL_MODULES ? templates : templates.filter((t) => t.module_name === moduleFilter);

    return (
        <Box sx={{ p: { xs: 0, sm: 3 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3, flexWrap: 'wrap' }}>
                <Box>
                    <Typography variant="h5" fontWeight="700">Record Templates</Typography>
                    <Typography variant="body2" color="text.secondary">
                        HTML documents filled with a record's values, available from the Actions menu of the module's records.
                    </Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                    <FormControl size="small" sx={{ minWidth: 200 }}>
                        <InputLabel>Module</InputLabel>
                        <Select value={moduleFilter} label="Module" onChange={(e) => setModuleFilter(e.target.value)}>
                            <MenuItem value={ALL_MODULES}>All modules</MenuItem>
                            {modules.map((m) => (
                                <MenuItem key={m.table_name} value={m.table_name}>{m.display_name}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>
                    <Button variant="contained" startIcon={<AddIcon />} onClick={() => navigate(`${BASE_PATH}/new`)}>
                        Create Template
                    </Button>
                </Box>
            </Box>

            <Paper sx={{ width: '100%', overflowX: 'auto' }}>
                <Table>
                    <TableHead>
                        <TableRow sx={{ bgcolor: 'surface.subtle' }}>
                            <TableCell><strong>Template Name</strong></TableCell>
                            <TableCell><strong>Module</strong></TableCell>
                            <TableCell><strong>Last Modified</strong></TableCell>
                            <TableCell align="right"><strong>Actions</strong></TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {visible.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={4} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                                    {loaded ? 'No templates found. Click "Create Template" to add one.' : <CircularProgress size={24} />}
                                </TableCell>
                            </TableRow>
                        ) : (
                            visible.map((template) => (
                                <TableRow key={template.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`${BASE_PATH}/${template.id}`)}>
                                    <TableCell>{template.name}</TableCell>
                                    <TableCell>{moduleName(template.module_name)}</TableCell>
                                    <TableCell>{formatDateTime(template.date_modified)}</TableCell>
                                    <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                                        <IconButton color="primary" onClick={() => navigate(`${BASE_PATH}/${template.id}`)} title="Edit Template">
                                            <EditIcon fontSize="small" />
                                        </IconButton>
                                        <IconButton color="error" onClick={() => handleDelete(template)} title="Delete Template">
                                            <DeleteIcon fontSize="small" />
                                        </IconButton>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </Paper>
        </Box>
    );
}

function TemplateEditorView({ templateId, modules }) {
    const navigate = useNavigate();
    const editorRef = useRef(null);
    const isNew = !templateId;

    const [name, setName] = useState('');
    const [moduleName, setModuleName] = useState('');
    const [body, setBody] = useState('');
    const [loading, setLoading] = useState(!isNew);
    const [notFound, setNotFound] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [savedModuleName, setSavedModuleName] = useState('');

    useEffect(() => {
        if (isNew) return;
        fetchTemplate(templateId)
            .then((template) => {
                if (!template) return setNotFound(true);
                setName(template.name);
                setModuleName(template.module_name);
                setSavedModuleName(template.module_name);
                setBody(template.body);
            })
            .catch((err) => {
                if (err.response?.status === 404) setNotFound(true);
                else setError(err.response?.data?.message || 'Failed to load the template.');
            })
            .finally(() => setLoading(false));
    }, [templateId, isNew]);

    const handleSave = async () => {
        if (!name.trim()) return setError('Enter a template name.');
        if (!moduleName) return setError('Select the module the template belongs to.');

        setSaving(true);
        setError('');
        try {
            await saveTemplate(templateId, { name: name.trim(), module_name: moduleName, body });
            navigate(BASE_PATH);
        } catch (err) {
            setError(err.response?.status === 413
                ? 'The template is too large to save. Use smaller or linked images.'
                : err.response?.data?.message || 'Failed to save the template.');
        } finally {
            setSaving(false);
        }
    };

    const insertField = (field) => editorRef.current?.insertHtml(`${fieldChipHtml(field)}&nbsp;`, `{{${field.token}}}`);
    const insertAllFields = (fields) => editorRef.current?.insertHtml(fieldsTableHtml(fields));

    if (loading || notFound) {
        return (
            <Box sx={{ p: { xs: 0, sm: 3 } }}>
                <Button startIcon={<ArrowBackIcon />} onClick={() => navigate(BASE_PATH)} sx={{ mb: 2 }}>Back to Templates</Button>
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
                    {notFound ? <Typography color="text.secondary">Template "{templateId}" was not found.</Typography> : <CircularProgress />}
                </Box>
            </Box>
        );
    }

    const moduleChanged = !isNew && moduleName !== savedModuleName && body.trim() !== '';

    return (
        <Box sx={{ p: { xs: 0, sm: 3 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, gap: 2, flexWrap: 'wrap' }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <IconButton onClick={() => navigate(BASE_PATH)} aria-label="Back to templates"><ArrowBackIcon /></IconButton>
                    <Typography variant="h5" fontWeight="700">{isNew ? 'New Template' : 'Edit Template'}</Typography>
                </Box>
                <Box sx={{ display: 'flex', gap: 1 }}>
                    <Button color="inherit" onClick={() => navigate(BASE_PATH)} sx={{ textTransform: 'none' }}>Cancel</Button>
                    <Button
                        variant="contained"
                        startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                        onClick={handleSave}
                        disabled={saving}
                        sx={{ textTransform: 'none', fontWeight: 600 }}
                    >
                        Save Template
                    </Button>
                </Box>
            </Box>

            {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>{error}</Alert>}

            <Paper sx={{ p: 2, mb: 2, display: 'flex', gap: 2, flexWrap: 'wrap' }}>
                <TextField
                    label="Template Name"
                    size="small"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    sx={{ flex: 2, minWidth: 240 }}
                    slotProps={{ htmlInput: { maxLength: 255 } }}
                />
                <FormControl size="small" required sx={{ flex: 1, minWidth: 220 }}>
                    <InputLabel>Module</InputLabel>
                    <Select value={moduleName} label="Module" onChange={(e) => setModuleName(e.target.value)}>
                        {modules.map((m) => (
                            <MenuItem key={m.table_name} value={m.table_name}>{m.display_name}</MenuItem>
                        ))}
                    </Select>
                </FormControl>
            </Paper>

            {moduleChanged && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                    Fields already in the template belong to the previous module and may stay empty for this module's records.
                </Alert>
            )}

            <Grid container spacing={2}>
                <Grid size={{ xs: 12, md: 8, lg: 9 }}>
                    <HtmlTemplateEditor ref={editorRef} value={body} onChange={setBody} onUploadImage={uploadTemplateImage} />
                </Grid>
                <Grid size={{ xs: 12, md: 4, lg: 3 }}>
                    <Paper sx={{ p: 2, position: { md: 'sticky' }, top: { md: 16 }, maxHeight: { md: 'calc(100vh - 120px)' }, display: 'flex', flexDirection: 'column' }}>
                        <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1 }}>Fields</Typography>
                        <TemplateFieldPicker tableName={moduleName} onInsert={insertField} onInsertAll={insertAllFields} />
                    </Paper>
                </Grid>
            </Grid>
        </Box>
    );
}

export default function TemplateManager({ dynamicModules = [] }) {
    const { '*': subPath = '' } = useParams();
    const segment = subPath.split('/')[0];

    const moduleName = (tableName) =>
        dynamicModules.find((m) => m.table_name === tableName)?.display_name || tableName;

    if (!segment) return <TemplateList modules={dynamicModules} moduleName={moduleName} />;

    return (
        <TemplateEditorView
            // Remount per route so the editor starts from the right template
            key={segment}
            templateId={segment === 'new' ? null : segment}
            modules={dynamicModules}
        />
    );
}
