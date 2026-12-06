// src/features/reports/views/ReportDetailsView.jsx
import React, { useState, useEffect } from 'react';
import { Box, Typography, Paper, Button, CircularProgress, Chip, Stack, Alert } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditIcon from '@mui/icons-material/Edit';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import PrintIcon from '@mui/icons-material/Print';
import { ReportChart, ReportTable } from '../components/ReportResults';
import { buildCsv, csvFilename, downloadCsv } from '../../../utils/csvExport';
import api from '../../../api';

export default function ReportDetailsView({ report, moduleName, onBack, onEdit }) {
    const [result, setResult] = useState({ columns: [], rows: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchReportData = async () => {
            setLoading(true);
            setError('');
            try {
                const response = await api.get(`/reports/${report.id}/execute`);
                setResult({ columns: response.data.columns || [], rows: response.data.rows || [] });
            } catch (err) {
                setError(err?.response?.data?.message || 'Failed to run this report.');
            } finally {
                setLoading(false);
            }
        };

        if (report?.id) fetchReportData();
    }, [report?.id]);

    const config = report.config || {};
    const isAggregate = config.type === 'aggregate';
    const { columns, rows } = result;

    const handleExportCSV = () => {
        if (!rows.length) return;
        downloadCsv(csvFilename(report.name || 'report'), buildCsv(columns, rows));
    };

    return (
        <Box sx={{ p: { xs: 0, sm: 3 } }}>
            <Box
                sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1.5,
                    mb: 2,
                    '@media print': { display: 'none' }
                }}
            >
                <Button startIcon={<ArrowBackIcon />} onClick={onBack}>
                    Back to Reports
                </Button>

                <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap">
                    <Button variant="outlined" startIcon={<EditIcon />} onClick={onEdit}>
                        Edit
                    </Button>
                    <Button
                        variant="outlined"
                        startIcon={<FileDownloadIcon />}
                        onClick={handleExportCSV}
                        disabled={loading || rows.length === 0}
                    >
                        Export CSV
                    </Button>
                    <Button
                        variant="contained"
                        startIcon={<PrintIcon />}
                        onClick={() => window.print()}
                        disabled={loading || rows.length === 0}
                    >
                        Print / Save PDF
                    </Button>
                </Stack>
            </Box>

            <Paper sx={{ p: { xs: 2, sm: 3 }, mb: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5, mb: 3 }}>
                    <Box>
                        <Typography variant="h5" fontWeight="700">{report.name}</Typography>
                        <Typography variant="body2" color="text.secondary">
                            Module: {moduleName}
                            {!loading && !error && ` · ${rows.length} row${rows.length === 1 ? '' : 's'}`}
                        </Typography>
                    </Box>
                    <Chip label={isAggregate ? 'Aggregation' : 'List'} color={isAggregate ? 'secondary' : 'default'} variant="outlined" />
                </Box>

                {loading && (
                    <Box sx={{ display: 'flex', justifyContent: 'center', py: 5 }}>
                        <CircularProgress />
                    </Box>
                )}
                {!loading && error && <Alert severity="error">{error}</Alert>}
                {!loading && !error && (
                    <>
                        {isAggregate && <ReportChart chart={config.chart} columns={columns} rows={rows} />}
                        <ReportTable columns={columns} rows={rows} />
                    </>
                )}
            </Paper>
        </Box>
    );
}
