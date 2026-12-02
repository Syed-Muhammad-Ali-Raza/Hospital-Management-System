import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { auditFromRequest } from '../services/auditService.js';
import { labReportPdf } from '../services/pdfService.js';
import { roundMoney } from '../utils/ids.js';

export async function listTests(req, res) {
  const params = [];
  let where = '';
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    where = `WHERE name ILIKE $1 OR code ILIKE $1 OR category ILIKE $1`;
  }
  const { rows } = await query(`SELECT * FROM lab_tests ${where} ORDER BY name`, params);
  res.json({ success: true, data: rows });
}

export async function createTest(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO lab_tests (code, name, category, sample_type, normal_range, unit, price, turnaround_hours, description, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [body.code, body.name, body.category || null, body.sample_type || null, body.normal_range || null,
      body.unit || null, body.price, body.turnaround_hours || 24, body.description || null, body.is_active ?? true],
  );
  await auditFromRequest(req, 'create', 'laboratory', rows[0].id, { type: 'lab_test', name: body.name });
  res.status(201).json({ success: true, data: rows[0], message: 'Lab test added' });
}

export async function updateTest(req, res) {
  const id = Number(req.params.id);
  const allowed = ['code', 'name', 'category', 'sample_type', 'normal_range', 'unit', 'price', 'turnaround_hours', 'description', 'is_active'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE lab_tests SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Lab test not found');
  await auditFromRequest(req, 'update', 'laboratory', id, { type: 'lab_test' });
  res.json({ success: true, data: rows[0], message: 'Lab test updated' });
}

export async function deleteTest(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query('UPDATE lab_tests SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  if (!rows[0]) throw ApiError.notFound('Lab test not found');
  await auditFromRequest(req, 'deactivate', 'laboratory', id, { type: 'lab_test' });
  res.json({ success: true, message: 'Lab test deactivated' });
}

export async function listRequests(req, res) {
  const params = [];
  const conditions = [];
  if (req.query.status && req.query.status !== 'all') {
    params.push(req.query.status);
    conditions.push(`lr.status = $${params.length}`);
  }
  if (req.query.priority && req.query.priority !== 'all') {
    params.push(req.query.priority);
    conditions.push(`lr.priority = $${params.length}`);
  }
  if (req.query.patientId) {
    params.push(Number(req.query.patientId));
    conditions.push(`lr.patient_id = $${params.length}`);
  }
  if (req.query.from) {
    params.push(req.query.from);
    conditions.push(`lr.requested_at::date >= $${params.length}`);
  }
  if (req.query.to) {
    params.push(req.query.to);
    conditions.push(`lr.requested_at::date <= $${params.length}`);
  }
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(p.first_name || ' ' || p.last_name ILIKE $${params.length} OR p.patient_code ILIKE $${params.length} OR lr.request_no ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await query(`
    SELECT lr.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code,
      u.first_name || ' ' || u.last_name AS doctor_name,
      (SELECT COUNT(*)::int FROM lab_request_items li WHERE li.lab_request_id = lr.id) AS test_count,
      (SELECT COUNT(*)::int FROM lab_request_items li WHERE li.lab_request_id = lr.id AND li.status = 'completed') AS completed_count
    FROM lab_requests lr JOIN patients p ON p.id = lr.patient_id JOIN users u ON u.id = lr.doctor_id
    ${where} ORDER BY CASE lr.priority WHEN 'stat' THEN 1 WHEN 'urgent' THEN 2 ELSE 3 END, lr.requested_at DESC LIMIT 500
  `, params);
  res.json({ success: true, data: rows });
}

export async function getRequest(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(`
    SELECT lr.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.phone AS patient_phone,
      p.date_of_birth AS patient_dob, p.gender AS patient_gender,
      u.first_name || ' ' || u.last_name AS doctor_name
    FROM lab_requests lr JOIN patients p ON p.id = lr.patient_id JOIN users u ON u.id = lr.doctor_id WHERE lr.id = $1
  `, [id]);
  if (!rows[0]) throw ApiError.notFound('Lab request not found');
  const items = await query(`
    SELECT li.*, lt.code AS test_code, lt.name AS test_name, lt.category, lt.sample_type,
      lt.normal_range, lt.unit, lt.turnaround_hours
    FROM lab_request_items li JOIN lab_tests lt ON lt.id = li.test_id WHERE li.lab_request_id = $1 ORDER BY li.id
  `, [id]);
  res.json({ success: true, data: { ...rows[0], items: items.rows } });
}

export async function createRequest(req, res) {
  const body = req.body;
  const request = await withTransaction(async (client) => {
    const patient = await client.query('SELECT id FROM patients WHERE id = $1 AND is_active = TRUE', [body.patient_id]);
    if (!patient.rows[0]) throw ApiError.badRequest('Select an active patient');
    const doctor = await client.query("SELECT id FROM users WHERE id = $1 AND role = 'doctor'", [body.doctor_id]);
    if (!doctor.rows[0]) throw ApiError.badRequest('Select a valid doctor');
    const tests = await client.query('SELECT * FROM lab_tests WHERE id = ANY($1::int[]) AND is_active = TRUE', [body.test_ids]);
    if (tests.rows.length !== body.test_ids.length) throw ApiError.badRequest('One or more selected tests are unavailable');
    const total = roundMoney(tests.rows.reduce((sum, test) => sum + Number(test.price), 0));
    const { rows } = await client.query(
      `INSERT INTO lab_requests (patient_id, doctor_id, appointment_id, priority, status, notes, total_amount, created_by)
       VALUES ($1,$2,$3,$4,'pending',$5,$6,$7) RETURNING *`,
      [body.patient_id, body.doctor_id, body.appointment_id || null, body.priority, body.notes || null, total, req.user.id],
    );
    for (const test of tests.rows) {
      await client.query(
        'INSERT INTO lab_request_items (lab_request_id, test_id, price) VALUES ($1,$2,$3)',
        [rows[0].id, test.id, test.price],
      );
    }
    return rows[0];
  });
  await auditFromRequest(req, 'create', 'laboratory', request.id, { request_no: request.request_no });
  res.status(201).json({ success: true, data: request, message: 'Lab request created' });
}

export async function updateRequestStatus(req, res) {
  const id = Number(req.params.id);
  const { status } = req.body;
  if (!['collected', 'processing', 'completed', 'cancelled'].includes(status)) {
    throw ApiError.badRequest('Invalid lab request status');
  }
  const result = await withTransaction(async (client) => {
    const requestResult = await client.query('SELECT * FROM lab_requests WHERE id = $1 FOR UPDATE', [id]);
    if (!requestResult.rows[0]) throw ApiError.notFound('Lab request not found');
    if (requestResult.rows[0].status === 'cancelled') throw ApiError.badRequest('Cancelled requests cannot be updated');
    if (status === 'completed') {
      const pending = await client.query(
        "SELECT COUNT(*)::int AS count FROM lab_request_items WHERE lab_request_id = $1 AND status <> 'completed'", [id],
      );
      if (pending.rows[0].count > 0) throw ApiError.badRequest('Enter all test results before completing the request');
    }
    const { rows } = await client.query(
      `UPDATE lab_requests SET status = $1,
        collected_at = CASE WHEN $1 IN ('collected','processing') THEN COALESCE(collected_at, NOW()) ELSE collected_at END,
        completed_at = CASE WHEN $1 = 'completed' THEN NOW() ELSE completed_at END
       WHERE id = $2 RETURNING *`,
      [status, id],
    );
    if (status === 'collected' || status === 'processing' || status === 'cancelled') {
      await client.query(
        `UPDATE lab_request_items SET status = $1 WHERE lab_request_id = $2 AND status <> 'completed'`,
        [status, id],
      );
    }
    return rows[0];
  });
  await auditFromRequest(req, 'status', 'laboratory', id, { status });
  res.json({ success: true, data: result, message: `Lab request marked ${status}` });
}

export async function saveResult(req, res) {
  const requestId = Number(req.params.id);
  const itemId = Number(req.params.itemId);
  const body = req.body;
  const result = await withTransaction(async (client) => {
    const request = await client.query('SELECT * FROM lab_requests WHERE id = $1 FOR UPDATE', [requestId]);
    if (!request.rows[0]) throw ApiError.notFound('Lab request not found');
    if (['cancelled', 'completed'].includes(request.rows[0].status)) {
      throw ApiError.badRequest('This request can no longer be edited');
    }
    const item = await client.query(
      'UPDATE lab_request_items SET result_value = $1, result_notes = $2, result_flag = $3, status = \'completed\', completed_at = NOW() WHERE id = $4 AND lab_request_id = $5 RETURNING *',
      [body.result_value, body.result_notes || null, body.result_flag || null, itemId, requestId],
    );
    if (!item.rows[0]) throw ApiError.notFound('Test item not found');
    const pending = await client.query(
      "SELECT COUNT(*)::int AS count FROM lab_request_items WHERE lab_request_id = $1 AND status <> 'completed'", [requestId],
    );
    if (pending.rows[0].count === 0) {
      await client.query("UPDATE lab_requests SET status = 'completed', completed_at = NOW() WHERE id = $1", [requestId]);
    } else {
      await client.query("UPDATE lab_requests SET status = 'processing', collected_at = COALESCE(collected_at, NOW()) WHERE id = $1", [requestId]);
    }
    return item.rows[0];
  });
  await auditFromRequest(req, 'result', 'laboratory', requestId, { test_item_id: itemId });
  res.json({ success: true, data: result, message: 'Result saved' });
}

export async function reportPdf(req, res) {
  const id = Number(req.params.id);
  const header = await query(`
    SELECT lr.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code, p.gender AS patient_gender,
      p.date_of_birth AS patient_dob, u.first_name || ' ' || u.last_name AS doctor_name
    FROM lab_requests lr JOIN patients p ON p.id = lr.patient_id JOIN users u ON u.id = lr.doctor_id WHERE lr.id = $1
  `, [id]);
  if (!header.rows[0]) throw ApiError.notFound('Lab request not found');
  const items = await query(`
    SELECT li.*, lt.code AS test_code, lt.name AS test_name, lt.sample_type, lt.normal_range, lt.unit
    FROM lab_request_items li JOIN lab_tests lt ON lt.id = li.test_id WHERE li.lab_request_id = $1 ORDER BY li.id
  `, [id]);
  await auditFromRequest(req, 'print', 'laboratory', id, null);
  await labReportPdf(res, { ...header.rows[0], items: items.rows });
}
