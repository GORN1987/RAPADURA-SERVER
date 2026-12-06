import React from 'react';
import { Box, Tab, Tabs } from '@mui/material';

/**
 * Renders the layout tabs and their percentage-width columns.
 * Each field is rendered through the `renderField` callback; programmatic tabs through `renderCustomTab`.
 */
export default function RecordLayoutGrid({ tabs, activeTab, onTabChange, renderField, renderCustomTab }) {
    const currentTab = tabs[activeTab];
    const isCustomTab = Boolean(currentTab?.isProgrammatic);

    return (
        <Box sx={{ width: '100%', flex: 1, display: 'flex', flexDirection: 'column' }}>
            {tabs.length > 1 && (
                <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
                    <Tabs value={activeTab} onChange={(e, val) => onTabChange(val)}>
                        {tabs.map((tab, idx) => (
                            <Tab key={tab.id} label={tab.title} value={idx} sx={{ textTransform: 'none', fontWeight: 600 }} />
                        ))}
                    </Tabs>
                </Box>
            )}

            {isCustomTab && renderCustomTab?.(currentTab)}

            {currentTab && !isCustomTab && (
                <Box
                    sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        width: '100%',
                        mx: -1, // Horizontal gutter offset
                        alignItems: 'stretch'
                    }}
                >
                    {currentTab.columns.map((colConfig, cIdx) => (
                        <Box
                            key={`col_${cIdx}`}
                            sx={{
                                flexBasis: { xs: '100%', sm: colConfig.width },
                                maxWidth: { xs: '100%', sm: colConfig.width },
                                flexGrow: 1,
                                px: 1, // Column padding
                                boxSizing: 'border-box',
                                display: 'flex',
                                flexDirection: 'column'
                            }}
                        >
                            {colConfig.fields.map((field) => renderField(field))}
                        </Box>
                    ))}
                </Box>
            )}
        </Box>
    );
}
