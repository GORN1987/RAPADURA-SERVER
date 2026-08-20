// middlewares/authorizeModule.js

/**
 * Middleware to check granular permissions or admin status.
 * @param {string} action - 'read', 'create', 'update', 'delete', or 'admin'
 */
const checkPermission = (action = 'read') => {
    return (req, res, next) => {
        try {
            const user = req.user;

            if (!user) {
                return res.status(401).json({ success: false, message: 'Unauthorized: User missing from request context.' });
            }

            // 1. Admin Flag Check
            const isAdmin = Boolean(user.is_admin || user.isAdmin || user.role === 'admin');

            // If user is admin, bypass all granular checks
            if (isAdmin) {
                return next();
            }

            // 2. Strict Admin-Only Guard
            if (action === 'admin') {
                return res.status(403).json({ 
                    success: false, 
                    message: 'Forbidden: Admin privileges required to perform this action.' 
                });
            }

            // 3. Resolve Target Table / Module Name
            const tableName = (req.params.tableName || req.body.tableName || '').toLowerCase();

            if (!tableName) {
                return res.status(400).json({ success: false, message: 'Bad Request: Module target name unresolved.' });
            }

            // 4. Check Granular Module Permissions
            const userPermissions = user.permissions || []; // Expected Array: ['users:read', 'invoices:delete', ...]
            const requiredPermission = `${tableName}:${action}`;
            const managePermission = `${tableName}:manage`;

            const hasAccess = userPermissions.some(p => p === requiredPermission || p === managePermission || p === '*');

            if (!hasAccess) {
                return res.status(403).json({
                    success: false,
                    message: `Forbidden: You lack '${action}' permission for the '${tableName}' module.`
                });
            }

            next();
        } catch (error) {
            console.error('Authorization Middleware Error:', error);
            return res.status(500).json({ success: false, message: 'Internal Authorization Error' });
        }
    };
};

/**
 * Express middleware helper dedicated to strictly guarding Admin-Only routes.
 */
const requireAdmin = (req, res, next) => {
    const isAdmin = Boolean(req.user?.is_admin || req.user?.isAdmin || req.user?.role === 'admin');
    
    if (!isAdmin) {
        return res.status(403).json({ 
            success: false, 
            message: 'Access denied: Admin privileges required.' 
        });
    }
    
    next();
};

module.exports = { checkPermission, requireAdmin };