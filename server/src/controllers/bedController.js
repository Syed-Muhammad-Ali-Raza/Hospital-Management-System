import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { auditFromRequest } from '../services/auditService.js';

export async function listWards(_req, res) {
  const { rows } = await query(`
    SELECT w.*,
      (SELECT COUNT(*)::int FROM rooms r WHERE r.ward_id = w.id) AS room_count,
      (SELECT COUNT(*)::int FROM beds b JOIN rooms r ON r.id = b.room_id WHERE r.ward_id = w.id) AS bed_count,
      (SELECT COUNT(*)::int FROM beds b JOIN rooms r ON r.id = b.room_id WHERE r.ward_id = w.id AND b.status = 'available') AS available_beds,
      (SELECT COUNT(*)::int FROM beds b JOIN rooms r ON r.id = b.room_id WHERE r.ward_id = w.id AND b.status = 'occupied') AS occupied_beds
    FROM wards w ORDER BY w.name
  `);
  res.json({ success: true, data: rows });
}

export async function createWard(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO wards (name, ward_type, floor, capacity, phone, description, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [body.name, body.ward_type, body.floor || null, body.capacity, body.phone || null, body.description || null, body.is_active ?? true],
  );
  await auditFromRequest(req, 'create', 'beds', rows[0].id, { type: 'ward', name: body.name });
  res.status(201).json({ success: true, data: rows[0], message: 'Ward created' });
}

