import React, { useState } from 'react';
import { Alert, Box, Paper, Typography } from '@mui/material';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useThemeMode } from '../../../../theme/ThemeModeProvider';
import { useCurrentUser } from '../../../auth/CurrentUserContext';
import api from '../../../../api';

const THEME_OPTIONS = [
    {
        mode: 'dark',
        label: 'Dark',
        description: 'Dark navigation and pages. Easier on the eyes in low light.',
        Icon: DarkModeIcon,
        preview: { nav: '#111827', page: '#0f172a', card: '#1e293b', line: '#334155' }
    },
    {
        mode: 'light',
        label: 'Light',
        description: 'Light navigation and pages.',
        Icon: LightModeIcon,
        preview: { nav: '#ffffff', page: '#f9fafb', card: '#ffffff', line: '#e2e8f0' }
    }
];

// Small picture of the app in a theme: navigation bar on the left, a card on the page
const ThemePreview = ({ colors }) => (
    <Box sx={{ display: 'flex', height: 72, borderRadius: '6px', overflow: 'hidden', border: 1, borderColor: 'divider' }}>
        <Box sx={{ width: '24%', bgcolor: colors.nav, borderRight: `1px solid ${colors.line}` }} />
        <Box sx={{ flex: 1, bgcolor: colors.page, p: 1 }}>
            <Box sx={{ height: '100%', bgcolor: colors.card, border: `1px solid ${colors.line}`, borderRadius: '4px', p: 0.75 }}>
                <Box sx={{ height: 6, width: '60%', bgcolor: '#0284c7', borderRadius: 1, mb: 0.75 }} />
                <Box sx={{ height: 4, width: '80%', bgcolor: colors.line, borderRadius: 1, mb: 0.5 }} />
                <Box sx={{ height: 4, width: '45%', bgcolor: colors.line, borderRadius: 1 }} />
            </Box>
        </Box>
    </Box>
);

const getUserName = (user) => user?.display_name || user?.email || (user?.id ? `user #${user.id}` : 'another account');

/**
 * "Preferences" tab of a user record: the colour theme of the app.
 * Users change their own theme (applied straight away). Admins can also set another user's theme,
 * which is saved for that user without changing the admin's own screen. Everyone else sees it read-only.
 */
export default function UserPreferences({ record, recordId }) {
    const currentUser = useCurrentUser();
    const { mode, saveMode } = useThemeMode();
    const [error, setError] = useState('');
    const [saving, setSaving] = useState(false);
    const [savedOtherMode, setSavedOtherMode] = useState(null);

    const isOwnProfile = currentUser?.id !== undefined && currentUser?.id !== null && String(currentUser.id) === String(recordId);
    const isAdmin = Boolean(currentUser?.is_admin);
    const canChange = isOwnProfile || isAdmin;
    const selectedMode = isOwnProfile ? mode : (savedOtherMode || record?.theme_mode || 'dark');

    const handleSelect = async (nextMode) => {
        if (!canChange || saving || nextMode === selectedMode) return;
        setError('');
        setSaving(true);
        try {
            if (isOwnProfile) {
                await saveMode(nextMode);
            } else {
                await api.put('/auth/preferences', { themeMode: nextMode, userId: recordId });
                setSavedOtherMode(nextMode);
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Could not save the theme. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    const recordName = getUserName(record);

    return (
        <Box sx={{ maxWidth: 640 }}>
            <Typography variant="subtitle1" fontWeight={600}>Colour theme</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                {isOwnProfile
                    ? 'Choose how Rapadura CRM looks for you. The change applies straight away and is saved to your profile.'
                    : `Theme used by ${recordName}.`}
            </Typography>

            {!isOwnProfile && (
                <Alert severity="info" sx={{ mb: 2 }}>
                    You are signed in as <strong>{getUserName(currentUser)}</strong>, so this is someone else's profile.{' '}
                    {isAdmin
                        ? `As an admin you can set ${recordName}'s theme; it won't change your own screen. To change your own theme, open your profile from your photo at the top right.`
                        : 'Only they (or an admin) can change it. To change your own theme, open your profile from your photo at the top right.'}
                </Alert>
            )}

            {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

            <Box role="radiogroup" aria-label="Colour theme" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
                {THEME_OPTIONS.map(({ mode: optionMode, label, description, Icon, preview }) => {
                    const isSelected = selectedMode === optionMode;
                    return (
                        <Paper
                            key={optionMode}
                            variant="outlined"
                            role="radio"
                            aria-checked={isSelected}
                            aria-disabled={!canChange}
                            tabIndex={canChange ? 0 : -1}
                            onClick={() => handleSelect(optionMode)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleSelect(optionMode);
                                }
                            }}
                            sx={{
                                p: 1.5,
                                borderRadius: '10px',
                                borderWidth: 2,
                                borderColor: isSelected ? 'primary.main' : 'divider',
                                cursor: canChange ? 'pointer' : 'default',
                                opacity: !canChange && !isSelected ? 0.55 : 1,
                                '&:hover': canChange && !isSelected ? { borderColor: 'text.secondary' } : {},
                                '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 }
                            }}
                        >
                            <ThemePreview colors={preview} />
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mt: 1.25 }}>
                                <Icon fontSize="small" sx={{ color: 'text.secondary' }} />
                                <Typography fontWeight={600} sx={{ flex: 1 }}>{label}</Typography>
                                {isSelected && <CheckCircleIcon fontSize="small" color="primary" />}
                            </Box>
                            <Typography variant="caption" color="text.secondary">{description}</Typography>
                        </Paper>
                    );
                })}
            </Box>
        </Box>
    );
}
