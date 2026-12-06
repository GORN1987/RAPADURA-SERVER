// Coordinates animations when one record drawer replaces another (opening a related record, or going back to
// the previous one). The drawer that mounts next reads the pending transition: the shell is already on screen,
// so only the record panel animates.

let openDrawers = 0;
let pendingTransition = null; // 'push' | 'pop' | null

// Call from an effect while a drawer is mounted; returns the cleanup
export const registerOpenDrawer = () => {
    openDrawers += 1;
    return () => { openDrawers -= 1; };
};

export const isDrawerOpen = () => openDrawers > 0;

export const setDrawerTransition = (type) => {
    pendingTransition = isDrawerOpen() ? type : null;
};

export const peekDrawerTransition = () => pendingTransition;

export const clearDrawerTransition = () => {
    pendingTransition = null;
};

export const prefersReducedMotion = () => (
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
);
