import React, { useState, useEffect } from 'react';
import {
    Box, Typography, Button, Paper, Table, TableBody,
    TableCell, TableContainer, TableHead, TableRow,
    IconButton, Stack, CircularProgress, Chip, Select,
    MenuItem, FormControl, Dialog, DialogTitle, DialogContent,
    DialogActions, TextField
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import AddDashletModal from './AddDashletModal';
import api from '../../../api'; // Adjust path to your API utility

const ModuleDataDashlet = ({ dashlet, onEdit, onDelete }) => {
    const [allColumns, setAllColumns] = useState([]);
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;
        setLoading(true);

        api.post(`modules/${dashlet.module}/search`, { filters: dashlet.filters || [] })
            .then(res => {
                if (isMounted && res.data && res.data.success) {
                    setAllColumns(res.data.columns || []);
                    setRecords((res.data.rows || []).slice(0, 5));
                }
            })
            .catch(err => console.error(`Error loading dashlet for ${dashlet.module}:`, err))
            .finally(() => { if (isMounted) setLoading(false); });

        return () => { isMounted = false; };
    }, [dashlet.module, JSON.stringify(dashlet.filters)]);

    // Determine displayed columns based on inclusion/exclusion configurations
    const displayColumns = React.useMemo(() => {
        // 1. If explicit excludedColumns exist, filter out those columns from the module schema
        if (dashlet.excludedColumns && dashlet.excludedColumns.length > 0) {
            const excludedSet = new Set(dashlet.excludedColumns);
            return allColumns
                .map(c => c.name)
                .filter(colName => !excludedSet.has(colName));
        }

        // 2. Fall back to the explicitly selected included columns
        return dashlet.selectedColumns || [];
    }, [allColumns, dashlet.selectedColumns, dashlet.excludedColumns]);

    return (
        <Paper 
            variant="outlined" 
            sx={{ 
                height: '100%', 
                display: 'flex', 
                flexDirection: 'column', 
                borderRadius: 2, 
                bgcolor: 'background.paper',
                boxShadow: '0 1px 3px 0 rgba(0, 0, 0, 0.1)'
            }}
        >
            <Box sx={{ 
                p: 1.5, 
                display: 'flex', 
                alignItems: 'center', 
                justifyContent: 'space-between',
                borderBottom: (theme) => `1px solid ${theme.palette.divider}`,
                bgcolor: 'surface.subtle'
            }}>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                    <Box className="drag-handle" sx={{ cursor: 'grab', display: 'flex', color: 'text.secondary' }}>
                        <DragIndicatorIcon />
                    </Box>
                    <Typography fontWeight="700" variant="subtitle1" sx={{ color: 'text.primary' }}>
                        {dashlet.title}
                    </Typography>
                    <Chip label={dashlet.module} size="small" variant="outlined" sx={{ height: 20, fontSize: '0.7rem' }} />
                </Stack>
                <Stack direction="row" spacing={0.5}>
                    <IconButton size="small" color="primary" onClick={() => onEdit(dashlet)}>
                        <EditIcon fontSize="small" />
                    </IconButton>
                    <IconButton size="small" color="error" onClick={() => onDelete(dashlet.id)}>
                        <DeleteIcon fontSize="small" />
                    </IconButton>
                </Stack>
            </Box>

            <Box sx={{ p: 1.5, flexGrow: 1, overflow: 'auto' }}>
                {loading ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={28} /></Box>
                ) : records.length === 0 ? (
                    <Typography color="text.secondary" variant="body2" align="center" sx={{ py: 3 }}>
                        No matching records.
                    </Typography>
                ) : (
                    <TableContainer>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    {displayColumns.map(col => (
                                        <TableCell key={col} sx={{ fontWeight: 700, fontSize: '0.75rem' }}>
                                            {col.toUpperCase()}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {records.map((row, idx) => (
                                    <TableRow key={row.id || idx} hover>
                                        {displayColumns.map(col => (
                                            <TableCell key={col} sx={{ fontSize: '0.8rem' }}>
                                                {String(row[col] ?? '-')}
                                            </TableCell>
                                        ))}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}
            </Box>
        </Paper>
    );
};

export default function DashboardHomeView() {
    const [dashboards, setDashboards] = useState([]);
    const [selectedDashboardId, setSelectedDashboardId] = useState('');
    const [loading, setLoading] = useState(true);

    // Modal States
    const [isDashletModalOpen, setIsDashletModalOpen] = useState(false);
    const [editingDashlet, setEditingDashlet] = useState(null);

    const [isCreateDashboardOpen, setIsCreateDashboardOpen] = useState(false);
    const [newDashboardTitle, setNewDashboardTitle] = useState('');

    useEffect(() => {
        let isMounted = true;

        const loadDashboards = async () => {
            setLoading(true);
            try {
                const res = await api.get('dashboards');
                
                if (isMounted && res.data.success && res.data.dashboards.length > 0) {
                    const fetchedDashboards = res.data.dashboards;
                    setDashboards(fetchedDashboards);

                    // Restore selected dashboard ID from localStorage
                    const savedDashboardId = localStorage.getItem('selectedDashboardId');
                    const exists = fetchedDashboards.some(d => String(d.id) === String(savedDashboardId));

                    if (savedDashboardId && exists) {
                        setSelectedDashboardId(savedDashboardId);
                    } else {
                        // Fallback to first dashboard
                        const defaultId = fetchedDashboards[0].id;
                        setSelectedDashboardId(defaultId);
                        localStorage.setItem('selectedDashboardId', defaultId);
                    }
                }
            } catch (err) {
                if (isMounted) console.error("Failed to load dashboards:", err);
            } finally {
                if (isMounted) setLoading(false);
            }
        };

        loadDashboards();

        return () => {
            isMounted = false;
        };
    }, []);

    // Handle dashboard selection change and persist to localStorage
    const handleDashboardChange = (event) => {
        const id = event.target.value;
        setSelectedDashboardId(id);
        localStorage.setItem('selectedDashboardId', id);
    };

    const currentDashboard = dashboards.find(d => String(d.id) === String(selectedDashboardId));

    const syncCurrentDashboardLayout = (updatedDashlets) => {
        if (!currentDashboard) return;

        setDashboards(prev => prev.map(d => d.id === currentDashboard.id ? { ...d, dashlets: updatedDashlets } : d));

        api.put(`dashboards/${currentDashboard.id}`, { dashlets: updatedDashlets })
            .catch(err => console.error("Failed saving dashboard update:", err));
    };

    const createNewDashboard = async (title) => {
        if (!title) return;
        try {
            const res = await api.post('dashboards', { title, dashlets: [] });
            if (res.data.success) {
                const newDb = { id: res.data.id, title, dashlets: [] };
                setDashboards(prev => [...prev, newDb]);
                setSelectedDashboardId(newDb.id);
                localStorage.setItem('selectedDashboardId', newDb.id);
            }
        } catch (err) {
            console.error("Failed to create dashboard:", err);
        }
    };

    const handleDragEnd = (result) => {
        if (!result.destination || !currentDashboard) return;
        const items = Array.from(currentDashboard.dashlets);
        const [reorderedItem] = items.splice(result.source.index, 1);
        items.splice(result.destination.index, 0, reorderedItem);
        syncCurrentDashboardLayout(items);
    };

    const handleSaveDashlet = (dashletData) => {
        if (!currentDashboard) return;

        const existingIndex = currentDashboard.dashlets.findIndex(d => d.id === dashletData.id);
        let updatedDashlets;

        if (existingIndex > -1) {
            // Update existing dashlet
            updatedDashlets = [...currentDashboard.dashlets];
            updatedDashlets[existingIndex] = dashletData;
        } else {
            // Add new dashlet
            updatedDashlets = [dashletData, ...currentDashboard.dashlets];
        }

        syncCurrentDashboardLayout(updatedDashlets);
        setEditingDashlet(null);
    };

    const handleOpenAddModal = () => {
        setEditingDashlet(null);
        setIsDashletModalOpen(true);
    };

    const handleOpenEditModal = (dashlet) => {
        setEditingDashlet(dashlet);
        setIsDashletModalOpen(true);
    };

    const handleDeleteDashlet = (id) => {
        if (!currentDashboard) return;
        const updated = currentDashboard.dashlets.filter(d => d.id !== id);
        syncCurrentDashboardLayout(updated);
    };

    if (loading) {
        return <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}><CircularProgress /></Box>;
    }

    return (
        <Box sx={{ p: { xs: 0, sm: 2 } }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 2 }}>
                <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap">
                    <FormControl size="small" sx={{ minWidth: 200 }}>
                        <Select
                            value={selectedDashboardId}
                            onChange={handleDashboardChange}
                            sx={{ fontWeight: 700, bgcolor: 'background.paper' }}
                        >
                            {dashboards.map(d => (
                                <MenuItem key={d.id} value={d.id}>{d.title}</MenuItem>
                            ))}
                        </Select>
                    </FormControl>

                    <Button variant="outlined" startIcon={<AddIcon />} onClick={() => setIsCreateDashboardOpen(true)}>
                        New Dashboard
                    </Button>
                </Stack>

                <Button
                    variant="contained"
                    startIcon={<AddIcon />}
                    onClick={handleOpenAddModal}
                    sx={{ fontWeight: 600, bgcolor: 'primary.main', '&:hover': { bgcolor: 'primary.dark' } }}
                >
                    Add Dashlet
                </Button>
            </Box>

            {currentDashboard && (
                <DragDropContext onDragEnd={handleDragEnd}>
                    <Droppable droppableId="dashlets-grid" direction="horizontal">
                        {(provided) => (
                            <Box
                                {...provided.droppableProps}
                                ref={provided.innerRef}
                                sx={{
                                    display: 'grid',
                                    gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)' },
                                    gap: 2.5
                                }}
                            >
                                {currentDashboard.dashlets.map((dashlet, index) => (
                                    <Draggable key={dashlet.id} draggableId={dashlet.id} index={index}>
                                        {(draggableProvided) => (
                                            <Box
                                                ref={draggableProvided.innerRef}
                                                {...draggableProvided.draggableProps}
                                                sx={{ minHeight: 280 }}
                                            >
                                                <div {...draggableProvided.dragHandleProps} style={{ height: '100%' }}>
                                                    <ModuleDataDashlet
                                                        dashlet={dashlet}
                                                        onEdit={handleOpenEditModal}
                                                        onDelete={handleDeleteDashlet}
                                                    />
                                                </div>
                                            </Box>
                                        )}
                                    </Draggable>
                                ))}
                                {provided.placeholder}
                            </Box>
                        )}
                    </Droppable>
                </DragDropContext>
            )}

            {/* Create Dashboard Dialog */}
            <Dialog open={isCreateDashboardOpen} onClose={() => setIsCreateDashboardOpen(false)}>
                <DialogTitle>Create Dashboard</DialogTitle>
                <DialogContent>
                    <TextField
                        autoFocus
                        margin="dense"
                        label="Dashboard Title"
                        fullWidth
                        value={newDashboardTitle}
                        onChange={(e) => setNewDashboardTitle(e.target.value)}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setIsCreateDashboardOpen(false)}>Cancel</Button>
                    <Button 
                        variant="contained" 
                        onClick={() => {
                            createNewDashboard(newDashboardTitle);
                            setNewDashboardTitle('');
                            setIsCreateDashboardOpen(false);
                        }}
                        disabled={!newDashboardTitle}
                    >
                        Create
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Configurator Modal for Adding or Editing Dashlets */}
            <AddDashletModal
                open={isDashletModalOpen}
                onClose={() => setIsDashletModalOpen(false)}
                onSave={handleSaveDashlet}
                initialData={editingDashlet}
            />
        </Box>
    );
}