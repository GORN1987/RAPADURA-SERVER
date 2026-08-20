const { executeQuery } = require('../db');

class UserService {
  /**
   * Retrieve user permissions from the database
   */
  async getUserPermissions(userId) {
    const query = `
      SELECT 
        id,
        user_id,
        module_name,
        can_view,
        can_create,
        can_edit,
        can_delete
      FROM user_permissions
      WHERE user_id = ?
    `;

    const result = await executeQuery(query, [userId]);
    // Depending on your executeQuery wrapper, handle array destructuring safely
    return Array.isArray(result) && Array.isArray(result[0]) ? result[0] : result || [];
  }

  /**
   * Upsert permissions for a specific user
   */
  async saveUserPermissions(userId, permissions) {
    for (const perm of permissions) {
      const {
        module_name,
        can_view = false,
        can_create = false,
        can_edit = false,
        can_delete = false
      } = perm;

      if (!module_name) continue;

      const query = `
        INSERT INTO user_permissions 
          (user_id, module_name, can_view, can_create, can_edit, can_delete)
        VALUES 
          (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          can_view = VALUES(can_view),
          can_create = VALUES(can_create),
          can_edit = VALUES(can_edit),
          can_delete = VALUES(can_delete);
      `;

      // FIXED: Call executeQuery directly as a function
      await executeQuery(query, [
        userId,
        module_name,
        Boolean(can_view),
        Boolean(can_create),
        Boolean(can_edit),
        Boolean(can_delete)
      ]);
    }

    return true;
  }
}

module.exports = new UserService();