import { query } from '../config/db.js';

export function resolveRange(from, to) {
  const end = to || new Date().toISOString().slice(0, 10);
  const start = from || `${end.slice(0, 7)}-01`;
  return { from: start, to: end };
}

export async function getSummary(from, to) {
  const { rows } = await query(`
    SELECT
      (SELECT COUNT(*)::int FROM patients WHERE created_at::date BETWEEN $1 AND $2) AS new_patients,
      (SELECT COUNT(*)::int FROM patients WHERE is_active = TRUE) AS total_patients,
      (SELECT COUNT(*)::int FROM appointments WHERE appointment_date BETWEEN $1 AND $2) AS appointments,
      (SELECT COUNT(*)::int FROM appointments WHERE appointment_date BETWEEN $1 AND $2 AND status = 'completed') AS completed_appointments,
      (SELECT COUNT(*)::int FROM admissions WHERE admitted_at::date BETWEEN $1 AND $2) AS admissions,
      (SELECT COUNT(*)::int FROM lab_requests WHERE requested_at::date BETWEEN $1 AND $2) AS lab_requests,
      (SELECT COUNT(*)::int FROM prescriptions WHERE created_at::date BETWEEN $1 AND $2) AS prescriptions,
      (SELECT COALESCE(SUM(amount),0)::numeric FROM payments WHERE paid_at::date BETWEEN $1 AND $2) AS revenue,
      (SELECT COALESCE(SUM(total),0)::numeric FROM invoices WHERE invoice_date BETWEEN $1 AND $2 AND status <> 'cancelled') AS billed,
      (SELECT COALESCE(SUM(balance),0)::numeric FROM invoices WHERE status IN ('unpaid','partial')) AS outstanding,
      (SELECT COUNT(*)::int FROM medicines WHERE is_active = TRUE AND stock_quantity <= reorder_level) AS low_stock
  `, [from, to]);
  return rows[0];
}

export async function getPatientsTrend(from, to, groupBy = 'day') {
  const unit = ['day', 'month', 'year'].includes(groupBy) ? groupBy : 'day';
  const { rows } = await query(`
    SELECT to_char(date_trunc($3, created_at), 'YYYY-MM-DD') AS period, COUNT(*)::int AS patients
    FROM patients WHERE created_at::date BETWEEN $1 AND $2
    GROUP BY 1 ORDER BY 1
  `, [from, to, unit]);
  return rows;
}

export async function getRevenueTrend(from, to, groupBy = 'day') {
  const unit = ['day', 'month', 'year'].includes(groupBy) ? groupBy : 'day';
  const payments = await query(`
    SELECT to_char(date_trunc($3, paid_at), 'YYYY-MM-DD') AS period,
      COALESCE(SUM(amount),0)::numeric AS revenue
    FROM payments WHERE paid_at::date BETWEEN $1 AND $2
    GROUP BY 1 ORDER BY 1
  `, [from, to, unit]);
  const invoices = await query(`
    SELECT to_char(date_trunc($3, invoice_date), 'YYYY-MM-DD') AS period,
      COALESCE(SUM(total),0)::numeric AS billed
    FROM invoices WHERE invoice_date BETWEEN $1 AND $2 AND status <> 'cancelled'
    GROUP BY 1 ORDER BY 1
  `, [from, to, unit]);
  const billedMap = Object.fromEntries(invoices.rows.map((row) => [row.period, Number(row.billed)]));
  return payments.rows.map((row) => ({ ...row, revenue: Number(row.revenue), billed: billedMap[row.period] || 0 }));
}

export async function getDepartmentPerformance(from, to) {
  const { rows } = await query(`
    SELECT d.id, d.name AS department,
      COUNT(DISTINCT a.id)::int AS appointments,
      COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'completed')::int AS completed,
      COUNT(DISTINCT a.patient_id)::int AS patients,
      COALESCE((
        SELECT SUM(i.total) FROM invoices i
        JOIN appointments ia ON ia.id = i.appointment_id
        WHERE ia.department_id = d.id AND i.invoice_date BETWEEN $1 AND $2 AND i.status <> 'cancelled'
      ), 0)::numeric AS revenue
    FROM departments d
    LEFT JOIN appointments a ON a.department_id = d.id AND a.appointment_date BETWEEN $1 AND $2
    GROUP BY d.id ORDER BY revenue DESC, d.name
  `, [from, to]);
  return rows;
}

