const moduleService = require('../services/moduleService');
const permissionService = require('../services/permissionService'); 
const { executeQuery } = require('../db'); // Ensure correct db path

class ModuleController {

    /**
     * Helper to fetch user permissions and format them into 'module:action' strings
     * Maps DB flags: can_view -> read, can_create -> create, can_edit -> update, can_delete -> delete
     */
    async getUserPermissions(userId) {
        try {
            const query = `
                SELECT module_name, can_view, can_create, can_edit, can_delete 
                FROM user_permissions 
                WHERE user_id = ?
            `;
            const rows = await executeQuery(query, [userId]);
            const permissions = [];
            
            for (const row of rows) {
                const moduleName = row.module_name.toLowerCase();

                if (row.can_view)   permissions.push(`${moduleName}:read`);
                if (row.can_create) permissions.push(`${moduleName}:create`);
                if (row.can_edit)   permissions.push(`${moduleName}:update`);
                if (row.can_delete) permissions.push(`${moduleName}:delete`);
            }

            return permissions;
        } catch (err) {
            console.error('Error fetching user permissions:', err);
            return [];
        }
    }

    // Update permissions for a specific user
    async updateUserPermissions(req, res) {
        try {
            const { userId } = req.params;
            const { permissions } = req.body;

            if (!userId) {
                return res.status(400).json({ success: false, message: 'User ID is required.' });
            }

            if (!Array.isArray(permissions)) {
                return res.status(400).json({ success: false, message: 'Permissions payload must be an array.' });
            }

            await permissionService.updateUserPermissions(userId, permissions);

            return res.json({
                success: true,
                message: 'Permissions updated successfully.'
            });
        } catch (error) {
            console.error('Error in updateUserPermissions:', error);
            return res.status(500).json({
                success: false,
                message: 'Failed to update permissions.',
                error: error.message
            });
        }
    }

    async createDynamicTable(req, res) {
        const { displayName, tableName, fields } = req.body;

        if (!displayName || !tableName || !fields || !Array.isArray(fields) || fields.length === 0) {
            return res.status(400).json({ success: false, message: 'Missing module configuration schema properties.' });
        }

        try {
            await moduleService.createModuleSchema(displayName, tableName, fields);
            return res.json({ success: true, message: 'Table deployed successfully.' });
        } catch (error) {
            console.error('Module Generation Failure:', error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }

    async updateModuleSchema(req, res) {
        const { displayName, tableName, fields } = req.body;

        if (!displayName || !tableName || !fields || !Array.isArray(fields) || fields.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'Missing updated module structural schema configurations.'
            });
        }

        try {
            await moduleService.updateModuleSchema(displayName, tableName, fields);
            return res.json({
                success: true,
                message: 'Module schema definitions altered successfully.'
            });
        } catch (error) {
            console.error(`Module schema structural mutation crash on table "${tableName}":`, error);
            return res.status(500).json({
                success: false,
                message: error.message || 'System engine migration error.'
            });
        }
    }

    async updateModuleRecord(req, res) {
        const { tableName, id } = req.params;
        const recordData = req.body;

        try {
            await moduleService.updateModuleRecord(tableName, id, recordData);
            return res.json({ success: true, message: 'Dynamic engine data matrix row updated successfully.' });
        } catch (error) {
            console.error(`Dynamic record adjustment failure on "${tableName}" for ID ${id}:`, error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }

    async getModuleRelationships(req, res) {
        const { tableName } = req.params;
        try {
            const relatedTables = await moduleService.getModuleRelationships(tableName);
            return res.json({ success: true, relatedTables });
        } catch (error) {
            console.error(`Failed resolving dynamic child relations for ${tableName}:`, error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }

    async getModuleContent(req, res) {
        const { tableName } = req.params;
        try {
            const payload = await moduleService.getModuleDataAndSchema(tableName);
            
            // Map columns to guarantee List View Flags are included in schema response
            if (payload && Array.isArray(payload.columns)) {
                payload.columns = payload.columns.map(col => ({
                    ...col,
                    showInList: col.showInList ?? col.show_in_list ?? col.in_list_view ?? true
                }));
            }

            return res.json({ success: true, ...payload });
        } catch (error) {
            console.error(`Failed loading dynamic data for ${tableName}:`, error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }

    async getModules(req, res) {
        try {
            const modules = await moduleService.getAllModules();
            return res.json({ success: true, modules });
        } catch (error) {
            console.error('Failed to look up dynamic layout registers:', error);
            return res.status(500).json({ success: false, message: 'Internal engine failure.' });
        }
    }

    async saveLayoutConfig(req, res) {
        const { tableName } = req.params;
        let layout = req.body.layout || req.body;

        if (typeof layout === 'string') {
            try {
                layout = JSON.parse(layout);
            } catch (e) {
                return res.status(400).json({ success: false, message: 'Invalid layout JSON string.' });
            }
        }

        if (!layout || !Array.isArray(layout.tabs)) {
            return res.status(400).json({ success: false, message: 'Invalid or missing layout configuration payload.' });
        }

        try {
            await moduleService.saveModuleLayout(tableName, layout);
            return res.json({ success: true, message: 'Layout configuration stored successfully.' });
        } catch (error) {
            console.error(`Failed to store layout for table "${tableName}":`, error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }

    async getLayoutConfig(req, res) {
        const { tableName } = req.params;

        try {
            let layout = await moduleService.getModuleLayout(tableName);

            while (typeof layout === 'string') {
                try {
                    layout = JSON.parse(layout);
                } catch (e) {
                    break;
                }
            }

            return res.json({ success: true, layout });
        } catch (error) {
            console.error(`Failed to retrieve layout for table "${tableName}":`, error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }

    async createModuleRecord(req, res) {
        const { tableName } = req.params;
        const recordData = req.body;
        try {
            await moduleService.insertModuleRecord(tableName, recordData);
            return res.json({ success: true, message: 'Dynamic engine data matrix updated successfully.' });
        } catch (error) {
            console.error(`Dynamic record deployment failure on "${tableName}":`, error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }

    async deleteModuleRecord(req, res) {
        const { tableName, id } = req.params;
        try {
            await moduleService.deleteModuleRecord(tableName, id);
            return res.json({ success: true, message: 'Record removed successfully.' });
        } catch (error) {
            console.error(`Dynamic record removal failure on "${tableName}" for record ID ${id}:`, error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }

    async searchModuleContent(req, res) {
        const { tableName } = req.params;
        const { filters } = req.body;
        try {
            const payload = await moduleService.getModuleDataAndSchema(tableName, filters);
            
            // Map columns to guarantee List View Flags are included in schema response
            if (payload && Array.isArray(payload.columns)) {
                payload.columns = payload.columns.map(col => ({
                    ...col,
                    showInList: col.showInList ?? col.show_in_list ?? col.in_list_view ?? true
                }));
            }

            return res.json({ success: true, ...payload });
        } catch (error) {
            console.error(`Failed searching dynamic data for ${tableName}:`, error);
            return res.status(500).json({ success: false, message: error.message });
        }
    }
}

module.exports = new ModuleController();