/*
 * Standard layouts every installation starts from (taken from the reference setup on 2026-11-30):
 *  - STANDARD_LAYOUTS: the record layout (tabs + list view columns) of the users system module, saved
 *    when it has no layout yet (see systemSetup). The standard CRM modules come from packages/standard-crm.json
 *  - STANDARD_DASHLETS: the dashlets of the "Main Dashboard" created for a user who has none
 */
const STANDARD_LAYOUTS = {
    users: {
        tabs: [
            {
                title: 'General Information',
                columns: [
                    {
                        width: '50%',
                        fields: ['user_name', 'first_name', 'display_name', 'date_entered']
                    },
                    {
                        width: '50%',
                        fields: ['email', 'last_name', 'is_admin', 'date_modified']
                    }
                ]
            },
            {
                title: 'Permission Matrix',
                isProgrammatic: true,
                componentName: 'PermissionMatrix',
                columns: []
            },
            {
                title: 'Password',
                isProgrammatic: false,
                componentName: '',
                columns: [
                    {
                        width: '50%',
                        fields: ['password']
                    }
                ]
            },
            {
                title: 'Preferences',
                isProgrammatic: true,
                componentName: 'UserPreferences',
                columns: []
            }
        ],
        listViewColumns: ['display_name', 'email', 'user_name']
    }
};

const STANDARD_DASHLETS = [
    {
        id: 'dashlet_1792843278631',
        title: 'Accounts',
        module: 'accounts',
        selectedColumns: ['id', 'account_type', 'annual_revenue', 'assigned_user'],
        excludedColumns: [],
        filters: []
    }
];

module.exports = { STANDARD_LAYOUTS, STANDARD_DASHLETS };