export async function getDoctorPerformance(from, to) {
  const { rows } = await query(`
    SELECT u.id, u.first_name || ' ' || u.last_name AS doctor, d.name AS department,
      u.specialization,
      COUNT(DISTINCT a.id)::int AS appointments,
      COUNT(DISTINCT a.id) FILTER (WHERE a.status = 'completed')::int AS completed,
      COUNT(DISTINCT v.id)::int AS visits,
      COUNT(DISTINCT pr.id)::int AS prescriptions,
      COALESCE((
        SELECT SUM(i.total) FROM invoices i JOIN appointments ia ON ia.id = i.appointment_id
        WHERE ia.doctor_id = u.id AND i.invoice_date BETWEEN $1 AND $2 AND i.status <> 'cancelled'
      ), 0)::numeric AS revenue
    FROM users u
    LEFT JOIN departments d ON d.id = u.department_id
    LEFT JOIN appointments a ON a.doctor_id = u.id AND a.appointment_date BETWEEN $1 AND $2
    LEFT JOIN opd_visits v ON v.doctor_id = u.id AND v.visit_date BETWEEN $1 AND $2
    LEFT JOIN prescriptions pr ON pr.doctor_id = u.id AND pr.created_at::date BETWEEN $1 AND $2
    WHERE u.role = 'doctor' AND u.is_active = TRUE
    GROUP BY u.id, d.name ORDER BY revenue DESC, appointments DESC
  `, [from, to]);
  return rows;
}

export async function buildExport(type, from, to, groupBy) {
  if (type === 'revenue') {
    const rows = await getRevenueTrend(from, to, groupBy);
    return {
      title: 'Revenue Report',
      filename: `revenue-report-${from}-${to}.xlsx`,
      columns: [
        { label: 'Period', width: 1 },
        { label: 'Revenue', width: 1, align: 'right' },
        { label: 'Billed', width: 1, align: 'right' },
      ],
      data: rows.map((row) => [row.period, Number(row.revenue).toFixed(2), Number(row.billed).toFixed(2)]),
    };
  }
  if (type === 'departments') {
    const rows = await getDepartmentPerformance(from, to);
    return {
      title: 'Department Performance',
      filename: `department-report-${from}-${to}.xlsx`,
      columns: [
        { label: 'Department', width: 2 },
        { label: 'Appointments', width: 1, align: 'right' },
        { label: 'Completed', width: 1, align: 'right' },
        { label: 'Patients', width: 1, align: 'right' },
        { label: 'Revenue', width: 1, align: 'right' },
      ],
      data: rows.map((row) => [row.department, row.appointments, row.completed, row.patients, Number(row.revenue).toFixed(2)]),
    };
  }
  if (type === 'doctors') {
    const rows = await getDoctorPerformance(from, to);
    return {
      title: 'Doctor Performance',
      filename: `doctor-report-${from}-${to}.xlsx`,
      columns: [
        { label: 'Doctor', width: 2 },
        { label: 'Department', width: 1.3 },
        { label: 'Appointments', width: 1, align: 'right' },
        { label: 'Completed', width: 1, align: 'right' },
        { label: 'Visits', width: 1, align: 'right' },
        { label: 'Prescriptions', width: 1, align: 'right' },
        { label: 'Revenue', width: 1, align: 'right' },
      ],
      data: rows.map((row) => [row.doctor, row.department || '-', row.appointments, row.completed, row.visits, row.prescriptions, Number(row.revenue).toFixed(2)]),
    };
  }
  const rows = await getPatientsTrend(from, to, groupBy);
  return {
    title: 'Patient Registration Report',
    filename: `patient-report-${from}-${to}.xlsx`,
    columns: [
      { label: 'Period', width: 1 },
      { label: 'New patients', width: 1, align: 'right' },
    ],
    data: rows.map((row) => [row.period, row.patients]),
  };
}
