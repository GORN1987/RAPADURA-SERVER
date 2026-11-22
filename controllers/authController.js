const { OAuth2Client } = require('google-auth-library');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { executeQuery } = require('../db');
const teamService = require('../services/teamService');

const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_session_key';
const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const ALGORITHM = 'aes-256-gcm';
const RAW_KEY = process.env.ENCRYPTION_KEY || 'd6F3E0a4F1b2C3d4E5f6A7b8C9d0E1f2';
// Passwords saved through the Users module are encrypted by moduleService with sha256(key);
// older rows were encrypted with the raw key bytes, so both are tried
const ENCRYPTION_KEYS = [
    crypto.createHash('sha256').update(RAW_KEY).digest(),
    Buffer.from(RAW_KEY, 'utf-8')
];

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
        const [ivHex, authTagHex, encryptedHex] = encryptedData.split(':');
        if (!ivHex || !authTagHex || !encryptedHex) return null;

        for (const key of ENCRYPTION_KEYS) {
            try {
                const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
                decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));

                let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
                decrypted += decipher.final('utf8');
                return decrypted;
            } catch (err) {
                // wrong key for this row: try the next one
            }
        }
        console.error('Credential payload decryption failure: no key matches the stored password');
        return null;
    }

    // The JWT claims of a user record (permissions included)
    buildClaims(dbUser, permissions) {
        return {
            id: dbUser.id,
            email: dbUser.email,
            name: dbUser.display_name,
            is_admin: Boolean(dbUser.is_admin),
            permissions
        };
    }

    // The JWT claims of the System Admin login (ADMIN_USER / ADMIN_PASS, no user record)
    systemAdminClaims() {
        return { username: process.env.ADMIN_USER, is_admin: true, permissions: ['*:*'] };
    }

    /**
     * Checks a username (or email) and password sign-in.
     * Returns { claims, user } (JWT claims and the profile sent to the client), or null when the credentials are wrong.
     */
    async authenticate(username, password) {
        if (process.env.ADMIN_USER && username === process.env.ADMIN_USER && password === process.env.ADMIN_PASS) {
            const claims = this.systemAdminClaims();
            return { claims, user: { display_name: 'System Admin', email: username, is_admin: true, permissions: claims.permissions } };
        }

        // Several users may list the same address among their emails: exact user name first, then
        // exact email, then email lists; the first of them whose password matches signs in
        const userQuery = `
            SELECT id, email, display_name, password, profile_picture, is_admin, theme_mode
            FROM users
            WHERE user_name = ?
            OR email = ?
            OR FIND_IN_SET(?, REPLACE(email, ', ', ',')) > 0
            ORDER BY user_name = ? DESC, email = ? DESC, id`;

        const cleanIdentifier = String(username).trim();
        const userRows = await executeQuery(userQuery, Array(5).fill(cleanIdentifier));
        const userRow = userRows.find((row) => {
            const decryptedDbPassword = this.decryptPassword(row.password);
            return Boolean(decryptedDbPassword) && decryptedDbPassword === password;
        });
        if (!userRow) return null;

        const { password: storedPassword, ...dbUser } = userRow;
        const permissions = await this.getUserPermissions(dbUser.id);
        return { claims: this.buildClaims(dbUser, permissions), user: { ...dbUser, permissions } };
    }

    // Current JWT claims of a user (permissions re-read), or null when the user no longer exists
    async getUserClaims(userId) {
        const rows = await executeQuery('SELECT id, email, display_name, is_admin FROM users WHERE id = ?', [userId]);
        if (!rows.length) return null;
        return this.buildClaims(rows[0], await this.getUserPermissions(userId));
    }

    login = async (req, res) => {
        const { username = req.body.email, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({ success: false, message: 'Username and password are required.' });
        }

        try {
            const session = await this.authenticate(username, password);
            if (!session) {
                return res.status(401).json({ success: false, message: 'Invalid username or password.' });
            }

            // The System Admin login (no user record) gets shorter sessions
            const isSystemAdmin = !session.claims.id;
            const hours = isSystemAdmin ? 2 : 24;
            const sessionToken = jwt.sign(session.claims, JWT_SECRET, { expiresIn: `${hours}h` });

            res.cookie('auth_token', sessionToken, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                maxAge: hours * 60 * 60 * 1000
            });

            return res.status(200).json({
                success: true,
                message: isSystemAdmin ? 'Authenticated successfully as System Admin' : 'Authenticated successfully',
                token: sessionToken,
                user: session.user
            });

        } catch (error) {
            console.error('Database Sign-In Routing Error:', error);
            return res.status(500).json({ success: false, message: 'Internal validation operational exception.' });
        }
    };

    // Session check: token claims plus the profile shown in the app header (name, Google photo)
    verify = async (req, res) => {
        if (!req.user.id) {
            return res.json({ success: true, user: { ...req.user, display_name: 'System Admin' } });
        }

        try {
            const rows = await executeQuery(
                'SELECT id, email, display_name, first_name, last_name, profile_picture, theme_mode FROM users WHERE id = ?',
                [req.user.id]
            );
            return res.json({ success: true, user: { ...rows[0], ...req.user } });
        } catch (error) {
            console.error('Session profile lookup failed:', error);
            return res.json({ success: true, user: req.user });
        }
    };

    // PUT /auth/preferences { themeMode: 'dark' | 'light', userId? } — display preferences of the signed-in
    // user, or (admins only) of the user `userId`
    updatePreferences = async (req, res) => {
        const { themeMode, userId } = req.body || {};
        if (!['dark', 'light'].includes(themeMode)) {
            return res.status(400).json({ success: false, message: 'Theme must be "dark" or "light".' });
        }

        const isOtherUser = userId !== undefined && userId !== null && String(userId) !== String(req.user.id);
        if (isOtherUser) {
            if (!teamService.isAdminUser(req.user)) {
                return res.status(403).json({ success: false, message: "Only admins can change another user's theme." });
            }
            if (!Number.isInteger(Number(userId)) || Number(userId) <= 0) {
                return res.status(400).json({ success: false, message: 'Invalid user.' });
            }
        } else if (!req.user.id) {
            // The built-in system admin login has no user record: its choice only lives in the browser
            return res.json({ success: true, stored: false });
        }

        try {
            const targetId = isOtherUser ? Number(userId) : req.user.id;
            const result = await executeQuery('UPDATE users SET theme_mode = ? WHERE id = ?', [themeMode, targetId]);
            if (!result.affectedRows) return res.status(404).json({ success: false, message: 'User not found.' });
            return res.json({ success: true, stored: true });
        } catch (error) {
            console.error('Saving user preferences failed:', error);
            return res.status(500).json({ success: false, message: 'Failed to save preferences.' });
        }
    };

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

            const userQuery = `SELECT id, google_id, email, display_name, profile_picture, is_admin, theme_mode FROM users WHERE google_id = ?`;
            const userRows = await executeQuery(userQuery, [googleId]);
            const dbUser = userRows[0];

            // New accounts start in the Global team (no-op for existing members)
            await teamService.addUserToGlobalTeam(dbUser.id);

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