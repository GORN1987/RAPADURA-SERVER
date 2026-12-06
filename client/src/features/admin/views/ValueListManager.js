// src/features/admin/views/ValueListManager.js
import React, { useEffect, useState } from 'react';
import {
    Box, Button, CircularProgress, IconButton, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import EditIcon from '@mui/icons-material/Edit';
import ValueListEditorDialog from '../components/ValueListEditorDialog';
import { deleteValueList, fetchValueLists } from '../api/valueListsApi';
import { formatDateTime } from '../../dynamic-modules/utils/fieldTypes';
import { useDialogs } from '../../../components/ui/dialogs/DialogProvider';

// Admin page of the value lists offered by LIST fields
export default function ValueListManager() {
    const [lists, setLists] = useState([]);
    const [loaded, setLoaded] = useState(false);
    // List open in the editor: { id } (id null = new list)
    const [editing, setEditing] = useState(null);
    const dialogs = useDialogs();

    const loadLists = async () => {
        try {
            setLists(await fetchValueLists());
        } catch (err) {
            console.error('Failed to fetch value lists:', err);
        } finally {
            setLoaded(true);
        }
    };

    useEffect(() => { loadLists(); }, []);

    const handleDelete = async (list) => {
        const confirmed = await dialogs.confirm({
            title: 'Delete list?',
            message: `The list "${list.name}" and its ${list.itemCount} item(s) will be deleted. This cannot be undone.`,
            confirmText: 'Delete',
            tone: 'danger'
        });
        if (!confirmed) return;
        try {
            await deleteValueList(list.id);
            dialogs.notify('List deleted.');
            loadLists();
        } catch (err) {
            dialogs.alert({ title: "Couldn't delete the list", message: err.response?.data?.message || 'Failed to delete the list.', tone: 'error' });
        }
    };

    return (
        <Box sx={{ p: { xs: 0, sm: 3 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 3, flexWrap: 'wrap' }}>
                <Box>
                    <Typography variant="h5" fontWeight="700">List Values</Typography>
                    <Typography variant="body2" color="text.secondary">
                        Sets of ID → value items picked from by List fields. Choose a list in a field's settings in the Module Builder.
                    </Typography>
                </Box>
                <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({ id: null })}>
                    Create List
                </Button>
            </Box>

            <Paper sx={{ width: '100%', overflowX: 'auto' }}>
                <Table>
                    <TableHead>
                        <TableRow sx={{ bgcolor: 'surface.subtle' }}>
                            <TableCell><strong>List Name</strong></TableCell>
                            <TableCell><strong>Items</strong></TableCell>
                            <TableCell><strong>Used By</strong></TableCell>
                            <TableCell><strong>Last Modified</strong></TableCell>
                            <TableCell align="right"><strong>Actions</strong></TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {lists.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={5} align="center" sx={{ py: 3, color: 'text.secondary' }}>
                                    {loaded ? 'No lists yet. Click "Create List" to add one.' : <CircularProgress size={24} />}
                                </TableCell>
                            </TableRow>
                        ) : (
                            lists.map((list) => (
                                <TableRow key={list.id} hover sx={{ cursor: 'pointer' }} onClick={() => setEditing({ id: list.id })}>
                                    <TableCell>
                                        {list.name}
                                        {list.description && <Typography variant="caption" color="text.secondary" display="block">{list.description}</Typography>}
                                    </TableCell>
                                    <TableCell>{list.itemCount}</TableCell>
                                    <TableCell>
                                        {list.usedBy.length
                                            ? list.usedBy.map((use) => `${use.moduleName || use.module} › ${use.field}`).join(', ')
                                            : <Typography variant="body2" color="text.disabled">Not used</Typography>}
                                    </TableCell>
                                    <TableCell>{formatDateTime(list.date_modified)}</TableCell>
                                    <TableCell align="right" onClick={(e) => e.stopPropagation()}>
                                        <IconButton color="primary" onClick={() => setEditing({ id: list.id })} title="Edit List">
                                            <EditIcon fontSize="small" />
                                        </IconButton>
                                        <IconButton
                                            color="error"
                                            onClick={() => handleDelete(list)}
                                            disabled={list.usedBy.length > 0}
                                            title={list.usedBy.length ? 'Used by a field: change that field first' : 'Delete List'}
                                        >
                                            <DeleteIcon fontSize="small" />
                                        </IconButton>
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </Paper>

            <ValueListEditorDialog
                open={Boolean(editing)}
                listId={editing?.id ?? null}
                onSaved={() => { setEditing(null); loadLists(); }}
                onClose={() => setEditing(null)}
            />
        </Box>
    );
}