export async function updateWard(req, res) {
  const id = Number(req.params.id);
  const allowed = ['name', 'ward_type', 'floor', 'capacity', 'phone', 'description', 'is_active'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE wards SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Ward not found');
  await auditFromRequest(req, 'update', 'beds', id, { type: 'ward' });
  res.json({ success: true, data: rows[0], message: 'Ward updated' });
}

export async function deleteWard(req, res) {
  const id = Number(req.params.id);
  const beds = await query(`
    SELECT COUNT(*)::int AS count FROM beds b JOIN rooms r ON r.id = b.room_id WHERE r.ward_id = $1
  `, [id]);
  if (beds.rows[0].count > 0) {
    const { rows } = await query('UPDATE wards SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
    if (!rows[0]) throw ApiError.notFound('Ward not found');
    await auditFromRequest(req, 'deactivate', 'beds', id, { type: 'ward' });
    return res.json({ success: true, message: 'Ward has rooms and was deactivated instead of deleted' });
  }
  const { rowCount } = await query('DELETE FROM wards WHERE id = $1', [id]);
  if (!rowCount) throw ApiError.notFound('Ward not found');
  await auditFromRequest(req, 'delete', 'beds', id, { type: 'ward' });
  return res.json({ success: true, message: 'Ward deleted' });
}

export async function listRooms(req, res) {
  const params = [];
  let where = '';
  if (req.query.wardId) {
    params.push(Number(req.query.wardId));
    where = 'WHERE r.ward_id = $1';
  }
  const { rows } = await query(`
    SELECT r.*, w.name AS ward_name,
      (SELECT COUNT(*)::int FROM beds b WHERE b.room_id = r.id) AS bed_count,
      (SELECT COUNT(*)::int FROM beds b WHERE b.room_id = r.id AND b.status = 'available') AS available_beds
    FROM rooms r JOIN wards w ON w.id = r.ward_id ${where} ORDER BY w.name, r.room_number
  `, params);
  res.json({ success: true, data: rows });
}

export async function createRoom(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO rooms (ward_id, room_number, room_type, daily_rate, status)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [body.ward_id, body.room_number, body.room_type, body.daily_rate, body.status || 'active'],
  );
  await auditFromRequest(req, 'create', 'beds', rows[0].id, { type: 'room', room: body.room_number });
  res.status(201).json({ success: true, data: rows[0], message: 'Room created' });
}

export async function updateRoom(req, res) {
  const id = Number(req.params.id);
  const allowed = ['ward_id', 'room_number', 'room_type', 'daily_rate', 'status'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE rooms SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Room not found');
  await auditFromRequest(req, 'update', 'beds', id, { type: 'room' });
  res.json({ success: true, data: rows[0], message: 'Room updated' });
}

export async function deleteRoom(req, res) {
  const id = Number(req.params.id);
  const beds = await query('SELECT COUNT(*)::int AS count FROM beds WHERE room_id = $1', [id]);
  if (beds.rows[0].count > 0) throw ApiError.conflict('Remove the beds in this room before deleting it');
  const { rowCount } = await query('DELETE FROM rooms WHERE id = $1', [id]);
  if (!rowCount) throw ApiError.notFound('Room not found');
  await auditFromRequest(req, 'delete', 'beds', id, { type: 'room' });
  res.json({ success: true, message: 'Room deleted' });
}

export async function listBeds(req, res) {
  const params = [];
  const conditions = [];
  if (req.query.wardId) {
    params.push(Number(req.query.wardId));
    conditions.push(`w.id = $${params.length}`);
  }
  if (req.query.roomId) {
    params.push(Number(req.query.roomId));
    conditions.push(`r.id = $${params.length}`);
  }
  if (req.query.status && req.query.status !== 'all') {
    params.push(req.query.status);
    conditions.push(`b.status = $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(b.bed_number ILIKE $${params.length} OR r.room_number ILIKE $${params.length} OR w.name ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(`
    SELECT b.*, r.room_number, r.room_type, r.ward_id, w.name AS ward_name, w.ward_type,
      a.id AS admission_id, p.patient_code, p.first_name || ' ' || p.last_name AS patient_name
    FROM beds b
    JOIN rooms r ON r.id = b.room_id
    JOIN wards w ON w.id = r.ward_id
    LEFT JOIN admissions a ON a.bed_id = b.id AND a.status = 'admitted'
    LEFT JOIN patients p ON p.id = a.patient_id
    ${where} ORDER BY w.name, r.room_number, b.bed_number
  `, params);
  res.json({ success: true, data: rows });
}

export async function createBed(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO beds (room_id, bed_number, bed_type, status, daily_rate, notes)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [body.room_id, body.bed_number, body.bed_type, body.status, body.daily_rate, body.notes || null],
  );
  await auditFromRequest(req, 'create', 'beds', rows[0].id, { type: 'bed', bed: body.bed_number });
  res.status(201).json({ success: true, data: rows[0], message: 'Bed created' });
}

export async function updateBed(req, res) {
  const id = Number(req.params.id);
  const allowed = ['room_id', 'bed_number', 'bed_type', 'status', 'daily_rate', 'notes'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  if (req.body.status && req.body.status !== 'occupied') {
    const active = await query("SELECT id FROM admissions WHERE bed_id = $1 AND status = 'admitted'", [id]);
    if (active.rows[0] && req.body.status !== 'occupied') {
      throw ApiError.conflict('This bed has an active admission. Discharge or transfer the patient first.');
    }
  }
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE beds SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Bed not found');
  await auditFromRequest(req, 'update', 'beds', id, { type: 'bed' });
  res.json({ success: true, data: rows[0], message: 'Bed updated' });
}

export async function deleteBed(req, res) {
  const id = Number(req.params.id);
  const active = await query("SELECT id FROM admissions WHERE bed_id = $1 AND status = 'admitted'", [id]);
  if (active.rows[0]) throw ApiError.conflict('This bed is occupied and cannot be deleted');
  const { rowCount } = await query('DELETE FROM beds WHERE id = $1', [id]);
  if (!rowCount) throw ApiError.notFound('Bed not found');
  await auditFromRequest(req, 'delete', 'beds', id, { type: 'bed' });
  res.json({ success: true, message: 'Bed deleted' });
}

export async function bedAvailability(_req, res) {
  const { rows } = await query(`
    SELECT w.id AS ward_id, w.name AS ward_name, w.ward_type,
      COUNT(b.id)::int AS total_beds,
      COUNT(b.id) FILTER (WHERE b.status = 'available')::int AS available,
      COUNT(b.id) FILTER (WHERE b.status = 'occupied')::int AS occupied,
      COUNT(b.id) FILTER (WHERE b.status = 'maintenance')::int AS maintenance,
      COUNT(b.id) FILTER (WHERE b.status = 'reserved')::int AS reserved
    FROM wards w LEFT JOIN rooms r ON r.ward_id = w.id LEFT JOIN beds b ON b.room_id = r.id
    WHERE w.is_active = TRUE GROUP BY w.id ORDER BY w.name
  `);
  const totals = rows.reduce((acc, row) => ({
    total: acc.total + row.total_beds,
    available: acc.available + row.available,
    occupied: acc.occupied + row.occupied,
    maintenance: acc.maintenance + row.maintenance,
    reserved: acc.reserved + row.reserved,
  }), { total: 0, available: 0, occupied: 0, maintenance: 0, reserved: 0 });
  res.json({ success: true, data: { wards: rows, totals } });
}
