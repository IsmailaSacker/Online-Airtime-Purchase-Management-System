// New browser session management functions

/**
 * Sets up a new browser session for a customer, ensuring only one active session exists.
 * Returns true if successful, false if another session exists
 */
async function setActiveBrowserSession(
  customerIdBinary,
  deviceIdBinary,
  sessionId
) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    // First check if an active session already exists
    const [activeSession] = await connection.query(
      `SELECT * FROM active_browser_session 
       WHERE customer_id = ?`,
      [customerIdBinary]
    );

    if (activeSession[0]) {
      // Only allow if it's the same session ID
      if (activeSession[0].session_id !== sessionId) {
        await connection.rollback();
        return false;
      }
      // Update last seen time for existing session
      await connection.query(
        `UPDATE active_browser_session 
         SET last_seen_at = NOW() 
         WHERE customer_id = ?`,
        [customerIdBinary]
      );
    } else {
      // Create new session
      await connection.query(
        `INSERT INTO active_browser_session 
         (customer_id, device_id, session_id) 
         VALUES (?, ?, ?)`,
        [customerIdBinary, deviceIdBinary, sessionId]
      );
    }

    await connection.commit();
    return true;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

/**
 * Gets the active browser session for a customer if one exists
 */
async function getActiveBrowserSession(customerIdBinary) {
  const [rows] = await pool.query(
    `SELECT * FROM active_browser_session
     WHERE customer_id = ?
     AND last_seen_at > DATE_SUB(NOW(), INTERVAL 1 MINUTE)`,
    [customerIdBinary]
  );
  return rows[0];
}

/**
 * Ends a browser session for a customer/session combination
 */
async function endBrowserSession(customerIdBinary, sessionId) {
  const [result] = await pool.query(
    `DELETE FROM active_browser_session 
     WHERE customer_id = ? 
     AND session_id = ?`,
    [customerIdBinary, sessionId]
  );
  return result.affectedRows > 0;
}

/**
 * Removes expired browser sessions (not seen in last minute)
 */
async function cleanupExpiredSessions() {
  try {
    await pool.query(
      `DELETE FROM active_browser_session 
       WHERE last_seen_at < DATE_SUB(NOW(), INTERVAL 1 MINUTE)`
    );
  } catch (error) {
    console.error("Error cleaning up expired sessions:", error);
  }
}
