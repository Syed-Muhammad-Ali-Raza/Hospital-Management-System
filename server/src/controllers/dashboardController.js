import { query } from '../config/db.js';
import { monthSeries } from '../utils/date.js';

export async function getStats(_req, res) {
  const { rows } = await query(`
    SELECT
      (SELECT COUNT(*)::int FROM patients WHERE is_active = TRUE) AS total_patients,
      (SELECT COUNT(*)::int FROM appointments WHERE appointment_date = CURRENT_DATE AND status NOT IN ('cancelled')) AS today_appointments,
      (SELECT COUNT(*)::int FROM beds WHERE status = 'available') AS available_beds,
      (SELECT COALESCE(SUM(amount), 0)::numeric FROM payments WHERE paid_at::date = CURRENT_DATE) AS revenue_today,
      (SELECT COUNT(*)::int FROM lab_requests WHERE status IN ('pending','collected','processing')) AS pending_lab_reports,
      (SELECT COUNT(*)::int FROM admissions WHERE status = 'admitted') AS active_admissions,
      (SELECT COUNT(*)::int FROM invoices WHERE status IN ('unpaid','partial')) AS outstanding_invoices,
      (SELECT COALESCE(SUM(balance), 0)::numeric FROM invoices WHERE status IN ('unpaid','partial')) AS outstanding_amount,
      (SELECT COUNT(*)::int FROM medicines WHERE is_active = TRUE AND stock_quantity <= reorder_level) AS low_stock_medicines,
      (SELECT COUNT(*)::int FROM users WHERE is_active = TRUE AND role = 'doctor') AS doctors,
      (SELECT COUNT(*)::int FROM beds) AS total_beds
  `);
  res.json({ success: true, data: rows[0] });
}

export async function getCharts(_req, res) {
  const months = monthSeries(6);
  const patientRows = await query(`
    SELECT to_char(created_at, 'YYYY-MM') AS month, COUNT(*)::int AS count
    FROM patients
    WHERE created_at >= date_trunc('month', CURRENT_DATE) - INTERVAL '5 months'
    GROUP BY 1
  `);
  const revenueRows = await query(`
    SELECT to_char(paid_at, 'YYYY-MM') AS month, COALESCE(SUM(amount),0)::numeric AS total
    FROM payments
    WHERE paid_at >= date_trunc('month', CURRENT_DATE) - INTERVAL '5 months'
    GROUP BY 1
  `);
  const appointmentRows = await query(`
    SELECT to_char(appointment_date, 'YYYY-MM') AS month, COUNT(*)::int AS count
    FROM appointments
    WHERE appointment_date >= date_trunc('month', CURRENT_DATE) - INTERVAL '5 months'
    GROUP BY 1
  `);
  const patients = Object.fromEntries(patientRows.rows.map((row) => [row.month, row.count]));
  const revenue = Object.fromEntries(revenueRows.rows.map((row) => [row.month, Number(row.total)]));
  const appointments = Object.fromEntries(appointmentRows.rows.map((row) => [row.month, row.count]));

  res.json({
    success: true,
    data: {
      labels: months.map((month) => month.label),
      patients: months.map((month) => patients[month.key] || 0),
      revenue: months.map((month) => revenue[month.key] || 0),
      appointments: months.map((month) => appointments[month.key] || 0),
    },
  });
}

export async function getTodayAppointments(_req, res) {
  const { rows } = await query(`
    SELECT a.id, a.appointment_no, a.start_time, a.status, a.type,
           p.first_name || ' ' || p.last_name AS patient_name, p.patient_code,
           u.first_name || ' ' || u.last_name AS doctor_name, d.name AS department_name
    FROM appointments a
    JOIN patients p ON p.id = a.patient_id
    JOIN users u ON u.id = a.doctor_id
    LEFT JOIN departments d ON d.id = a.department_id
    WHERE a.appointment_date = CURRENT_DATE
    ORDER BY a.start_time ASC
    LIMIT 10
  `);
  res.json({ success: true, data: rows });
}

export async function getAlerts(_req, res) {
  const [stock, expiring, labs, invoices] = await Promise.all([
    query(`SELECT id, name, stock_quantity, reorder_level FROM medicines
           WHERE is_active = TRUE AND stock_quantity <= reorder_level ORDER BY stock_quantity ASC LIMIT 6`),
    query(`SELECT id, name, expiry_date, stock_quantity FROM medicines
           WHERE is_active = TRUE AND expiry_date IS NOT NULL AND expiry_date <= CURRENT_DATE + 60
           ORDER BY expiry_date ASC LIMIT 6`),
    query(`SELECT lr.id, lr.request_no, lr.status, lr.priority, p.first_name || ' ' || p.last_name AS patient_name
           FROM lab_requests lr JOIN patients p ON p.id = lr.patient_id
           WHERE lr.status IN ('pending','collected','processing') ORDER BY lr.requested_at ASC LIMIT 6`),
    query(`SELECT i.id, i.invoice_no, i.balance, p.first_name || ' ' || p.last_name AS patient_name
           FROM invoices i JOIN patients p ON p.id = i.patient_id
           WHERE i.status IN ('unpaid','partial') ORDER BY i.invoice_date ASC LIMIT 6`),
  ]);
  res.json({
    success: true,
    data: {
      lowStock: stock.rows,
      expiring: expiring.rows,
      pendingLabs: labs.rows,
      unpaidInvoices: invoices.rows,
    },
  });
}
