const db = require("../config/database");
const { v4: uuidv4 } = require("uuid");
const deviceService = require("./deviceService");

class PurchaseService {
  // Create a new purchase
  async createPurchase(customerId, packageId, price, deviceId) {
    const purchaseUuid = uuidv4();
    const purchaseId = Buffer.from(purchaseUuid.replace(/-/g, ""), "hex");
    const transactionId = `TXN-${Date.now()}-${Math.random()
      .toString(36)
      .substr(2, 9)}`;

    // Start transaction
    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
      // Get package details
      const [packageRows] = await connection.execute(
        "SELECT time_seconds FROM packages WHERE id = ?",
        [packageId]
      );

      if (packageRows.length === 0) {
        throw new Error("Package not found");
      }

      // Create purchase record
      const purchaseQuery = `
                INSERT INTO purchases (
                    id, transaction_id, customer_id, package_id, 
                    price_paid, time_allocated_seconds, status
                )
                VALUES (?, ?, ?, ?, ?, ?, 'PENDING')`;

      await connection.execute(purchaseQuery, [
        purchaseId,
        transactionId,
        customerId,
        packageId,
        price,
        packageRows[0].time_seconds,
      ]);

      await connection.commit();
      // Return the string version of UUID for the API
      return { purchaseId: purchaseUuid, transactionId };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Complete a purchase and allocate time
  async completePurchase(purchaseId, deviceId) {
    const connection = await db.getConnection();
    await connection.beginTransaction();

    try {
      // Convert UUID string to binary for database query
      const purchaseIdBinary = Buffer.from(purchaseId.replace(/-/g, ""), "hex");

      // Get purchase details
      const [rows] = await connection.execute(
        `SELECT time_allocated_seconds 
                 FROM purchases 
                 WHERE id = ? AND status = 'PENDING'`,
        [purchaseIdBinary]
      );

      if (rows.length === 0) {
        throw new Error("Invalid or already completed purchase");
      }

      // Update purchase status
      await connection.execute(
        `UPDATE purchases 
                 SET status = 'COMPLETED', completed_at = NOW()
                 WHERE id = ?`,
        [purchaseId]
      );

      // Allocate time to device
      await deviceService.allocateTime(
        deviceId,
        rows[0].time_allocated_seconds
      );

      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Get purchase history for a customer
  async getCustomerPurchases(customerId) {
    const query = `
            SELECT 
                p.transaction_id,
                pkg.name as package_name,
                p.price_paid,
                p.time_allocated_seconds,
                p.status,
                p.created_at,
                p.completed_at
            FROM purchases p
            JOIN packages pkg ON p.package_id = pkg.id
            WHERE p.customer_id = ?
            ORDER BY p.created_at DESC`;

    const [rows] = await db.execute(query, [customerId]);
    return rows;
  }
}

module.exports = new PurchaseService();
