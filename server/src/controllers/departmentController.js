import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { auditFromRequest } from '../services/auditService.js';

export async function listDepartments(_req, res) {
  const { rows } = await query(`
    SELECT d.*, u.first_name || ' ' || u.last_name AS head_doctor_name,
      (SELECT COUNT(*)::int FROM users x WHERE x.department_id = d.id AND x.is_active = TRUE) AS staff_count,
      (SELECT COUNT(*)::int FROM appointments a WHERE a.department_id = d.id AND a.appointment_date = CURRENT_DATE) AS today_appointments
    FROM departments d
    LEFT JOIN users u ON u.id = d.head_doctor_id
    ORDER BY d.name
  `);
  res.json({ success: true, data: rows });
}

export async function createDepartment(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO departments (name, code, description, phone, location, head_doctor_id, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [body.name, body.code || null, body.description || null, body.phone || null,
      body.location || null, body.head_doctor_id || null, body.is_active ?? true],
  );
  await auditFromRequest(req, 'create', 'settings', rows[0].id, { type: 'department', name: body.name });
  res.status(201).json({ success: true, data: rows[0], message: 'Department created' });
}

export async function updateDepartment(req, res) {
  const id = Number(req.params.id);
  const allowed = ['name', 'code', 'description', 'phone', 'location', 'head_doctor_id', 'is_active'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE departments SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Department not found');
  await auditFromRequest(req, 'update', 'settings', id, { type: 'department' });
  res.json({ success: true, data: rows[0], message: 'Department updated' });
}

export async function deleteDepartment(req, res) {
  const id = Number(req.params.id);
  const usage = await query('SELECT COUNT(*)::int AS count FROM users WHERE department_id = $1', [id]);
  if (usage.rows[0].count > 0) {
    const { rows } = await query('UPDATE departments SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
    if (!rows[0]) throw ApiError.notFound('Department not found');
    await auditFromRequest(req, 'deactivate', 'settings', id, { type: 'department' });
    return res.json({ success: true, message: 'Department has staff assigned and was deactivated instead of deleted' });
  }
  const { rowCount } = await query('DELETE FROM departments WHERE id = $1', [id]);
  if (!rowCount) throw ApiError.notFound('Department not found');
  await auditFromRequest(req, 'delete', 'settings', id, { type: 'department' });
  return res.json({ success: true, message: 'Department deleted' });
}
