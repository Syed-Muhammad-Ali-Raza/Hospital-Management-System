import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { auditFromRequest } from '../services/auditService.js';
import { dispensePrescription as dispensePrescriptionService } from '../services/pharmacyService.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

export async function listVisits(req, res) {
  const params = [];
  const conditions = [];
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(p.first_name || ' ' || p.last_name ILIKE $${params.length} OR p.patient_code ILIKE $${params.length} OR v.visit_no ILIKE $${params.length} OR v.diagnosis ILIKE $${params.length})`);
  }
  if (req.query.patientId) {
    params.push(Number(req.query.patientId));
    conditions.push(`v.patient_id = $${params.length}`);
  }
  if (req.query.doctorId) {
    params.push(Number(req.query.doctorId));
    conditions.push(`v.doctor_id = $${params.length}`);
  }
  if (req.query.from) {
    params.push(req.query.from);
    conditions.push(`v.visit_date >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    conditions.push(`v.visit_date <= $${params.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(`
    SELECT v.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code,
      u.first_name || ' ' || u.last_name AS doctor_name,
      (SELECT COUNT(*)::int FROM prescriptions pr WHERE pr.visit_id = v.id) AS prescription_count
    FROM opd_visits v JOIN patients p ON p.id = v.patient_id JOIN users u ON u.id = v.doctor_id
    ${where} ORDER BY v.visit_date DESC, v.created_at DESC LIMIT 500
  `, params);
  res.json({ success: true, data: rows });
}

export async function getVisit(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(`
    SELECT v.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone,
      p.date_of_birth, p.gender, p.allergies, u.first_name || ' ' || u.last_name AS doctor_name
    FROM opd_visits v JOIN patients p ON p.id = v.patient_id JOIN users u ON u.id = v.doctor_id WHERE v.id = $1
  `, [id]);
  if (!rows[0]) throw ApiError.notFound('Visit not found');
  const prescriptions = await query(`
    SELECT pr.*, (SELECT json_agg(json_build_object(
        'id', pi.id, 'medicine_id', pi.medicine_id, 'medicine_name', m.name, 'dosage', pi.dosage,
        'frequency', pi.frequency, 'duration_days', pi.duration_days, 'quantity', pi.quantity,
        'instructions', pi.instructions, 'unit', m.unit, 'selling_price', m.selling_price
      ) ORDER BY pi.id) FROM prescription_items pi JOIN medicines m ON m.id = pi.medicine_id WHERE pi.prescription_id = pr.id) AS items
    FROM prescriptions pr WHERE pr.visit_id = $1 ORDER BY pr.created_at DESC
  `, [id]);
  res.json({ success: true, data: { ...rows[0], prescriptions: prescriptions.rows } });
}

async function createPrescriptionRecord(client, data, userId) {
  const { rows } = await client.query(
    `INSERT INTO prescriptions (patient_id, doctor_id, visit_id, admission_id, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [data.patient_id, data.doctor_id, data.visit_id || null, data.admission_id || null, data.notes || null, userId],
  );
  const prescription = rows[0];
  for (const item of data.items) {
    const medicine = await client.query('SELECT id FROM medicines WHERE id = $1 AND is_active = TRUE', [item.medicine_id]);
    if (!medicine.rows[0]) throw ApiError.badRequest('One of the selected medicines is unavailable');
    await client.query(
      `INSERT INTO prescription_items (prescription_id, medicine_id, dosage, frequency, duration_days, quantity, instructions)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [prescription.id, item.medicine_id, item.dosage || null, item.frequency || null,
        item.duration_days, item.quantity, item.instructions || null],
    );
  }
  return prescription;
}

export async function createVisit(req, res) {
  const body = req.body;
  const result = await withTransaction(async (client) => {
    const patient = await client.query('SELECT id FROM patients WHERE id = $1 AND is_active = TRUE', [body.patient_id]);
    if (!patient.rows[0]) throw ApiError.badRequest('Select an active patient');
    const doctor = await client.query("SELECT id FROM users WHERE id = $1 AND role = 'doctor' AND is_active = TRUE", [body.doctor_id]);
    if (!doctor.rows[0]) throw ApiError.badRequest('Select an active doctor');
    const { rows } = await client.query(
      `INSERT INTO opd_visits (patient_id, doctor_id, appointment_id, admission_id, visit_date,
        chief_complaint, diagnosis, notes, vitals, fee, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [body.patient_id, body.doctor_id, body.appointment_id || null, body.admission_id || null,
        body.visit_date, body.chief_complaint || null, body.diagnosis || null, body.notes || null,
        JSON.stringify(body.vitals || {}), body.fee || 0, body.status, req.user.id],
    );
    const visit = rows[0];
    let prescription = null;
    if (body.prescription_items?.length) {
      prescription = await createPrescriptionRecord(client, {
        patient_id: body.patient_id,
        doctor_id: body.doctor_id,
        visit_id: visit.id,
        admission_id: body.admission_id || null,
        notes: body.prescription_notes || null,
        items: body.prescription_items,
      }, req.user.id);
    }
    if (body.appointment_id) {
      await client.query("UPDATE appointments SET status = 'completed' WHERE id = $1", [body.appointment_id]);
    }
    return { visit, prescription };
  });
  await auditFromRequest(req, 'create', 'opd_ipd', result.visit.id, { visit_no: result.visit.visit_no });
  res.status(201).json({ success: true, data: result, message: 'Consultation saved successfully' });
}

export async function updateVisit(req, res) {
  const id = Number(req.params.id);
  const allowed = ['chief_complaint', 'diagnosis', 'notes', 'vitals', 'fee', 'status'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => field === 'vitals' ? JSON.stringify(req.body[field] || {}) : (req.body[field] ?? null));
  params.push(id);
  const { rows } = await query(
    `UPDATE opd_visits SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Visit not found');
  await auditFromRequest(req, 'update', 'opd_ipd', id, { type: 'visit' });
  res.json({ success: true, data: rows[0], message: 'Consultation updated' });
}

export async function listPrescriptions(req, res) {
  const { page, limit, offset } = getPagination(req.query, 20, 500);
  const params = [];
  const conditions = [];
  if (req.query.status && req.query.status !== 'all') {
    params.push(req.query.status);
    conditions.push(`pr.status = $${params.length}`);
  }
  if (req.query.patientId) {
    params.push(Number(req.query.patientId));
    conditions.push(`pr.patient_id = $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(p.first_name || ' ' || p.last_name ILIKE $${params.length} OR p.patient_code ILIKE $${params.length} OR pr.prescription_no ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await query(`SELECT COUNT(*)::int AS total FROM prescriptions pr JOIN patients p ON p.id = pr.patient_id ${where}`, params);
  params.push(limit, offset);
  const { rows } = await query(`
    SELECT pr.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code,
      u.first_name || ' ' || u.last_name AS doctor_name,
      (SELECT COUNT(*)::int FROM prescription_items pi WHERE pi.prescription_id = pr.id) AS item_count,
      (SELECT COALESCE(SUM(pi.quantity * m.selling_price), 0)::numeric FROM prescription_items pi JOIN medicines m ON m.id = pi.medicine_id WHERE pi.prescription_id = pr.id) AS total
    FROM prescriptions pr JOIN patients p ON p.id = pr.patient_id JOIN users u ON u.id = pr.doctor_id
    ${where} ORDER BY pr.created_at DESC LIMIT $${params.length - 1} OFFSET $${params.length}
  `, params);
  res.json({ success: true, data: rows, pagination: paginationMeta(count.rows[0].total, page, limit) });
}

export async function getPrescription(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(`
    SELECT pr.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone,
      p.allergies, u.first_name || ' ' || u.last_name AS doctor_name
    FROM prescriptions pr JOIN patients p ON p.id = pr.patient_id JOIN users u ON u.id = pr.doctor_id WHERE pr.id = $1
  `, [id]);
  if (!rows[0]) throw ApiError.notFound('Prescription not found');
  const items = await query(`
    SELECT pi.*, m.name AS medicine_name, m.unit, m.selling_price, m.stock_quantity, m.generic_name
    FROM prescription_items pi JOIN medicines m ON m.id = pi.medicine_id WHERE pi.prescription_id = $1 ORDER BY pi.id
  `, [id]);
  res.json({ success: true, data: { ...rows[0], items: items.rows } });
}

export async function createPrescription(req, res) {
  const body = req.body;
  const prescription = await withTransaction(async (client) => {
    const patient = await client.query('SELECT id FROM patients WHERE id = $1 AND is_active = TRUE', [body.patient_id]);
    if (!patient.rows[0]) throw ApiError.badRequest('Select an active patient');
    return createPrescriptionRecord(client, body, req.user.id);
  });
  await auditFromRequest(req, 'create', 'pharmacy', prescription.id, { prescription_no: prescription.prescription_no });
  res.status(201).json({ success: true, data: prescription, message: 'Prescription created' });
}

export async function cancelPrescription(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(
    "UPDATE prescriptions SET status = 'cancelled' WHERE id = $1 AND status = 'pending' RETURNING *", [id],
  );
  if (!rows[0]) throw ApiError.badRequest('Only pending prescriptions can be cancelled');
  await auditFromRequest(req, 'cancel', 'pharmacy', id, null);
  res.json({ success: true, data: rows[0], message: 'Prescription cancelled' });
}

export async function dispensePrescription(req, res) {
  const result = await dispensePrescriptionService(Number(req.params.id), req.user.id);
  await auditFromRequest(req, 'dispense', 'pharmacy', Number(req.params.id), {
    prescription_no: result.prescriptionNo, invoice_no: result.invoice?.invoice_no,
  });
  res.json({ success: true, data: result, message: 'Prescription dispensed and pharmacy invoice generated' });
}
