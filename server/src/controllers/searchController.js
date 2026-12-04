import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { canViewModule, toLikePattern } from '../utils/search.js';

const GROUP_LIMIT = 5;

function group(key, label, items) {
  return items.length ? { key, label, items } : null;
}

/**
 * Global search across the records an operator is allowed to see.
 * Each query is parameterised and capped by GROUP_LIMIT; groups the role
 * cannot view are never executed.
 */
export async function globalSearch(req, res) {
  const term = String(req.query.q || '').trim();

  if (term.length < 2) {
    return res.json({ success: true, data: { query: term, total: 0, groups: [] } });
  }
  if (term.length > 80) {
    throw ApiError.badRequest('Search terms must be 80 characters or fewer');
  }

  const pattern = toLikePattern(term);
  const jobs = [];

  if (canViewModule(req.user, 'patients')) {
    jobs.push(
      query(
        `SELECT id, patient_code, first_name || ' ' || last_name AS name, phone, gender
           FROM patients
          WHERE is_active = TRUE
            AND (first_name || ' ' || last_name ILIKE $1 ESCAPE '\\'
              OR patient_code ILIKE $1 ESCAPE '\\'
              OR COALESCE(phone, '') ILIKE $1 ESCAPE '\\')
          ORDER BY first_name, last_name
          LIMIT $2`,
        [pattern, GROUP_LIMIT],
      ).then(({ rows }) => group('patients', 'Patients', rows.map((row) => ({
        type: 'patient',
        id: row.id,
        title: row.name,
        subtitle: row.patient_code,
        meta: row.phone || row.gender || null,
        search: row.name,
      })))),
    );
  }

  // Doctor names are operational directory data and are visible to every signed-in role.
  jobs.push(
    query(
      `SELECT u.id, u.employee_id, u.first_name || ' ' || u.last_name AS name,
              u.specialization, d.name AS department_name
         FROM users u
         LEFT JOIN departments d ON d.id = u.department_id
        WHERE u.is_active = TRUE
          AND u.role = 'doctor'
          AND (u.first_name || ' ' || u.last_name ILIKE $1 ESCAPE '\\'
            OR COALESCE(u.specialization, '') ILIKE $1 ESCAPE '\\'
            OR u.employee_id ILIKE $1 ESCAPE '\\')
        ORDER BY u.first_name, u.last_name
        LIMIT $2`,
      [pattern, GROUP_LIMIT],
    ).then(({ rows }) => group('doctors', 'Doctors', rows.map((row) => ({
      type: 'doctor',
      id: row.id,
      title: row.name,
      subtitle: [row.specialization, row.department_name].filter(Boolean).join(' - ') || row.employee_id,
      meta: row.employee_id,
      search: row.name,
    })))),
  );

  if (canViewModule(req.user, 'appointments')) {
    jobs.push(
      query(
        `SELECT a.id, a.appointment_no, a.appointment_date, a.start_time, a.status,
                p.first_name || ' ' || p.last_name AS patient_name,
                u.first_name || ' ' || u.last_name AS doctor_name
           FROM appointments a
           JOIN patients p ON p.id = a.patient_id
           JOIN users u ON u.id = a.doctor_id
          WHERE a.appointment_no ILIKE $1 ESCAPE '\\'
             OR (p.first_name || ' ' || p.last_name ILIKE $1 ESCAPE '\\')
          ORDER BY a.appointment_date DESC, a.start_time DESC
          LIMIT $2`,
        [pattern, GROUP_LIMIT],
      ).then(({ rows }) => group('appointments', 'Appointments', rows.map((row) => ({
        type: 'appointment',
        id: row.id,
        title: row.patient_name,
        subtitle: `${row.appointment_no} - ${row.doctor_name}`,
        meta: row.status,
        search: row.appointment_no,
      })))),
    );
  }

  if (canViewModule(req.user, 'billing')) {
    jobs.push(
      query(
        `SELECT i.id, i.invoice_no, i.balance, i.status,
                p.first_name || ' ' || p.last_name AS patient_name
           FROM invoices i
           JOIN patients p ON p.id = i.patient_id
          WHERE i.invoice_no ILIKE $1 ESCAPE '\\'
             OR (p.first_name || ' ' || p.last_name ILIKE $1 ESCAPE '\\')
          ORDER BY i.invoice_date DESC
          LIMIT $2`,
        [pattern, GROUP_LIMIT],
      ).then(({ rows }) => group('invoices', 'Invoices', rows.map((row) => ({
        type: 'invoice',
        id: row.id,
        title: row.invoice_no,
        subtitle: `${row.patient_name} - balance ${Number(row.balance).toFixed(2)}`,
        meta: row.status,
        search: row.invoice_no,
      })))),
    );
  }

  if (canViewModule(req.user, 'pharmacy')) {
    jobs.push(
      query(
        `SELECT id, name, generic_name, stock_quantity, unit, barcode
           FROM medicines
          WHERE is_active = TRUE
            AND (name ILIKE $1 ESCAPE '\\'
              OR COALESCE(generic_name, '') ILIKE $1 ESCAPE '\\'
              OR COALESCE(barcode, '') ILIKE $1 ESCAPE '\\')
          ORDER BY name
          LIMIT $2`,
        [pattern, GROUP_LIMIT],
      ).then(({ rows }) => group('medicines', 'Medicines', rows.map((row) => ({
        type: 'medicine',
        id: row.id,
        title: row.name,
        subtitle: [row.generic_name, `${row.stock_quantity} ${row.unit || 'units'} in stock`].filter(Boolean).join(' - '),
        meta: row.barcode || null,
        search: row.name,
      })))),
    );
  }

  if (canViewModule(req.user, 'laboratory')) {
    jobs.push(
      query(
        `SELECT lr.id, lr.request_no, lr.status,
                p.first_name || ' ' || p.last_name AS patient_name
           FROM lab_requests lr
           JOIN patients p ON p.id = lr.patient_id
          WHERE lr.request_no ILIKE $1 ESCAPE '\\'
             OR (p.first_name || ' ' || p.last_name ILIKE $1 ESCAPE '\\')
          ORDER BY lr.requested_at DESC
          LIMIT $2`,
        [pattern, GROUP_LIMIT],
      ).then(({ rows }) => group('lab', 'Lab requests', rows.map((row) => ({
        type: 'lab',
        id: row.id,
        title: row.request_no,
        subtitle: row.patient_name,
        meta: row.status,
        search: row.request_no,
      })))),
    );
  }

  const groups = (await Promise.all(jobs)).filter(Boolean);
  const total = groups.reduce((sum, entry) => sum + entry.items.length, 0);

  res.json({ success: true, data: { query: term, total, groups } });
}
