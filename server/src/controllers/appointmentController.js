import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { auditFromRequest } from '../services/auditService.js';

const appointmentSelect = `
  SELECT a.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone,
         u.first_name || ' ' || u.last_name AS doctor_name, d.name AS department_name
  FROM appointments a
  JOIN patients p ON p.id = a.patient_id
  JOIN users u ON u.id = a.doctor_id
  LEFT JOIN departments d ON d.id = a.department_id
`;

function addMinutes(time, minutes) {
  const [hours, mins] = String(time).slice(0, 5).split(':').map(Number);
  const total = hours * 60 + mins + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export async function listAppointments(req, res) {
  const { page, limit, offset } = getPagination(req.query, 20, 500);
  const params = [];
  const conditions = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (req.query.search) {
    const term = add(`%${String(req.query.search).trim()}%`);
    conditions.push(`(p.first_name || ' ' || p.last_name ILIKE ${term} OR p.patient_code ILIKE ${term} OR a.appointment_no ILIKE ${term} OR u.first_name || ' ' || u.last_name ILIKE ${term})`);
  }
  if (req.query.status && req.query.status !== 'all') conditions.push(`a.status = ${add(req.query.status)}`);
  if (req.query.doctorId) conditions.push(`a.doctor_id = ${add(Number(req.query.doctorId))}`);
  if (req.query.patientId) conditions.push(`a.patient_id = ${add(Number(req.query.patientId))}`);
  if (req.query.date) conditions.push(`a.appointment_date = ${add(req.query.date)}`);
  if (req.query.from) conditions.push(`a.appointment_date >= ${add(req.query.from)}`);
  if (req.query.to) conditions.push(`a.appointment_date <= ${add(req.query.to)}`);
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const count = await query(`SELECT COUNT(*)::int AS total FROM appointments a
    JOIN patients p ON p.id = a.patient_id JOIN users u ON u.id = a.doctor_id ${where}`, params);
  params.push(limit, offset);
  const { rows } = await query(
    `${appointmentSelect} ${where} ORDER BY a.appointment_date DESC, a.start_time DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ success: true, data: rows, pagination: paginationMeta(count.rows[0].total, page, limit) });
}

export async function getAppointment(req, res) {
  const { rows } = await query(`${appointmentSelect} WHERE a.id = $1`, [Number(req.params.id)]);
  if (!rows[0]) throw ApiError.notFound('Appointment not found');
  res.json({ success: true, data: rows[0] });
}

export async function getSlots(req, res) {
  const doctorId = Number(req.query.doctorId);
  const date = req.query.date;
  if (!doctorId || !date) throw ApiError.badRequest('Doctor and date are required');
  const dayOfWeek = new Date(`${date}T12:00:00`).getDay();
  const schedules = await query(
    'SELECT * FROM doctor_schedules WHERE doctor_id = $1 AND day_of_week = $2 AND is_active = TRUE ORDER BY start_time',
    [doctorId, dayOfWeek],
  );
  const booked = await query(
    `SELECT start_time FROM appointments WHERE doctor_id = $1 AND appointment_date = $2 AND status IN ('scheduled','completed')`,
    [doctorId, date],
  );
  const bookedTimes = new Set(booked.rows.map((row) => String(row.start_time).slice(0, 5)));
  const slots = [];
  for (const schedule of schedules.rows) {
    const slotMinutes = schedule.slot_minutes;
    let cursor = schedule.start_time;
    for (let guard = 0; guard < 100 && cursor < schedule.end_time; guard += 1) {
      const start = String(cursor).slice(0, 5);
      const end = addMinutes(start, slotMinutes);
      if (end > String(schedule.end_time).slice(0, 5)) break;
      slots.push({ startTime: start, endTime: end, available: !bookedTimes.has(start), roomNo: schedule.room_no });
      cursor = end;
    }
  }
  res.json({ success: true, data: { date, dayOfWeek, slots } });
}

export async function createAppointment(req, res) {
  const body = req.body;
  const doctor = await query("SELECT id FROM users WHERE id = $1 AND role = 'doctor' AND is_active = TRUE", [body.doctor_id]);
  if (!doctor.rows[0]) throw ApiError.badRequest('Select an active doctor');
  const patient = await query('SELECT id FROM patients WHERE id = $1 AND is_active = TRUE', [body.patient_id]);
  if (!patient.rows[0]) throw ApiError.badRequest('Select an active patient');

  const conflict = await query(
    `SELECT id FROM appointments WHERE doctor_id = $1 AND appointment_date = $2 AND start_time = $3 AND status IN ('scheduled','completed')`,
    [body.doctor_id, body.appointment_date, body.start_time],
  );
  if (conflict.rows[0]) throw ApiError.conflict('This doctor already has an appointment at that time');
  const endTime = body.end_time || addMinutes(body.start_time, 30);

  const { rows } = await query(
    `INSERT INTO appointments (patient_id, doctor_id, department_id, appointment_date, start_time, end_time, type, reason, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [body.patient_id, body.doctor_id, body.department_id || null, body.appointment_date, body.start_time,
      endTime, body.type, body.reason || null, body.notes || null, req.user.id],
  );
  await auditFromRequest(req, 'create', 'appointments', rows[0].id, { appointment_no: rows[0].appointment_no });
  res.status(201).json({ success: true, data: rows[0], message: 'Appointment booked successfully' });
}

export async function updateAppointment(req, res) {
  const id = Number(req.params.id);
  const existing = await query('SELECT * FROM appointments WHERE id = $1', [id]);
  if (!existing.rows[0]) throw ApiError.notFound('Appointment not found');
  const allowed = ['patient_id', 'doctor_id', 'department_id', 'appointment_date', 'start_time', 'end_time', 'type', 'reason', 'notes', 'status', 'cancel_reason'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const merged = { ...existing.rows[0], ...req.body };
  if (['scheduled', 'completed'].includes(merged.status)) {
    const conflict = await query(
      `SELECT id FROM appointments WHERE doctor_id = $1 AND appointment_date = $2 AND start_time = $3
       AND status IN ('scheduled','completed') AND id <> $4`,
      [merged.doctor_id, merged.appointment_date, merged.start_time, id],
    );
    if (conflict.rows[0]) throw ApiError.conflict('This doctor already has an appointment at that time');
  }
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE appointments SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  await auditFromRequest(req, 'update', 'appointments', id, { fields: updates });
  res.json({ success: true, data: rows[0], message: 'Appointment updated successfully' });
}

export async function updateAppointmentStatus(req, res) {
  const id = Number(req.params.id);
  const { status, cancel_reason: cancelReason } = req.body;
  if (!['scheduled', 'completed', 'cancelled', 'no_show'].includes(status)) {
    throw ApiError.badRequest('Invalid appointment status');
  }
  const { rows } = await query(
    'UPDATE appointments SET status = $1, cancel_reason = $2 WHERE id = $3 RETURNING *',
    [status, cancelReason || null, id],
  );
  if (!rows[0]) throw ApiError.notFound('Appointment not found');
  await auditFromRequest(req, 'status', 'appointments', id, { status });
  res.json({ success: true, data: rows[0], message: `Appointment marked ${status.replace('_', ' ')}` });
}

export async function cancelAppointment(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(
    "UPDATE appointments SET status = 'cancelled', cancel_reason = COALESCE($1, cancel_reason) WHERE id = $2 RETURNING *",
    [req.body.reason || null, id],
  );
  if (!rows[0]) throw ApiError.notFound('Appointment not found');
  await auditFromRequest(req, 'cancel', 'appointments', id, null);
  res.json({ success: true, data: rows[0], message: 'Appointment cancelled' });
}
