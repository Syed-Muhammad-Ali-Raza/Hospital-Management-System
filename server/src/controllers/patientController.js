import fs from 'node:fs/promises';
import path from 'node:path';
import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, paginationMeta, buildOrderBy } from '../utils/pagination.js';
import { auditFromRequest } from '../services/auditService.js';
import { uploadsRoot } from '../middleware/upload.js';

const fields = [
  'first_name', 'last_name', 'date_of_birth', 'gender', 'blood_group', 'phone', 'email',
  'address', 'city', 'state', 'postal_code', 'national_id', 'marital_status', 'occupation',
  'emergency_name', 'emergency_relation', 'emergency_phone', 'allergies', 'medical_history', 'notes',
];

export async function listPatients(req, res) {
  const { page, limit, offset } = getPagination(req.query, 20, 500);
  const search = String(req.query.search || '').trim();
  const status = req.query.status || 'active';
  const params = [];
  const conditions = [];
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(p.first_name || ' ' || p.last_name ILIKE $${params.length} OR p.patient_code ILIKE $${params.length} OR p.phone ILIKE $${params.length} OR p.email ILIKE $${params.length})`);
  }
  if (status === 'active') conditions.push('p.is_active = TRUE');
  if (status === 'inactive') conditions.push('p.is_active = FALSE');
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const orderBy = buildOrderBy(req.query.sortBy, req.query.sortDir, ['created_at', 'first_name', 'patient_code', 'date_of_birth'], 'p.created_at DESC', 'p.');

  const countResult = await query(`SELECT COUNT(*)::int AS total FROM patients p ${where}`, [...params]);
  params.push(limit, offset);
  const dataResult = await query(
    `SELECT p.*, (SELECT COUNT(*)::int FROM appointments a WHERE a.patient_id = p.id) AS appointment_count,
            (SELECT COUNT(*)::int FROM admissions ad WHERE ad.patient_id = p.id AND ad.status = 'admitted') AS active_admissions
     FROM patients p ${where}
     ORDER BY ${orderBy}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  res.json({ success: true, data: dataResult.rows, pagination: paginationMeta(countResult.rows[0].total, page, limit) });
}

export async function patientLookup(req, res) {
  const search = String(req.query.q || '').trim();
  const { rows } = await query(
    `SELECT id, patient_code, first_name, last_name, phone, date_of_birth, gender
     FROM patients WHERE is_active = TRUE
       AND ($1 = '' OR first_name || ' ' || last_name ILIKE $2 OR patient_code ILIKE $2 OR phone ILIKE $2)
     ORDER BY first_name LIMIT 30`,
    [search, `%${search}%`],
  );
  res.json({ success: true, data: rows });
}

export async function getPatient(req, res) {
  const id = Number(req.params.id);
  const patientResult = await query('SELECT * FROM patients WHERE id = $1', [id]);
  if (!patientResult.rows[0]) throw ApiError.notFound('Patient not found');

  const [documents, appointments, visits, admissions, invoices, prescriptions] = await Promise.all([
    query('SELECT pd.*, u.first_name || \' \' || u.last_name AS uploaded_by_name FROM patient_documents pd LEFT JOIN users u ON u.id = pd.uploaded_by WHERE pd.patient_id = $1 ORDER BY pd.created_at DESC', [id]),
    query(`SELECT a.*, u.first_name || ' ' || u.last_name AS doctor_name, d.name AS department_name
           FROM appointments a JOIN users u ON u.id = a.doctor_id LEFT JOIN departments d ON d.id = a.department_id
           WHERE a.patient_id = $1 ORDER BY a.appointment_date DESC, a.start_time DESC`, [id]),
    query(`SELECT v.*, u.first_name || ' ' || u.last_name AS doctor_name,
                  (SELECT COUNT(*)::int FROM prescriptions pr WHERE pr.visit_id = v.id) AS prescription_count
           FROM opd_visits v JOIN users u ON u.id = v.doctor_id
           WHERE v.patient_id = $1 ORDER BY v.visit_date DESC`, [id]),
    query(`SELECT ad.*, u.first_name || ' ' || u.last_name AS doctor_name, b.bed_number, r.room_number, w.name AS ward_name
           FROM admissions ad JOIN users u ON u.id = ad.doctor_id
           LEFT JOIN beds b ON b.id = ad.bed_id LEFT JOIN rooms r ON r.id = b.room_id LEFT JOIN wards w ON w.id = ad.ward_id
           WHERE ad.patient_id = $1 ORDER BY ad.admitted_at DESC`, [id]),
    query('SELECT * FROM invoices WHERE patient_id = $1 ORDER BY invoice_date DESC', [id]),
    query(`SELECT pr.*, u.first_name || ' ' || u.last_name AS doctor_name,
                  (SELECT COUNT(*)::int FROM prescription_items pi WHERE pi.prescription_id = pr.id) AS item_count
           FROM prescriptions pr JOIN users u ON u.id = pr.doctor_id
           WHERE pr.patient_id = $1 ORDER BY pr.created_at DESC`, [id]),
  ]);

  res.json({
    success: true,
    data: {
      ...patientResult.rows[0],
      documents: documents.rows,
      appointments: appointments.rows,
      visits: visits.rows,
      admissions: admissions.rows,
      invoices: invoices.rows,
      prescriptions: prescriptions.rows,
    },
  });
}

