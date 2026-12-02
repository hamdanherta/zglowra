import pool from '../database/db.js';

let tableInitialized = false;

class ConsultationService {
  /**
   * Ensure skin_consultations table exists automatically even if migrate.js wasn't re-run
   */
  async ensureTable() {
    if (tableInitialized) return;
    await pool.query(`
      CREATE TABLE IF NOT EXISTS skin_consultations (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        skin_type VARCHAR(100) NOT NULL,
        skin_concerns JSON NULL,
        skin_condition TEXT NOT NULL,
        allergies VARCHAR(255) NULL,
        current_routine TEXT NULL,
        goal VARCHAR(255) NULL,
        photo_path VARCHAR(255) NULL,
        status ENUM('pending', 'answered') NOT NULL DEFAULT 'pending',
        admin_reply TEXT NULL,
        recommended_product_ids JSON NULL,
        replied_by INT NULL,
        replied_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (replied_by) REFERENCES users(id) ON DELETE SET NULL,
        INDEX idx_consult_user (user_id),
        INDEX idx_consult_status (status)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
    tableInitialized = true;
  }

  safeParseArray(val) {
    if (Array.isArray(val)) return val;
    if (!val) return [];
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /**
   * Hydrate consultations with full recommended product records
   */
  async hydrateConsultations(rows) {
    if (!rows || rows.length === 0) return [];

    const allProductIds = new Set();
    const mapped = rows.map((row) => {
      const concerns = this.safeParseArray(row.skin_concerns);
      const recIds = this.safeParseArray(row.recommended_product_ids)
        .map((id) => parseInt(id, 10))
        .filter((id) => !Number.isNaN(id));
      recIds.forEach((id) => allProductIds.add(id));
      return {
        ...row,
        skin_concerns: concerns,
        recommended_product_ids: recIds,
        recommended_products: [],
      };
    });

    if (allProductIds.size > 0) {
      const idsArray = Array.from(allProductIds);
      const [products] = await pool.query(
        `
        SELECT p.id, p.name, p.slug, p.sku, p.price, p.discount_price, p.stock, p.is_active,
               c.name as category_name,
               img.path_medium, img.path_thumb
        FROM products p
        JOIN categories c ON p.category_id = c.id
        LEFT JOIN product_images img ON p.id = img.product_id AND img.is_primary = 1
        WHERE p.id IN (?) AND p.deleted_at IS NULL
        `,
        [idsArray]
      );

      const prodMap = new Map();
      for (const prod of products) {
        prodMap.set(prod.id, prod);
      }

      for (const item of mapped) {
        item.recommended_products = item.recommended_product_ids
          .map((id) => prodMap.get(id))
          .filter(Boolean);
      }
    }

    return mapped;
  }

  /**
   * Customer submits a new skin consultation
   */
  async createConsultation(userId, payload) {
    await this.ensureTable();

    const {
      skin_type,
      skin_concerns = [],
      skin_condition,
      allergies = null,
      current_routine = null,
      goal = null,
      photo_path = null,
    } = payload;

    if (!skin_type || !skin_condition || !String(skin_condition).trim()) {
      throw new Error('Jenis kulit dan cerita kondisi kulit wajib diisi.');
    }

    const parsedConcerns = Array.isArray(skin_concerns)
      ? skin_concerns
      : this.safeParseArray(skin_concerns);

    const [result] = await pool.query(
      `
      INSERT INTO skin_consultations (
        user_id, skin_type, skin_concerns, skin_condition,
        allergies, current_routine, goal, photo_path, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `,
      [
        userId,
        String(skin_type).trim(),
        JSON.stringify(parsedConcerns),
        String(skin_condition).trim(),
        allergies ? String(allergies).trim() : null,
        current_routine ? String(current_routine).trim() : null,
        goal ? String(goal).trim() : null,
        photo_path,
      ]
    );

    const consultationId = result.insertId;

    // Notify all active admin users
    const [custRows] = await pool.query('SELECT name FROM users WHERE id = ?', [userId]);
    const custName = custRows[0]?.name || 'Pelanggan';
    const [admins] = await pool.query(
      "SELECT id FROM users WHERE role = 'admin' AND is_active = 1 AND deleted_at IS NULL"
    );

    for (const admin of admins) {
      await pool.query(
        `
        INSERT INTO notifications (user_id, title, message, type, link, is_read)
        VALUES (?, ?, ?, 'consultation', '/admin/konsultasi', 0)
        `,
        [
          admin.id,
          'Konsultasi Kulit Baru Masuk',
          `${custName} mengirim konsultasi kulit (${skin_type}). Segera balas dan rekomendasikan produk yang cocok.`,
        ]
      );
    }

    const [created] = await pool.query('SELECT * FROM skin_consultations WHERE id = ?', [consultationId]);
    const hydrated = await this.hydrateConsultations(created);
    return hydrated[0];
  }

  /**
   * Fetch consultations belonging to a customer
   */
  async getCustomerConsultations(userId) {
    await this.ensureTable();
    const [rows] = await pool.query(
      `
      SELECT sc.*, a.name as replied_by_name
      FROM skin_consultations sc
      LEFT JOIN users a ON sc.replied_by = a.id
      WHERE sc.user_id = ?
      ORDER BY sc.created_at DESC
      `,
      [userId]
    );
    return this.hydrateConsultations(rows);
  }

  /**
   * Fetch all consultations for Admin with optional filters
   */
  async getAdminConsultations({ status = 'all', search = '' } = {}) {
    await this.ensureTable();
    let sql = `
      SELECT sc.*, u.name as customer_name, u.email as customer_email, u.phone as customer_phone,
             a.name as replied_by_name
      FROM skin_consultations sc
      JOIN users u ON sc.user_id = u.id
      LEFT JOIN users a ON sc.replied_by = a.id
      WHERE 1=1
    `;
    const params = [];

    if (status && status !== 'all') {
      sql += ' AND sc.status = ?';
      params.push(status);
    }
    if (search && search.trim()) {
      sql += ' AND (u.name LIKE ? OR u.email LIKE ? OR sc.skin_type LIKE ? OR sc.skin_condition LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s);
    }

    sql += ' ORDER BY CASE WHEN sc.status = "pending" THEN 0 ELSE 1 END, sc.created_at DESC';

    const [rows] = await pool.query(sql, params);
    return this.hydrateConsultations(rows);
  }

  /**
   * Admin replies to a consultation with product recommendations and notifies the customer
   */
  async replyConsultation(consultationId, adminId, { admin_reply, recommended_product_ids = [] }) {
    await this.ensureTable();

    if (!admin_reply || !String(admin_reply).trim()) {
      throw new Error('Jawaban / saran perawatan wajib diisi.');
    }

    const [rows] = await pool.query('SELECT * FROM skin_consultations WHERE id = ?', [consultationId]);
    if (rows.length === 0) {
      throw new Error('Data konsultasi kulit tidak ditemukan.');
    }

    const consultation = rows[0];
    const cleanIds = Array.isArray(recommended_product_ids)
      ? Array.from(
          new Set(
            recommended_product_ids
              .map((id) => parseInt(id, 10))
              .filter((id) => !Number.isNaN(id) && id > 0)
          )
        )
      : [];

    await pool.query(
      `
      UPDATE skin_consultations
      SET status = 'answered',
          admin_reply = ?,
          recommended_product_ids = ?,
          replied_by = ?,
          replied_at = NOW()
      WHERE id = ?
      `,
      [String(admin_reply).trim(), JSON.stringify(cleanIds), adminId, consultationId]
    );

    const recMessage =
      cleanIds.length > 0
        ? `Admin ZGlowra telah menjawab konsultasi kulit Anda (${consultation.skin_type}) dan merekomendasikan ${cleanIds.length} produk body care yang cocok.`
        : `Admin ZGlowra telah menjawab konsultasi kulit Anda (${consultation.skin_type}). Klik untuk melihat saran perawatan lengkap.`;

    await pool.query(
      `
      INSERT INTO notifications (user_id, title, message, type, link, is_read)
      VALUES (?, ?, ?, 'consultation_reply', '/konsultasi', 0)
      `,
      [consultation.user_id, 'Konsultasi Kulit Anda Telah Dijawab', recMessage]
    );

    const [updated] = await pool.query(
      `
      SELECT sc.*, u.name as customer_name, u.email as customer_email, u.phone as customer_phone,
             a.name as replied_by_name
      FROM skin_consultations sc
      JOIN users u ON sc.user_id = u.id
      LEFT JOIN users a ON sc.replied_by = a.id
      WHERE sc.id = ?
      `,
      [consultationId]
    );

    const hydrated = await this.hydrateConsultations(updated);
    return hydrated[0];
  }

  /**
   * Dashboard summary metrics for Admin
   */
  async getDashboardSummary() {
    await this.ensureTable();
    const [[pendingRow]] = await pool.query(
      "SELECT COUNT(*) as count FROM skin_consultations WHERE status = 'pending'"
    );
    const [recent] = await pool.query(
      `
      SELECT sc.id, sc.skin_type, sc.skin_condition, sc.status, sc.created_at,
             u.name as customer_name, u.email as customer_email
      FROM skin_consultations sc
      JOIN users u ON sc.user_id = u.id
      ORDER BY CASE WHEN sc.status = 'pending' THEN 0 ELSE 1 END, sc.created_at DESC
      LIMIT 5
      `
    );
    return {
      pendingConsultationsCount: pendingRow?.count || 0,
      recentConsultations: recent,
    };
  }
}

export const consultationService = new ConsultationService();
export default consultationService;
