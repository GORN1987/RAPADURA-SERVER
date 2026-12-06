import { useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';

/**
 * True on phone-sized screens (narrower than the theme's `sm` breakpoint, 600px).
 * Below this width the app switches to its mobile shell (top bar + slide-out menu),
 * record lists render as cards, and record forms use the module's mobile layout.
 */
export default function useIsMobile() {
    const theme = useTheme();
    // noSsr: read the real width on the first render, so nothing flashes the desktop layout first
    return useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
}
