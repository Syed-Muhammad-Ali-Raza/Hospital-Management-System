import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { auditFromRequest } from '../services/auditService.js';
import { computeInvoiceTotals, insertInvoice } from '../services/billingService.js';
import { invoicePdf } from '../services/pdfService.js';
import { roundMoney } from '../utils/ids.js';

export async function listInvoices(req, res) {
  const { page, limit, offset } = getPagination(req.query, 20, 500);
  const params = [];
  const conditions = [];
  if (req.query.status && req.query.status !== 'all') {
    params.push(req.query.status);
    conditions.push(`i.status = $${params.length}`);
  }
  if (req.query.patientId) {
    params.push(Number(req.query.patientId));
    conditions.push(`i.patient_id = $${params.length}`);
  }
  if (req.query.from) {
    params.push(req.query.from);
    conditions.push(`i.invoice_date >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    conditions.push(`i.invoice_date <= $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(i.invoice_no ILIKE $${params.length} OR p.first_name || ' ' || p.last_name ILIKE $${params.length} OR p.patient_code ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await query(`SELECT COUNT(*)::int AS total FROM invoices i JOIN patients p ON p.id = i.patient_id ${where}`, params);
  const summary = await query(
    `SELECT COALESCE(SUM(i.total),0)::numeric AS total_billed,
            COALESCE(SUM(i.paid_amount),0)::numeric AS total_paid,
            COALESCE(SUM(i.balance),0)::numeric AS total_outstanding
     FROM invoices i JOIN patients p ON p.id = i.patient_id ${where}`,
    params,
  );
  params.push(limit, offset);
  const { rows } = await query(`
    SELECT i.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone,
      (SELECT COUNT(*)::int FROM invoice_items ii WHERE ii.invoice_id = i.id) AS item_count
    FROM invoices i JOIN patients p ON p.id = i.patient_id
    ${where} ORDER BY i.invoice_date DESC, i.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}
  `, params);
  res.json({
    success: true,
    data: rows,
    summary: summary.rows[0],
    pagination: paginationMeta(count.rows[0].total, page, limit),
  });
}

export async function getInvoice(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(`
    SELECT i.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone,
      p.email AS patient_email, p.address AS patient_address, p.city AS patient_city
    FROM invoices i JOIN patients p ON p.id = i.patient_id WHERE i.id = $1
  `, [id]);
  if (!rows[0]) throw ApiError.notFound('Invoice not found');
  const [items, payments] = await Promise.all([
    query('SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id', [id]),
    query(`SELECT p.*, u.first_name || ' ' || u.last_name AS received_by_name
           FROM payments p LEFT JOIN users u ON u.id = p.received_by WHERE p.invoice_id = $1 ORDER BY p.paid_at`, [id]),
  ]);
  res.json({ success: true, data: { ...rows[0], items: items.rows, payments: payments.rows } });
}

export async function createInvoice(req, res) {
  const body = req.body;
  const invoice = await withTransaction(async (client) => {
    const patient = await client.query('SELECT id FROM patients WHERE id = $1 AND is_active = TRUE', [body.patient_id]);
    if (!patient.rows[0]) throw ApiError.badRequest('Select an active patient');
    return insertInvoice(client, {
      patientId: body.patient_id,
      appointmentId: body.appointment_id || null,
      admissionId: body.admission_id || null,
      invoiceDate: body.invoice_date,
      dueDate: body.due_date || null,
      discount: body.discount || 0,
      tax: body.tax || 0,
      insurance: body.insurance_coverage || 0,
      notes: body.notes || null,
      createdBy: req.user.id,
      items: body.items,
    });
  });
  await auditFromRequest(req, 'create', 'billing', invoice.id, { invoice_no: invoice.invoice_no });
  res.status(201).json({ success: true, data: invoice, message: 'Invoice created successfully' });
}

export async function updateInvoice(req, res) {
  const id = Number(req.params.id);
  const allowed = ['due_date', 'discount', 'tax', 'insurance_coverage', 'notes'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const invoice = await withTransaction(async (client) => {
    const currentResult = await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id]);
    const current = currentResult.rows[0];
    if (!current) throw ApiError.notFound('Invoice not found');
    if (current.status === 'cancelled') throw ApiError.badRequest('Cancelled invoices cannot be edited');
    const merged = { ...current, ...req.body };
    const items = await client.query('SELECT quantity, unit_price FROM invoice_items WHERE invoice_id = $1', [id]);
    const totals = computeInvoiceTotals(items.rows, merged.discount, merged.tax, merged.insurance_coverage, current.paid_amount);
    if (totals.total < current.paid_amount) throw ApiError.badRequest('Invoice total cannot be lower than the amount already paid');
    const status = totals.balance <= 0 ? 'paid' : current.paid_amount > 0 ? 'partial' : 'unpaid';
    const { rows } = await client.query(
      `UPDATE invoices SET due_date = $1, discount = $2, tax = $3, insurance_coverage = $4, notes = $5,
        subtotal = $6, total = $7, balance = $8, status = $9 WHERE id = $10 RETURNING *`,
      [merged.due_date || null, merged.discount, merged.tax, merged.insurance_coverage, merged.notes || null,
        totals.subtotal, totals.total, totals.balance, status, id],
    );
    return rows[0];
  });
  await auditFromRequest(req, 'update', 'billing', id, { fields: updates });
  res.json({ success: true, data: invoice, message: 'Invoice updated' });
}

export async function addPayment(req, res) {
  const id = Number(req.params.id);
  const payment = await withTransaction(async (client) => {
    const invoiceResult = await client.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id]);
    const invoice = invoiceResult.rows[0];
    if (!invoice) throw ApiError.notFound('Invoice not found');
    if (invoice.status === 'cancelled') throw ApiError.badRequest('Cancelled invoices cannot receive payments');
    const amount = roundMoney(req.body.amount);
    if (amount > Number(invoice.balance) + 0.01) throw ApiError.badRequest(`Payment exceeds the outstanding balance of ${Number(invoice.balance).toFixed(2)}`);
    const newPaid = roundMoney(Number(invoice.paid_amount) + amount);
    const newBalance = roundMoney(Math.max(0, Number(invoice.total) - Number(invoice.insurance_coverage) - newPaid));
    const status = newBalance <= 0 ? 'paid' : 'partial';
    const { rows } = await client.query(
      `INSERT INTO payments (invoice_id, amount, method, reference, received_by, notes)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [id, amount, req.body.method, req.body.reference || null, req.user.id, req.body.notes || null],
    );
    await client.query(
      'UPDATE invoices SET paid_amount = $1, balance = $2, status = $3 WHERE id = $4',
      [newPaid, newBalance, status, id],
    );
    return { ...rows[0], invoice_no: invoice.invoice_no, new_balance: newBalance, invoice_status: status };
  });
  await auditFromRequest(req, 'payment', 'billing', id, { amount: payment.amount, method: payment.method, receipt: payment.receipt_no });
  res.status(201).json({ success: true, data: payment, message: 'Payment recorded successfully' });
}

export async function cancelInvoice(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(
    "UPDATE invoices SET status = 'cancelled' WHERE id = $1 AND paid_amount = 0 AND status <> 'cancelled' RETURNING *",
    [id],
  );
  if (!rows[0]) throw ApiError.badRequest('Only unpaid invoices can be cancelled');
  await auditFromRequest(req, 'cancel', 'billing', id, null);
  res.json({ success: true, data: rows[0], message: 'Invoice cancelled' });
}

export async function listPayments(req, res) {
  const params = [];
  const conditions = [];
  if (req.query.from) {
    params.push(req.query.from);
    conditions.push(`p.paid_at::date >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    conditions.push(`p.paid_at::date <= $${params.length}`);
  }
  if (req.query.method && req.query.method !== 'all') {
    params.push(req.query.method);
    conditions.push(`p.method = $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(p.receipt_no ILIKE $${params.length} OR i.invoice_no ILIKE $${params.length} OR pa.first_name || ' ' || pa.last_name ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(`
    SELECT p.*, i.invoice_no, i.total AS invoice_total, i.balance AS invoice_balance,
      pa.first_name || ' ' || pa.last_name AS patient_name, pa.patient_code,
      u.first_name || ' ' || u.last_name AS received_by_name
    FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN patients pa ON pa.id = i.patient_id
    LEFT JOIN users u ON u.id = p.received_by
    ${where} ORDER BY p.paid_at DESC LIMIT 500
  `, params);
  res.json({ success: true, data: rows });
}

export async function downloadInvoicePdf(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(`
    SELECT i.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone
    FROM invoices i JOIN patients p ON p.id = i.patient_id WHERE i.id = $1
  `, [id]);
  if (!rows[0]) throw ApiError.notFound('Invoice not found');
  const [items, payments] = await Promise.all([
    query('SELECT * FROM invoice_items WHERE invoice_id = $1 ORDER BY id', [id]),
    query('SELECT * FROM payments WHERE invoice_id = $1 ORDER BY paid_at', [id]),
  ]);
  await auditFromRequest(req, 'print', 'billing', id, null);
  await invoicePdf(res, { ...rows[0], items: items.rows, payments: payments.rows });
}

export async function billingSummary(_req, res) {
  const [today, outstanding, recent] = await Promise.all([
    query(`SELECT COALESCE(SUM(amount),0)::numeric AS revenue, COUNT(*)::int AS payments
           FROM payments WHERE paid_at::date = CURRENT_DATE`),
    query(`SELECT COALESCE(SUM(balance),0)::numeric AS outstanding, COUNT(*)::int AS invoices
           FROM invoices WHERE status IN ('unpaid','partial')`),
    query(`SELECT p.method, COUNT(*)::int AS count, COALESCE(SUM(p.amount),0)::numeric AS total
           FROM payments p WHERE p.paid_at >= date_trunc('month', CURRENT_DATE) GROUP BY p.method ORDER BY total DESC`),
  ]);
  res.json({
    success: true,
    data: { today: today.rows[0], outstanding: outstanding.rows[0], byMethod: recent.rows },
  });
}
