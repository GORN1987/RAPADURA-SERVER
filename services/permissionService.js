const { executeQuery } = require('../db');
/**
 * Fetch permissions for a specific user ID
 */
const getUserPermissions = async (userId) => {
  // Option A: If storing permissions directly in a 'permissions' or 'user_permissions' table
  const query = `
    SELECT p.id, p.module_name, p.can_read, p.can_create, p.can_update, p.can_delete
    FROM user_permissions p
    WHERE p.user_id = ?
  `;
  
  // Replace db.query with your actual DB syntax (e.g., await db.execute(query, [userId]))
  const [rows] = await executeQuery(query, [userId]);
  return rows;
};

/**
 * Bulk update/upsert permissions for a given user ID
 */
const updateUserPermissions = async (userId, permissions) => {
  // Start a transaction if supported by your driver
  // Iterates through permission array and updates/inserts
  for (const perm of permissions) {
    const { module_name, can_read, can_create, can_update, can_delete } = perm;

    const query = `
      INSERT INTO user_permissions (user_id, module_name, can_read, can_create, can_update, can_delete)
      VALUES (?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        can_read = VALUES(can_read),
        can_create = VALUES(can_create),
        can_update = VALUES(can_update),
        can_delete = VALUES(can_delete)
    `;

    await executeQuery(query, [
      userId, 
      module_name, 
      !!can_read, 
      !!can_create, 
      !!can_update, 
      !!can_delete
    ]);
  }

  return true;
};

module.exports = {
  getUserPermissions,
  updateUserPermissions,
};