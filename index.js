const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
require('dotenv').config();

// Middleware Imports
const { verifyToken } = require('./middlewares/authMiddleware');
const { checkPermission, requireAdmin } = require('./middlewares/authorizeModule');

// Controller Imports
const authController = require('./controllers/authController');
const emailController = require('./controllers/emailController');
const moduleController = require('./controllers/moduleController');
const userController = require('./controllers/userController');

const app = express();
const port = process.env.PORT || 5000;

// --- MIDDLEWARE CONFIGURATION ---
app.use(cors({
    origin: 'http://localhost:3000', 
    credentials: true                
}));

app.use(bodyParser.json());
app.use(require('cookie-parser')());

// --- AUTHENTICATION ENDPOINTS (Public / Standard) ---
app.post('/api/auth/login', authController.login);
app.post('/api/auth/google-login', authController.googleLogin);
app.get('/api/auth/verify', verifyToken, authController.verify);
app.post('/api/auth/logout', authController.logout);

// --- EMAIL ENDPOINTS ---
app.post('/api/fetch-emails', verifyToken, emailController.triggerFetch);
app.get('/api/emails', verifyToken, emailController.getEmails);

// --- MODULE SCHEMA MANAGEMENT (ADMIN ONLY) ---
// Modifying module schemas and global module structures requires strict admin rights
app.get('/api/modules', verifyToken, moduleController.getModules);
app.post('/api/modules/create', verifyToken, requireAdmin, moduleController.createDynamicTable);
app.post('/api/modules/update', verifyToken, requireAdmin, moduleController.updateModuleSchema);

// --- DYNAMIC MODULE DATA & RECORD ENDPOINTS (Permission-Guarded) ---
app.get('/api/modules/:tableName', verifyToken, checkPermission('read'), moduleController.getModuleContent);
app.post('/api/modules/:tableName/search', verifyToken, checkPermission('read'), moduleController.searchModuleContent);
app.get('/api/modules/:tableName/relationships', verifyToken, checkPermission('read'), moduleController.getModuleRelationships);

app.post('/api/modules/:tableName/record', verifyToken, checkPermission('create'), moduleController.createModuleRecord);
app.put('/api/modules/:tableName/record/:id', verifyToken, checkPermission('update'), moduleController.updateModuleRecord);
app.delete('/api/modules/:tableName/record/:id', verifyToken, checkPermission('delete'), moduleController.deleteModuleRecord);

// Layout Configuration Settings
app.get('/api/modules/:tableName/layout-config', verifyToken, checkPermission('read'), moduleController.getLayoutConfig);
app.post('/api/modules/:tableName/layout-config', verifyToken, checkPermission('update'), moduleController.saveLayoutConfig);

// --- USER & PERMISSION MANAGEMENT ENDPOINTS (ADMIN ONLY) ---
// Only admins can inspect or alter permissions for users
app.get('/api/users/:userId/permissions', verifyToken, requireAdmin, userController.getUserPermissions);
app.put('/api/users/:userId/permissions', verifyToken, requireAdmin, userController.saveUserPermissions);

// --- SERVER INITIALIZATION ---
app.listen(port, () => {
    console.log(`🚀 Server running on http://localhost:${port}`);
});