export async function createPatient(req, res) {
  const values = fields.map((field) => req.body[field] ?? null);
  const result = await query(
    `INSERT INTO patients (${fields.join(', ')}, created_by)
     VALUES (${fields.map((_, index) => `$${index + 1}`).join(', ')}, $${fields.length + 1}) RETURNING *`,
    [...values, req.user.id],
  );
  await auditFromRequest(req, 'create', 'patients', result.rows[0].id, { patient_code: result.rows[0].patient_code });
  res.status(201).json({ success: true, data: result.rows[0], message: 'Patient registered successfully' });
}

export async function updatePatient(req, res) {
  const id = Number(req.params.id);
  const updates = fields.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const values = updates.map((field) => req.body[field] ?? null);
  const setClause = updates.map((field, index) => `${field} = $${index + 1}`).join(', ');
  const result = await query(
    `UPDATE patients SET ${setClause} WHERE id = $${updates.length + 1} RETURNING *`,
    [...values, id],
  );
  if (!result.rows[0]) throw ApiError.notFound('Patient not found');
  await auditFromRequest(req, 'update', 'patients', id, { fields: updates });
  res.json({ success: true, data: result.rows[0], message: 'Patient updated successfully' });
}

export async function deletePatient(req, res) {
  const id = Number(req.params.id);
  const result = await query('UPDATE patients SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  if (!result.rows[0]) throw ApiError.notFound('Patient not found');
  await auditFromRequest(req, 'deactivate', 'patients', id, null);
  res.json({ success: true, message: 'Patient deactivated successfully' });
}

export async function addDocument(req, res) {
  if (!req.file) throw ApiError.badRequest('Select a file to upload');
  const patientId = Number(req.params.id);
  const patient = await query('SELECT id FROM patients WHERE id = $1', [patientId]);
  if (!patient.rows[0]) throw ApiError.notFound('Patient not found');
  const title = String(req.body.title || req.file.originalname).slice(0, 160);
  const documentType = String(req.body.document_type || 'other').slice(0, 60);
  const fileUrl = `/uploads/${req.file.filename}`;
  const { rows } = await query(
    `INSERT INTO patient_documents (patient_id, title, document_type, file_name, file_url, mime_type, file_size, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [patientId, title, documentType, req.file.originalname, fileUrl, req.file.mimetype, req.file.size, req.user.id],
  );
  await auditFromRequest(req, 'upload', 'patients', patientId, { document: title });
  res.status(201).json({ success: true, data: rows[0], message: 'Document uploaded successfully' });
}

export async function deleteDocument(req, res) {
  const { documentId } = req.params;
  const { rows } = await query('SELECT * FROM patient_documents WHERE id = $1', [documentId]);
  const document = rows[0];
  if (!document) throw ApiError.notFound('Document not found');
  await query('DELETE FROM patient_documents WHERE id = $1', [documentId]);
  try {
    const filePath = path.join(uploadsRoot, path.basename(document.file_url));
    await fs.unlink(filePath);
  } catch {
    // Missing files should not block metadata deletion.
  }
  await auditFromRequest(req, 'delete', 'patients', document.patient_id, { document: document.title });
  res.json({ success: true, message: 'Document removed' });
}
