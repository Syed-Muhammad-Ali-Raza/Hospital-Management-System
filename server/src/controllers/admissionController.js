import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { auditFromRequest } from '../services/auditService.js';
import { insertInvoice } from '../services/billingService.js';
import { addDaysISO, todayISO } from '../utils/date.js';

export async function listAdmissions(req, res) {
  const params = [];
  const conditions = [];
  if (req.query.status && req.query.status !== 'all') {
    params.push(req.query.status);
    conditions.push(`ad.status = $${params.length}`);
  }
  if (req.query.patientId) {
    params.push(Number(req.query.patientId));
    conditions.push(`ad.patient_id = $${params.length}`);
  }
  if (req.query.wardId) {
    params.push(Number(req.query.wardId));
    conditions.push(`ad.ward_id = $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(p.first_name || ' ' || p.last_name ILIKE $${params.length} OR p.patient_code ILIKE $${params.length} OR ad.admission_no ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(`
    SELECT ad.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone,
      u.first_name || ' ' || u.last_name AS doctor_name, b.bed_number, r.room_number, w.name AS ward_name
    FROM admissions ad
    JOIN patients p ON p.id = ad.patient_id
    JOIN users u ON u.id = ad.doctor_id
    LEFT JOIN beds b ON b.id = ad.bed_id
    LEFT JOIN rooms r ON r.id = b.room_id
    LEFT JOIN wards w ON w.id = ad.ward_id
    ${where} ORDER BY ad.admitted_at DESC LIMIT 500
  `, params);
  res.json({ success: true, data: rows });
}

export async function getAdmission(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(`
    SELECT ad.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone,
      p.date_of_birth, p.gender, u.first_name || ' ' || u.last_name AS doctor_name,
      b.bed_number, r.room_number, r.daily_rate, w.name AS ward_name
    FROM admissions ad JOIN patients p ON p.id = ad.patient_id JOIN users u ON u.id = ad.doctor_id
    LEFT JOIN beds b ON b.id = ad.bed_id LEFT JOIN rooms r ON r.id = b.room_id LEFT JOIN wards w ON w.id = ad.ward_id
    WHERE ad.id = $1
  `, [id]);
  if (!rows[0]) throw ApiError.notFound('Admission not found');
  const transfers = await query(`
    SELECT bt.*, fb.bed_number AS from_bed, tb.bed_number AS to_bed,
      u.first_name || ' ' || u.last_name AS transferred_by_name
    FROM bed_transfers bt LEFT JOIN beds fb ON fb.id = bt.from_bed_id LEFT JOIN beds tb ON tb.id = bt.to_bed_id
    LEFT JOIN users u ON u.id = bt.transferred_by WHERE bt.admission_id = $1 ORDER BY bt.transferred_at
  `, [id]);
  res.json({ success: true, data: { ...rows[0], transfers: transfers.rows } });
}

export async function admitPatient(req, res) {
  const body = req.body;
  const result = await withTransaction(async (client) => {
    const patient = await client.query('SELECT id FROM patients WHERE id = $1 AND is_active = TRUE', [body.patient_id]);
    if (!patient.rows[0]) throw ApiError.badRequest('Select an active patient');
    const doctor = await client.query("SELECT id FROM users WHERE id = $1 AND role = 'doctor' AND is_active = TRUE", [body.doctor_id]);
    if (!doctor.rows[0]) throw ApiError.badRequest('Select an active doctor');
    const bed = await client.query(`
      SELECT b.*, r.ward_id FROM beds b JOIN rooms r ON r.id = b.room_id WHERE b.id = $1 FOR UPDATE
    `, [body.bed_id]);
    if (!bed.rows[0]) throw ApiError.badRequest('Select a valid bed');
    if (bed.rows[0].status !== 'available') throw ApiError.conflict('This bed is no longer available');
    const activeAdmission = await client.query(
      "SELECT id FROM admissions WHERE patient_id = $1 AND status = 'admitted'", [body.patient_id],
    );
    if (activeAdmission.rows[0]) throw ApiError.conflict('This patient is already admitted');

    await client.query("UPDATE beds SET status = 'occupied' WHERE id = $1", [body.bed_id]);
    const { rows } = await client.query(
      `INSERT INTO admissions (patient_id, doctor_id, bed_id, ward_id, admitted_at, reason, diagnosis, notes, created_by)
       VALUES ($1,$2,$3,$4,COALESCE($5, NOW()),$6,$7,$8,$9) RETURNING *`,
      [body.patient_id, body.doctor_id, body.bed_id, bed.rows[0].ward_id, body.admitted_at || null,
        body.reason || null, body.diagnosis || null, body.notes || null, req.user.id],
    );
    return rows[0];
  });
  await auditFromRequest(req, 'admit', 'beds', result.id, { admission_no: result.admission_no });
  res.status(201).json({ success: true, data: result, message: 'Patient admitted successfully' });
}

export async function updateAdmission(req, res) {
  const id = Number(req.params.id);
  const allowed = ['reason', 'diagnosis', 'notes'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] || null);
  params.push(id);
  const { rows } = await query(
    `UPDATE admissions SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Admission not found');
  await auditFromRequest(req, 'update', 'beds', id, { type: 'admission' });
  res.json({ success: true, data: rows[0], message: 'Admission updated' });
}

export async function transferPatient(req, res) {
  const id = Number(req.params.id);
  const result = await withTransaction(async (client) => {
    const admissionResult = await client.query('SELECT * FROM admissions WHERE id = $1 FOR UPDATE', [id]);
    const admission = admissionResult.rows[0];
    if (!admission) throw ApiError.notFound('Admission not found');
    if (admission.status !== 'admitted') throw ApiError.badRequest('Only active admissions can be transferred');
    const newBed = await client.query(`
      SELECT b.*, r.ward_id FROM beds b JOIN rooms r ON r.id = b.room_id WHERE b.id = $1 FOR UPDATE
    `, [req.body.bed_id]);
    if (!newBed.rows[0]) throw ApiError.badRequest('Select a valid bed');
    if (newBed.rows[0].status !== 'available') throw ApiError.conflict('The destination bed is not available');
    if (admission.bed_id === req.body.bed_id) throw ApiError.badRequest('Patient is already in this bed');
    await client.query("UPDATE beds SET status = 'available' WHERE id = $1", [admission.bed_id]);
    await client.query("UPDATE beds SET status = 'occupied' WHERE id = $1", [req.body.bed_id]);
    await client.query('UPDATE admissions SET bed_id = $1, ward_id = $2 WHERE id = $3', [req.body.bed_id, newBed.rows[0].ward_id, id]);
    await client.query(
      `INSERT INTO bed_transfers (admission_id, from_bed_id, to_bed_id, reason, transferred_by)
       VALUES ($1,$2,$3,$4,$5)`,
      [id, admission.bed_id, req.body.bed_id, req.body.reason || null, req.user.id],
    );
    return { admission, newBed: newBed.rows[0] };
  });
  await auditFromRequest(req, 'transfer', 'beds', id, { from: result.admission.bed_id, to: result.newBed.id });
  res.json({ success: true, message: 'Patient transferred successfully' });
}

export async function dischargePatient(req, res) {
  const id = Number(req.params.id);
  const result = await withTransaction(async (client) => {
    const admissionResult = await client.query(`
      SELECT ad.*, b.daily_rate, r.daily_rate AS room_rate FROM admissions ad
      LEFT JOIN beds b ON b.id = ad.bed_id LEFT JOIN rooms r ON r.id = b.room_id
      WHERE ad.id = $1 FOR UPDATE
    `, [id]);
    const admission = admissionResult.rows[0];
    if (!admission) throw ApiError.notFound('Admission not found');
    if (admission.status !== 'admitted') throw ApiError.badRequest('Only active admissions can be discharged');

    const dischargedAt = req.body.discharged_at || new Date().toISOString();
    await client.query(
      `UPDATE admissions SET status = 'discharged', discharged_at = $1, discharge_summary = $2,
        diagnosis = COALESCE($3, diagnosis) WHERE id = $4`,
      [dischargedAt, req.body.discharge_summary, req.body.diagnosis || null, id],
    );
    if (admission.bed_id) {
      await client.query("UPDATE beds SET status = 'available' WHERE id = $1", [admission.bed_id]);
    }

    let invoice = null;
    const existingInvoice = await client.query(
      "SELECT id FROM invoices WHERE admission_id = $1 AND status <> 'cancelled'", [id],
    );
    if (!existingInvoice.rows[0] && admission.bed_id) {
      const days = Math.max(1, Math.ceil((new Date(dischargedAt) - new Date(admission.admitted_at)) / (1000 * 60 * 60 * 24)));
      const rate = Number(admission.bed_rate || admission.room_rate || 0);
      if (rate > 0) {
        invoice = await insertInvoice(client, {
          patientId: admission.patient_id,
          admissionId: id,
          invoiceDate: todayISO(),
          dueDate: addDaysISO(7),
          notes: `Room charges for ${days} day(s) of admission ${admission.admission_no}`,
          createdBy: req.user.id,
          items: [{
            item_type: 'room',
            description: `Room charge - ${days} day(s)`,
            quantity: days,
            unit_price: rate,
          }],
        });
      }
    }
    return { admission, invoice };
  });
  await auditFromRequest(req, 'discharge', 'beds', id, { invoice_id: result.invoice?.id || null });
  res.json({
    success: true,
    data: { admission_id: id, invoice: result.invoice },
    message: result.invoice ? 'Patient discharged and room invoice generated' : 'Patient discharged successfully',
  });
}
