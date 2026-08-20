const { OAuth2Client } = require('google-auth-library');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { executeQuery } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_session_key';
const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const ALGORITHM = 'aes-256-gcm';
const ENCRYPTION_KEY = Buffer.from(process.env.ENCRYPTION_KEY || 'd6F3E0a4F1b2C3d4E5f6A7b8C9d0E1f2', 'utf-8');

class AuthController {
 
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

                // Map boolean flags to middleware expected actions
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

    /**
     * Decrypts encrypted credentials stored in DB
     */
    decryptPassword(encryptedData) {
        if (!encryptedData) return null;
        try {
            const [ivHex, authTagHex, encryptedHex] = encryptedData.split(':');
            if (!ivHex || !authTagHex || !encryptedHex) return null;

            const iv = Buffer.from(ivHex, 'hex');
            const authTag = Buffer.from(authTagHex, 'hex');
            const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);
            
            decipher.setAuthTag(authTag);
            
            let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
            decrypted += decipher.final('utf8');
            return decrypted;
        } catch (err) {
            console.error('Credential payload decryption failure:', err.message);
            return null;
        }
    }

    login = async (req, res) => {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ success: false, message: 'Username and password are required.' });
        }

        try {
            // System Admin Fallback
            if (username === process.env.ADMIN_USER && password === process.env.ADMIN_PASS) {
                const token = jwt.sign(
                    { username, is_admin: true, permissions: ['*:*'] }, 
                    JWT_SECRET, 
                    { expiresIn: '2h' }
                );

                res.cookie('auth_token', token, {
                    httpOnly: true,
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'lax',
                    maxAge: 2 * 60 * 60 * 1000
                });

                return res.json({ 
                    success: true, 
                    message: 'Authenticated successfully as System Admin', 
                    token,
                    user: { display_name: 'System Admin', email: username, is_admin: true, permissions: ['*:*'] } 
                });
            }

            const userQuery = `SELECT id, email, display_name, password, profile_picture, is_admin FROM users WHERE user_name = ? OR email = ? LIMIT 1`;
            const userRows = await executeQuery(userQuery, [username.trim(), username.trim()]);

            if (userRows.length === 0) {
                return res.status(401).json({ success: false, message: 'Invalid username or password.' });
            }

            const dbUser = userRows[0];
            const decryptedDbPassword = this.decryptPassword(dbUser.password);

            if (!decryptedDbPassword || decryptedDbPassword !== password) {
                return res.status(401).json({ success: false, message: 'Invalid username or password.' });
            }

            // Fetch user permissions
            const permissions = await this.getUserPermissions(dbUser.id);

            const sessionToken = jwt.sign(
                { 
                    id: dbUser.id, 
                    email: dbUser.email, 
                    name: dbUser.display_name,
                    is_admin: Boolean(dbUser.is_admin),
                    permissions
                },
                JWT_SECRET,
                { expiresIn: '24h' }
            );

            res.cookie('auth_token', sessionToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                maxAge: 24 * 60 * 60 * 1000
            });

            delete dbUser.password;
            dbUser.permissions = permissions; // Attach to user response payload

            return res.status(200).json({
                success: true,
                message: 'Authenticated successfully',
                token: sessionToken,
                user: dbUser
            });

        } catch (error) {
            console.error('Database Sign-In Routing Error:', error);
            return res.status(500).json({ success: false, message: 'Internal validation operational exception.' });
        }
    };

    verify(req, res) {
        res.json({ success: true, user: req.user });
    }

    logout(req, res) {
        res.clearCookie('auth_token', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/' // Must match the cookie path set on login
        });
        return res.status(200).json({ success: true, message: 'Logged out cleanly.' });
    }

    googleLogin = async (req, res) => {
        const { token } = req.body;

        if (!token) {
            return res.status(400).json({ success: false, message: 'Google Token ID is required.' });
        }

        try {
            const ticket = await client.verifyIdToken({
                idToken: token,
                audience: process.env.GOOGLE_CLIENT_ID,
            });

            const payload = ticket.getPayload();
            const { sub: googleId, email, name, picture } = payload;

            const query = `
                INSERT INTO users (google_id, email, display_name, profile_picture)
                VALUES (?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    display_name = VALUES(display_name),
                    profile_picture = VALUES(profile_picture)
            `;

            await executeQuery(query, [googleId, email, name, picture]);

            const userQuery = `SELECT id, google_id, email, display_name, profile_picture, is_admin FROM users WHERE google_id = ?`;
            const userRows = await executeQuery(userQuery, [googleId]);
            const dbUser = userRows[0];

            // Fetch user permissions
            const permissions = await this.getUserPermissions(dbUser.id);

            const sessionToken = jwt.sign(
                { 
                    id: dbUser.id, 
                    email: dbUser.email, 
                    name: dbUser.display_name,
                    is_admin: Boolean(dbUser.is_admin),
                    permissions
                },
                JWT_SECRET,
                { expiresIn: '24h' }
            );

            res.cookie('auth_token', sessionToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                maxAge: 24 * 60 * 60 * 1000
            });

            dbUser.permissions = permissions; // Attach to user response payload

            return res.status(200).json({
                success: true,
                message: 'Google login successful',
                token: sessionToken,
                user: dbUser
            });

        } catch (error) {
            console.error('Google SSO Error:', error);
            return res.status(401).json({ success: false, message: 'Invalid Google signature validation payload.' });
        }
    };
}

module.exports = new AuthController();