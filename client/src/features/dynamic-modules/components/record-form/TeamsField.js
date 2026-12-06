import React, { useEffect, useState } from 'react';
import { Autocomplete, Chip, TextField } from '@mui/material';
import GroupsIcon from '@mui/icons-material/Groups';
import { fetchTeamOptions } from '../../api/moduleRecordsApi';
import { getFieldLabel } from '../../utils/fieldTypes';

/**
 * Multi-select of the teams allowed to see a record. Leaving it empty assigns the Global team on save.
 * `compact` drops the visible label and hints so the control fits in a table cell.
 */
export default function TeamsField({ col, value, error, onChange, compact = false }) {
    const [options, setOptions] = useState([]);
    const [loading, setLoading] = useState(true);
    const selected = Array.isArray(value) ? value : [];
    const label = getFieldLabel(col);

    useEffect(() => {
        let active = true;
        fetchTeamOptions()
            .then((teams) => { if (active) setOptions(teams); })
            .catch((err) => console.error('Failed loading teams:', err))
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    return (
        <Autocomplete
            multiple
            size="small"
            fullWidth
            loading={loading}
            options={options}
            value={selected}
            getOptionLabel={(team) => team?.name ?? `#${team?.id}`}
            isOptionEqualToValue={(option, val) => String(option.id) === String(val.id)}
            onChange={(e, teams) => onChange(teams.map(({ id, name }) => ({ id, name })), { touch: true })}
            onClick={(e) => e.stopPropagation()}
            renderValue={(teams, getItemProps) => teams.map((team, index) => {
                const { key, ...itemProps } = getItemProps({ index });
                return <Chip key={key} size="small" icon={<GroupsIcon />} label={team.name} {...itemProps} />;
            })}
            renderInput={(params) => (
                <TextField
                    {...params}
                    label={compact ? undefined : label}
                    placeholder={selected.length ? '' : 'Global'}
                    error={Boolean(error)}
                    helperText={error || (compact ? '' : 'Only members of these teams can see this record. Empty = Global.')}
                    slotProps={{
                        ...params.slotProps,
                        htmlInput: { ...params.slotProps.htmlInput, 'aria-label': label }
                    }}
                />
            )}
        />
    );
}
