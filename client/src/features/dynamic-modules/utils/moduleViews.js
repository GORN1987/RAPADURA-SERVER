// Custom view components that layouts can show as "programmatic" tabs,
// found in src/features/modules/{moduleName}/views/
let viewsContext;
try {
    viewsContext = require.context('../../modules', true, /\/views\/[^/]+\.(js|jsx|tsx)$/);
} catch (e) {
    console.warn('Views directory context scanning failed:', e);
}

const getViewName = (key) => key.split('/').pop().replace(/\.(js|jsx|tsx)$/, '');

export const getAvailableViewsForModule = (moduleName) => {
    if (!viewsContext || !moduleName) return [];
    const pathSearch = `/${moduleName}/views/`;
    return viewsContext
        .keys()
        .filter((key) => key.includes(pathSearch))
        .map(getViewName);
};

// The component named `viewName` from the module's views folder, or null
export const getModuleViewComponent = (moduleName, viewName) => {
    if (!viewsContext || !moduleName || !viewName) return null;
    const pathSearch = `/${moduleName}/views/`;
    const key = viewsContext.keys().find((k) => k.includes(pathSearch) && getViewName(k) === viewName);
    return key ? viewsContext(key).default || null : null;
};
