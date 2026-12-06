// Shared vocabulary of the report builder: mirrors server/services/reportService.js

export const BASE_SOURCE = 'base';

export const REPORT_TYPES = [
    { value: 'list', label: 'List', description: 'One row per record with the columns you choose.' },
    { value: 'aggregate', label: 'Aggregation', description: 'Group records and compute totals such as count, sum or average.' }
];

export const CHART_TYPES = [
    { value: 'none', label: 'No chart' },
    { value: 'bar', label: 'Bar chart' },
    { value: 'line', label: 'Line chart' },
    { value: 'pie', label: 'Pie chart' }
];

export const AGGREGATION_LABELS = {
    GROUP: 'Group by',
    GROUP_DAY: 'Group by day',
    GROUP_MONTH: 'Group by month',
    GROUP_YEAR: 'Group by year',
    COUNT: 'Count',
    COUNT_DISTINCT: 'Count distinct',
    SUM: 'Sum',
    AVG: 'Average',
    MIN: 'Minimum',
    MAX: 'Maximum'
};

export const OPERATOR_LABELS = {
    equals: 'equals',
    not_equals: 'does not equal',
    contains: 'contains',
    not_contains: 'does not contain',
    starts_with: 'starts with',
    ends_with: 'ends with',
    greater_than: 'greater than',
    greater_or_equal: 'greater than or equal to',
    less_than: 'less than',
    less_or_equal: 'less than or equal to',
    is_empty: 'is empty',
    is_not_empty: 'is not empty',
    is_true: 'is true',
    is_false: 'is false'
};

// Date fields read better with before / after wording
const DATE_OPERATOR_LABELS = {
    equals: 'is on',
    not_equals: 'is not on',
    greater_than: 'is after',
    greater_or_equal: 'is on or after',
    less_than: 'is before',
    less_or_equal: 'is on or before'
};

export const VALUELESS_OPERATORS = ['is_empty', 'is_not_empty', 'is_true', 'is_false'];

export const isGrouping = (aggregate) => String(aggregate || '').startsWith('GROUP');

export const operatorLabel = (operator, kind) =>
    (kind === 'date' && DATE_OPERATOR_LABELS[operator]) || OPERATOR_LABELS[operator] || operator;

export const MAX_FILTER_DEPTH = 5;

export const emptyFilterGroup = (logic = 'AND') => ({ type: 'group', logic, children: [] });

// Older reports store a flat list of conditions, which all had to match
export const toFilterGroup = (filters) => {
    if (Array.isArray(filters)) {
        return { type: 'group', logic: 'AND', children: filters.map((f) => ({ type: 'condition', ...f })) };
    }
    return filters?.type === 'group' ? filters : emptyFilterGroup();
};

export const collectConditions = (node) => {
    if (!node) return [];
    if (node.type !== 'group') return [node];
    return node.children.flatMap(collectConditions);
};

// Drops groups left without conditions
export const pruneFilterGroup = (group) => ({
    ...group,
    children: group.children
        .map((child) => (child.type === 'group' ? pruneFilterGroup(child) : child))
        .filter((child) => child.type !== 'group' || child.children.length > 0)
});

export const emptyDefinition = () => ({
    name: '',
    type: 'list',
    module: '',
    columns: [],
    filters: emptyFilterGroup(),
    chart: 'none'
});

/**
 * Field sources of a report: the module itself, then each relationship one hop away.
 */
export const buildSources = (schema) => {
    if (!schema?.module) return [];
    return [
        {
            key: BASE_SOURCE,
            label: schema.module.displayName,
            description: 'Fields of this module',
            fields: schema.module.fields
        },
        ...schema.links.map((link) => ({
            key: link.key,
            label: link.label,
            description: link.cardinality === 'many' ? `${link.description} · may return several rows` : link.description,
            fields: link.fields
        }))
    ];
};

export const findField = (sources, sourceKey, fieldName) => {
    const source = sources.find((s) => s.key === sourceKey);
    const field = source?.fields.find((f) => f.name === fieldName);
    return { source, field };
};

export const fieldLabel = (sources, sourceKey, fieldName) => {
    const { source, field } = findField(sources, sourceKey, fieldName);
    const name = field?.label || fieldName;
    if (!source) return name;
    return sourceKey === BASE_SOURCE ? name : `${source.label} › ${name}`;
};

// Keeps the columns valid when the report type changes
export const adaptColumnsToType = (columns, type) => {
    if (type === 'aggregate') {
        return columns.map((col) => ({ ...col, aggregate: col.aggregate || 'GROUP' }));
    }
    const seen = new Set();
    return columns
        .map(({ aggregate, ...col }) => col)
        .filter((col) => {
            const key = `${col.source}.${col.field}`;
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
};

export const formatCellValue = (value, column) => {
    if (value === null || value === undefined || value === '') return '—';
    const isMeasure = column?.role === 'measure';
    if (!isMeasure && column?.kind === 'boolean') return Number(value) ? 'Yes' : 'No';
    if (!isMeasure && column?.kind === 'date' && column?.aggregate !== 'GROUP_DAY'
        && column?.aggregate !== 'GROUP_MONTH' && column?.aggregate !== 'GROUP_YEAR') {
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString();
    }
    if (isMeasure && column?.aggregate === 'AVG') {
        const num = Number(value);
        return Number.isNaN(num) ? String(value) : num.toLocaleString(undefined, { maximumFractionDigits: 2 });
    }
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
};
