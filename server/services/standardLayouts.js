/*
 * Standard layouts every installation starts from (taken from the reference setup on 2026-11-30):
 *  - STANDARD_LAYOUTS: the record layout (tabs + list view columns) of each standard module, saved
 *    when a module has no layout yet (see createStandardModules / systemSetup)
 *  - STANDARD_DASHLETS: the dashlets of the "Main Dashboard" created for a user who has none
 */
const STANDARD_LAYOUTS = {
    accounts: {
        tabs: [
            {
                title: 'Overview',
                columns: [
                    {
                        width: '50%',
                        fields: ['name', 'account_type', 'industry', 'parent_account', 'assigned_user', 'date_entered']
                    },
                    {
                        width: '50%',
                        fields: ['website', 'email', 'phone_office', 'phone_alternate', 'phone_fax', 'date_modified']
                    }
                ]
            },
            {
                title: 'Addresses',
                columns: [
                    {
                        width: '50%',
                        fields: [
                            'billing_street',
                            'billing_city',
                            'billing_state',
                            'billing_postal_code',
                            'billing_country'
                        ]
                    },
                    {
                        width: '50%',
                        fields: [
                            'shipping_street',
                            'shipping_city',
                            'shipping_state',
                            'shipping_postal_code',
                            'shipping_country'
                        ]
                    }
                ]
            },
            {
                title: 'More Information',
                columns: [
                    {
                        width: '50%',
                        fields: ['annual_revenue', 'employees']
                    },
                    {
                        width: '50%',
                        fields: ['description']
                    }
                ]
            }
        ],
        listViewColumns: ['name', 'billing_country', 'phone_office']
    },
    cases: {
        tabs: [
            {
                title: 'Overview',
                columns: [
                    {
                        width: '50%',
                        fields: ['subject', 'account', 'case_type', 'origin', 'date_entered']
                    },
                    {
                        width: '50%',
                        fields: ['status', 'priority', 'assigned_user', 'closed_at', 'date_modified']
                    }
                ]
            },
            {
                title: 'Details',
                columns: [
                    {
                        width: '50%',
                        fields: ['description']
                    },
                    {
                        width: '50%',
                        fields: ['resolution']
                    }
                ]
            }
        ],
        listViewColumns: ['subject', 'account', 'status', 'priority', 'case_type']
    },
    contacts: {
        tabs: [
            {
                title: 'Overview',
                columns: [
                    {
                        width: '50%',
                        fields: [
                            'salutation',
                            'first_name',
                            'last_name',
                            'title',
                            'department',
                            'main_account',
                            'date_entered'
                        ]
                    },
                    {
                        width: '50%',
                        fields: ['email', 'phone_work', 'phone_mobile', 'reports_to', 'assigned_user', 'date_modified']
                    }
                ]
            },
            {
                title: 'Address',
                columns: [
                    {
                        width: '50%',
                        fields: [
                            'mailing_street',
                            'mailing_city',
                            'mailing_state',
                            'mailing_postal_code',
                            'mailing_country'
                        ]
                    }
                ]
            },
            {
                title: 'More Information',
                columns: [
                    {
                        width: '50%',
                        fields: ['birthdate', 'lead_source', 'do_not_call', 'email_opt_out']
                    },
                    {
                        width: '50%',
                        fields: ['description']
                    }
                ]
            }
        ],
        listViewColumns: ['first_name', 'last_name', 'title', 'main_account', 'email', 'phone_work']
    },
    documents: {
        tabs: [
            {
                title: 'Overview',
                columns: [
                    {
                        width: '50%',
                        fields: ['name', 'file', 'status', 'revision', 'assigned_user']
                    },
                    {
                        width: '50%',
                        fields: ['category', 'subcategory', 'document_type', 'publish_date', 'expiration_date']
                    }
                ]
            },
            {
                title: 'Details',
                columns: [
                    {
                        width: '100%',
                        fields: ['description']
                    }
                ]
            }
        ],
        listViewColumns: ['name', 'file', 'status', 'category', 'publish_date']
    },
    leads: {
        tabs: [
            {
                title: 'Overview',
                columns: [
                    {
                        width: '50%',
                        fields: [
                            'salutation',
                            'first_name',
                            'last_name',
                            'title',
                            'department',
                            'account_name',
                            'date_entered'
                        ]
                    },
                    {
                        width: '50%',
                        fields: ['status', 'lead_source', 'email', 'phone_work', 'phone_mobile', 'assigned_user', 'date_modified']
                    }
                ]
            },
            {
                title: 'Address',
                columns: [
                    {
                        width: '50%',
                        fields: [
                            'primary_street',
                            'primary_city',
                            'primary_state',
                            'primary_postal_code',
                            'primary_country'
                        ]
                    }
                ]
            },
            {
                title: 'More Information',
                columns: [
                    {
                        width: '50%',
                        fields: ['industry', 'website', 'annual_revenue', 'employees', 'do_not_call', 'email_opt_out']
                    },
                    {
                        width: '50%',
                        fields: ['status_description', 'description']
                    }
                ]
            },
            {
                title: 'Conversion',
                columns: [
                    {
                        width: '50%',
                        fields: ['converted_account', 'converted_contact', 'converted_opportunity']
                    },
                    {
                        width: '50%',
                        fields: ['converted_at']
                    }
                ]
            }
        ],
        listViewColumns: ['first_name', 'last_name', 'account_name', 'status', 'email', 'assigned_user']
    },
    opportunities: {
        tabs: [
            {
                title: 'Overview',
                columns: [
                    {
                        width: '50%',
                        fields: ['name', 'account', 'amount', 'expected_close_date', 'opportunity_type', 'date_entered']
                    },
                    {
                        width: '50%',
                        fields: ['sales_stage', 'probability', 'lead_source', 'next_step', 'assigned_user', 'date_modified']
                    }
                ]
            },
            {
                title: 'Details',
                columns: [
                    {
                        width: '50%',
                        fields: ['closed_at', 'loss_reason']
                    },
                    {
                        width: '50%',
                        fields: ['description']
                    }
                ]
            }
        ],
        listViewColumns: ['name', 'account', 'sales_stage', 'amount', 'expected_close_date', 'assigned_user']
    },
    quotes: {
        tabs: [
            {
                title: 'Overview',
                columns: [
                    {
                        width: '50%',
                        fields: ['name', 'quote_number', 'opportunity', 'billing_account', 'billing_contact', 'date_entered']
                    },
                    {
                        width: '50%',
                        fields: ['stage', 'valid_until', 'payment_terms', 'shipping_method', 'assigned_user', 'date_modified']
                    }
                ]
            },
            {
                title: 'Totals',
                columns: [
                    {
                        width: '50%',
                        fields: ['subtotal', 'discount', 'tax', 'shipping', 'total']
                    }
                ]
            },
            {
                title: 'Addresses',
                columns: [
                    {
                        width: '50%',
                        fields: [
                            'billing_street',
                            'billing_city',
                            'billing_state',
                            'billing_postal_code',
                            'billing_country'
                        ]
                    },
                    {
                        width: '50%',
                        fields: [
                            'shipping_street',
                            'shipping_city',
                            'shipping_state',
                            'shipping_postal_code',
                            'shipping_country'
                        ]
                    }
                ]
            },
            {
                title: 'Terms',
                columns: [
                    {
                        width: '50%',
                        fields: ['terms_conditions']
                    },
                    {
                        width: '50%',
                        fields: ['description']
                    }
                ]
            }
        ],
        listViewColumns: ['quote_number', 'name', 'billing_account', 'stage', 'total', 'valid_until']
    },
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
