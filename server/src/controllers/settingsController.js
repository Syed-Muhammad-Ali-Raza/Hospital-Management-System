import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { auditFromRequest } from '../services/auditService.js';

export async function getHospital(_req, res) {
  const { rows } = await query('SELECT * FROM hospital_settings WHERE id = 1');
  res.json({ success: true, data: rows[0] || null });
}

export async function updateHospital(req, res) {
  const body = req.body;
  const { rows } = await query(
    `UPDATE hospital_settings SET
      name = $1, legal_name = $2, address = $3, city = $4, country = $5, phone = $6,
      email = $7, website = $8, logo_url = $9, registration_no = $10, tax_number = $11,
      currency = $12, timezone = $13, opening_time = $14, closing_time = $15, invoice_footer = $16
     WHERE id = 1 RETURNING *`,
    [body.name, body.legal_name || null, body.address || null, body.city || null, body.country || null,
      body.phone || null, body.email || null, body.website || null, body.logo_url || null,
      body.registration_no || null, body.tax_number || null, body.currency, body.timezone,
      body.opening_time || null, body.closing_time || null, body.invoice_footer || null],
  );
  if (!rows[0]) throw ApiError.notFound('Hospital settings not found');
  await auditFromRequest(req, 'update', 'settings', 1, { type: 'hospital_profile' });
  res.json({ success: true, data: rows[0], message: 'Hospital profile updated' });
}

export async function getPermissions(_req, res) {
  const { rows } = await query('SELECT * FROM role_permissions ORDER BY role, module');
  res.json({ success: true, data: rows });
}

export async function updatePermissions(req, res) {
  const permissions = req.body.permissions;
  await withTransaction(async (client) => {
    for (const permission of permissions) {
      await client.query(
        `INSERT INTO role_permissions (role, module, can_view, can_create, can_edit, can_delete)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (role, module) DO UPDATE SET
           can_view = EXCLUDED.can_view, can_create = EXCLUDED.can_create,
           can_edit = EXCLUDED.can_edit, can_delete = EXCLUDED.can_delete`,
        [permission.role, permission.module, permission.can_view, permission.can_create, permission.can_edit, permission.can_delete],
      );
    }
  });
  await auditFromRequest(req, 'update', 'settings', null, { type: 'role_permissions', count: permissions.length });
  res.json({ success: true, message: 'Permissions updated successfully' });
}

export async function getRoles(_req, res) {
  const { rows } = await query(`
    SELECT u.role, COUNT(*)::int AS user_count,
      COUNT(*) FILTER (WHERE u.is_active = TRUE)::int AS active_count
    FROM users u GROUP BY u.role ORDER BY u.role
  `);
  res.json({ success: true, data: rows });
}

export async function listAuditLogs(req, res) {
  const { page, limit, offset } = getPagination(req.query, 25, 200);
  const params = [];
  const conditions = [];
  if (req.query.userId) {
    params.push(Number(req.query.userId));
    conditions.push(`a.user_id = $${params.length}`);
  }
  if (req.query.module) {
    params.push(req.query.module);
    conditions.push(`a.module = $${params.length}`);
  }
  if (req.query.action) {
    params.push(req.query.action);
    conditions.push(`a.action = $${params.length}`);
  }
  if (req.query.from) {
    params.push(req.query.from);
    conditions.push(`a.created_at::date >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    conditions.push(`a.created_at::date <= $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(u.first_name || ' ' || u.last_name ILIKE $${params.length} OR a.module ILIKE $${params.length} OR a.action ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await query(
    `SELECT COUNT(*)::int AS total FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${where}`,
    params,
  );
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT a.*, u.first_name || ' ' || u.last_name AS user_name, u.role
     FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ${where}
     ORDER BY a.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ success: true, data: rows, pagination: paginationMeta(count.rows[0].total, page, limit) });
}

export async function getAuditFilters(_req, res) {
  const [modules, actions, users] = await Promise.all([
    query('SELECT DISTINCT module FROM audit_logs ORDER BY module'),
    query('SELECT DISTINCT action FROM audit_logs ORDER BY action'),
    query('SELECT id, first_name || \' \' || last_name AS name FROM users ORDER BY first_name'),
  ]);
  res.json({
    success: true,
    data: {
      modules: modules.rows.map((row) => row.module),
      actions: actions.rows.map((row) => row.action),
      users: users.rows,
    },
  });
}

const BACKUP_TABLES = [
  'departments', 'users', 'role_permissions', 'patients', 'patient_documents',
  'doctor_schedules', 'appointments', 'shifts', 'attendance', 'wards', 'rooms', 'beds',
  'admissions', 'bed_transfers', 'opd_visits', 'suppliers', 'medicines', 'purchases',
  'purchase_items', 'prescriptions', 'prescription_items', 'medicine_stock_movements',
  'lab_tests', 'lab_requests', 'lab_request_items', 'invoices', 'invoice_items', 'payments',
  'inventory_vendors', 'inventory_items', 'inventory_transactions', 'hospital_settings',
];

export async function backupDatabase(req, res) {
  const tables = {};
  for (const table of BACKUP_TABLES) {
    const { rows } = await query(`SELECT * FROM ${table}`);
    tables[table] = rows;
  }
  const payload = {
    application: 'Syed Medical Core',
    version: 1,
    exported_at: new Date().toISOString(),
    exported_by: `${req.user.first_name} ${req.user.last_name}`,
    tables,
  };
  await auditFromRequest(req, 'backup', 'settings', null, { tables: BACKUP_TABLES.length });
  const filename = `smc-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(JSON.stringify(payload, null, 2));
}
