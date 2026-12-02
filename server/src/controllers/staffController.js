import bcrypt from 'bcryptjs';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { auditFromRequest } from '../services/auditService.js';

export async function listUsers(req, res) {
  const { page, limit, offset } = getPagination(req.query, 20, 500);
  const params = [];
  const conditions = [];
  if (req.query.role && req.query.role !== 'all') {
    params.push(req.query.role);
    conditions.push(`u.role = $${params.length}`);
  }
  if (req.query.departmentId) {
    params.push(Number(req.query.departmentId));
    conditions.push(`u.department_id = $${params.length}`);
  }
  if (req.query.status === 'active') conditions.push('u.is_active = TRUE');
  if (req.query.status === 'inactive') conditions.push('u.is_active = FALSE');
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(u.first_name || ' ' || u.last_name ILIKE $${params.length} OR u.email ILIKE $${params.length} OR u.employee_id ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await query(`SELECT COUNT(*)::int AS total FROM users u ${where}`, params);
  params.push(limit, offset);
  const { rows } = await query(
    `SELECT u.id, u.employee_id, u.first_name, u.last_name, u.email, u.role, u.phone, u.gender,
            u.date_of_birth, u.address, u.department_id, u.specialization, u.license_number,
            u.joined_at, u.is_active, u.last_login, u.created_at, d.name AS department_name
     FROM users u LEFT JOIN departments d ON d.id = u.department_id
     ${where} ORDER BY u.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ success: true, data: rows, pagination: paginationMeta(count.rows[0].total, page, limit) });
}

export async function listDoctors(req, res) {
  const { rows } = await query(
    `SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.department_id, u.specialization,
            u.license_number, d.name AS department_name,
            COALESCE(json_agg(json_build_object(
              'id', ds.id, 'day_of_week', ds.day_of_week, 'start_time', ds.start_time,
              'end_time', ds.end_time, 'slot_minutes', ds.slot_minutes
            ) ORDER BY ds.day_of_week, ds.start_time) FILTER (WHERE ds.id IS NOT NULL), '[]') AS schedules
     FROM users u
     LEFT JOIN departments d ON d.id = u.department_id
     LEFT JOIN doctor_schedules ds ON ds.doctor_id = u.id AND ds.is_active = TRUE
     WHERE u.role = 'doctor' AND u.is_active = TRUE
     GROUP BY u.id, d.name
     ORDER BY u.first_name`,
  );
  res.json({ success: true, data: rows });
}

export async function getUser(req, res) {
  const { rows } = await query(
    `SELECT u.id, u.employee_id, u.first_name, u.last_name, u.email, u.role, u.phone, u.gender,
            u.date_of_birth, u.address, u.department_id, u.specialization, u.license_number,
            u.joined_at, u.is_active, u.last_login, u.created_at, d.name AS department_name
     FROM users u LEFT JOIN departments d ON d.id = u.department_id WHERE u.id = $1`,
    [Number(req.params.id)],
  );
  if (!rows[0]) throw ApiError.notFound('Staff member not found');
  res.json({ success: true, data: rows[0] });
}

export async function createUser(req, res) {
  const body = req.body;
  const existing = await query('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [body.email]);
  if (existing.rows[0]) throw ApiError.conflict('A user with this email already exists');
  const hash = await bcrypt.hash(body.password, 10);
  const { rows } = await query(
    `INSERT INTO users (first_name,last_name,email,password_hash,role,phone,gender,date_of_birth,address,
      department_id,specialization,license_number,joined_at,is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
     RETURNING id, employee_id, first_name, last_name, email, role, phone, department_id, is_active, created_at`,
    [body.first_name, body.last_name, body.email, hash, body.role, body.phone || null, body.gender || null,
      body.date_of_birth || null, body.address || null, body.department_id || null, body.specialization || null,
      body.license_number || null, body.joined_at || null, body.is_active ?? true],
  );
  await auditFromRequest(req, 'create', 'staff', rows[0].id, { role: body.role, email: body.email });
  res.status(201).json({ success: true, data: rows[0], message: 'Staff member created successfully' });
}

export async function updateUser(req, res) {
  const id = Number(req.params.id);
  const allowed = ['first_name', 'last_name', 'email', 'role', 'phone', 'gender', 'date_of_birth', 'address', 'department_id', 'specialization', 'license_number', 'joined_at', 'is_active'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (req.body.password) {
    req.body.password_hash = await bcrypt.hash(req.body.password, 10);
    updates.push('password_hash');
  }
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  if (id === req.user.id && req.body.is_active === false) throw ApiError.badRequest('You cannot deactivate your own account');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE users SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length}
     RETURNING id, employee_id, first_name, last_name, email, role, phone, department_id, is_active`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Staff member not found');
  await auditFromRequest(req, 'update', 'staff', id, { fields: updates.filter((f) => f !== 'password_hash') });
  res.json({ success: true, data: rows[0], message: 'Staff member updated successfully' });
}

export async function deleteUser(req, res) {
  const id = Number(req.params.id);
  if (id === req.user.id) throw ApiError.badRequest('You cannot deactivate your own account');
  const { rows } = await query('UPDATE users SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  if (!rows[0]) throw ApiError.notFound('Staff member not found');
  await auditFromRequest(req, 'deactivate', 'staff', id, null);
  res.json({ success: true, message: 'Staff member deactivated' });
}

export async function listAttendance(req, res) {
  const params = [];
  const conditions = [];
  if (req.query.date) {
    params.push(req.query.date);
    conditions.push(`a.attendance_date = $${params.length}`);
  }
  if (req.query.from) {
    params.push(req.query.from);
    conditions.push(`a.attendance_date >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    conditions.push(`a.attendance_date <= $${params.length}`);
  }
  if (req.query.userId) {
    params.push(Number(req.query.userId));
    conditions.push(`a.user_id = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT a.*, u.first_name || ' ' || u.last_name AS user_name, u.role, u.employee_id
     FROM attendance a JOIN users u ON u.id = a.user_id
     ${where} ORDER BY a.attendance_date DESC, u.first_name LIMIT 500`,
    params,
  );
  res.json({ success: true, data: rows });
}

export async function saveAttendance(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO attendance (user_id, attendance_date, check_in, check_out, status, notes, recorded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     ON CONFLICT (user_id, attendance_date)
     DO UPDATE SET check_in = EXCLUDED.check_in, check_out = EXCLUDED.check_out,
       status = EXCLUDED.status, notes = EXCLUDED.notes, recorded_by = EXCLUDED.recorded_by
     RETURNING *`,
    [body.user_id, body.attendance_date, body.check_in || null, body.check_out || null,
      body.status, body.notes || null, req.user.id],
  );
  await auditFromRequest(req, 'save', 'staff', body.user_id, { date: body.attendance_date, status: body.status });
  res.json({ success: true, data: rows[0], message: 'Attendance saved' });
}

export async function listShifts(req, res) {
  const params = [];
  const conditions = [];
  if (req.query.from) {
    params.push(req.query.from);
    conditions.push(`s.shift_date >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    conditions.push(`s.shift_date <= $${params.length}`);
  }
  if (req.query.userId) {
    params.push(Number(req.query.userId));
    conditions.push(`s.user_id = $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(
    `SELECT s.*, u.first_name || ' ' || u.last_name AS user_name, u.role, u.employee_id, w.name AS ward_name
     FROM shifts s JOIN users u ON u.id = s.user_id LEFT JOIN wards w ON w.id = s.ward_id
     ${where} ORDER BY s.shift_date, s.start_time LIMIT 1000`,
    params,
  );
  res.json({ success: true, data: rows });
}

export async function createShift(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO shifts (user_id, shift_date, shift_type, start_time, end_time, ward_id, status, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [body.user_id, body.shift_date, body.shift_type, body.start_time, body.end_time,
      body.ward_id || null, body.status || 'scheduled', body.notes || null, req.user.id],
  );
  await auditFromRequest(req, 'create', 'staff', rows[0].id, { type: 'shift', date: body.shift_date });
  res.status(201).json({ success: true, data: rows[0], message: 'Shift added to roster' });
}

export async function updateShift(req, res) {
  const id = Number(req.params.id);
  const allowed = ['user_id', 'shift_date', 'shift_type', 'start_time', 'end_time', 'ward_id', 'status', 'notes'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE shifts SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Shift not found');
  await auditFromRequest(req, 'update', 'staff', id, { type: 'shift' });
  res.json({ success: true, data: rows[0], message: 'Shift updated' });
}

export async function deleteShift(req, res) {
  const { rowCount } = await query('DELETE FROM shifts WHERE id = $1', [Number(req.params.id)]);
  if (!rowCount) throw ApiError.notFound('Shift not found');
  await auditFromRequest(req, 'delete', 'staff', Number(req.params.id), { type: 'shift' });
  res.json({ success: true, message: 'Shift removed' });
}

export async function listSchedules(req, res) {
  const params = [];
  let where = '';
  if (req.query.doctorId) {
    params.push(Number(req.query.doctorId));
    where = 'WHERE ds.doctor_id = $1';
  }
  const { rows } = await query(
    `SELECT ds.*, u.first_name || ' ' || u.last_name AS doctor_name
     FROM doctor_schedules ds JOIN users u ON u.id = ds.doctor_id
     ${where} ORDER BY ds.doctor_id, ds.day_of_week, ds.start_time`,
    params,
  );
  res.json({ success: true, data: rows });
}

export async function createSchedule(req, res) {
  const body = req.body;
  if (body.end_time <= body.start_time) throw ApiError.badRequest('End time must be after start time');
  const { rows } = await query(
    `INSERT INTO doctor_schedules (doctor_id, day_of_week, start_time, end_time, slot_minutes, max_patients, room_no, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [body.doctor_id, body.day_of_week, body.start_time, body.end_time, body.slot_minutes,
      body.max_patients || 20, body.room_no || null, body.is_active ?? true],
  );
  await auditFromRequest(req, 'create', 'staff', rows[0].id, { type: 'doctor_schedule' });
  res.status(201).json({ success: true, data: rows[0], message: 'Schedule added' });
}

export async function updateSchedule(req, res) {
  const id = Number(req.params.id);
  const allowed = ['doctor_id', 'day_of_week', 'start_time', 'end_time', 'slot_minutes', 'max_patients', 'room_no', 'is_active'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE doctor_schedules SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Schedule not found');
  await auditFromRequest(req, 'update', 'staff', id, { type: 'doctor_schedule' });
  res.json({ success: true, data: rows[0], message: 'Schedule updated' });
}

export async function deleteSchedule(req, res) {
  const { rowCount } = await query('DELETE FROM doctor_schedules WHERE id = $1', [Number(req.params.id)]);
  if (!rowCount) throw ApiError.notFound('Schedule not found');
  await auditFromRequest(req, 'delete', 'staff', Number(req.params.id), { type: 'doctor_schedule' });
  res.json({ success: true, message: 'Schedule deleted' });
}
