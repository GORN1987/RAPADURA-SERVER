import React from 'react';
import { Link } from 'react-router-dom';
import { Avatar, Box, Tooltip } from '@mui/material';
import { getRecordPath } from '../../features/dynamic-modules/utils/fieldTypes';

const getUserName = (user) => {
    const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ');
    return user?.display_name || user?.name || fullName || user?.email || 'User';
};

const getInitials = (name) => name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

/**
 * Signed-in user's photo (Google profile picture when available, initials otherwise),
 * linking to their user record.
 */
function UserAvatarLink({ user }) {
    if (!user) return null;

    const name = getUserName(user);
    const content = (
        <Avatar
            src={user.profile_picture || undefined}
            alt={name}
            // Google photo URLs reject requests that carry a referrer from other sites
            slotProps={{ img: { referrerPolicy: 'no-referrer' } }}
            sx={{ width: 36, height: 36, bgcolor: 'primary.main', fontSize: '0.9rem' }}
        >
            {getInitials(name)}
        </Avatar>
    );

    // The built-in system admin login has no user record to open
    if (!user.id) {
        return <Tooltip title={name}>{content}</Tooltip>;
    }

    return (
        <Tooltip title={`${name} · View my profile`}>
            <Box
                component={Link}
                to={getRecordPath('users', user.id)}
                aria-label={`View profile of ${name}`}
                sx={{ display: 'inline-flex', borderRadius: '50%', p: 0.5, '&:hover': { bgcolor: 'action.hover' } }}
            >
                {content}
            </Box>
        </Tooltip>
    );
}

export default UserAvatarLink;
