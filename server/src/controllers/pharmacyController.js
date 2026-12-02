import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { getPagination, paginationMeta, buildOrderBy } from '../utils/pagination.js';
import { auditFromRequest } from '../services/auditService.js';
import { roundMoney } from '../utils/ids.js';

export async function listMedicines(req, res) {
  const { page, limit, offset } = getPagination(req.query, 20, 500);
  const params = [];
  const conditions = ['m.is_active = TRUE'];
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(m.name ILIKE $${params.length} OR m.generic_name ILIKE $${params.length} OR m.barcode ILIKE $${params.length})`);
  }
  if (req.query.category) {
    params.push(req.query.category);
    conditions.push(`m.category = $${params.length}`);
  }
  if (req.query.lowStock === 'true') conditions.push('m.stock_quantity <= m.reorder_level');
  if (req.query.expiring === 'true') conditions.push("m.expiry_date IS NOT NULL AND m.expiry_date <= CURRENT_DATE + 60");
  const where = `WHERE ${conditions.join(' AND ')}`;
  const orderBy = buildOrderBy(req.query.sortBy, req.query.sortDir, ['name', 'stock_quantity', 'expiry_date', 'selling_price', 'created_at'], 'm.name ASC', 'm.');
  const count = await query(`SELECT COUNT(*)::int AS total FROM medicines m ${where}`, params);
  params.push(limit, offset);
  const { rows } = await query(`
    SELECT m.*, s.name AS supplier_name,
      CASE WHEN m.expiry_date < CURRENT_DATE THEN 'expired'
           WHEN m.expiry_date <= CURRENT_DATE + 60 THEN 'expiring'
           WHEN m.stock_quantity = 0 THEN 'out'
           WHEN m.stock_quantity <= m.reorder_level THEN 'low' ELSE 'ok' END AS stock_status
    FROM medicines m LEFT JOIN suppliers s ON s.id = m.supplier_id
    ${where} ORDER BY ${orderBy} LIMIT $${params.length - 1} OFFSET $${params.length}
  `, params);
  res.json({ success: true, data: rows, pagination: paginationMeta(count.rows[0].total, page, limit) });
}

export async function getMedicine(req, res) {
  const { rows } = await query(
    'SELECT m.*, s.name AS supplier_name FROM medicines m LEFT JOIN suppliers s ON s.id = m.supplier_id WHERE m.id = $1',
    [Number(req.params.id)],
  );
  if (!rows[0]) throw ApiError.notFound('Medicine not found');
  res.json({ success: true, data: rows[0] });
}

export async function getMedicineAlerts(_req, res) {
  const [low, expiring, expired, out, categories] = await Promise.all([
    query(`SELECT id, name, stock_quantity, reorder_level, unit FROM medicines
           WHERE is_active = TRUE AND stock_quantity > 0 AND stock_quantity <= reorder_level ORDER BY stock_quantity`),
    query(`SELECT id, name, expiry_date, stock_quantity, unit FROM medicines
           WHERE is_active = TRUE AND expiry_date >= CURRENT_DATE AND expiry_date <= CURRENT_DATE + 60 ORDER BY expiry_date`),
    query(`SELECT id, name, expiry_date, stock_quantity, unit FROM medicines
           WHERE is_active = TRUE AND expiry_date < CURRENT_DATE ORDER BY expiry_date DESC`),
    query(`SELECT id, name, reorder_level, unit FROM medicines WHERE is_active = TRUE AND stock_quantity = 0 ORDER BY name`),
    query('SELECT DISTINCT category FROM medicines WHERE category IS NOT NULL ORDER BY category'),
  ]);
  res.json({
    success: true,
    data: {
      lowStock: low.rows,
      expiringSoon: expiring.rows,
      expired: expired.rows,
      outOfStock: out.rows,
      categories: categories.rows.map((row) => row.category),
    },
  });
}

const medicineFields = ['name', 'generic_name', 'category', 'manufacturer', 'batch_no', 'barcode', 'unit',
  'purchase_price', 'selling_price', 'stock_quantity', 'reorder_level', 'expiry_date', 'supplier_id', 'is_active'];

export async function createMedicine(req, res) {
  const values = medicineFields.map((field) => req.body[field] ?? null);
  const { rows } = await query(
    `INSERT INTO medicines (${medicineFields.join(', ')})
     VALUES (${medicineFields.map((_, index) => `$${index + 1}`).join(', ')}) RETURNING *`,
    values,
  );
  if (Number(req.body.stock_quantity) > 0) {
    await query(
      `INSERT INTO medicine_stock_movements (medicine_id, movement_type, quantity, reason, performed_by)
       VALUES ($1,'in',$2,'Initial stock',$3)`,
      [rows[0].id, req.body.stock_quantity, req.user.id],
    );
  }
  await auditFromRequest(req, 'create', 'pharmacy', rows[0].id, { medicine: req.body.name });
  res.status(201).json({ success: true, data: rows[0], message: 'Medicine added to catalog' });
}

export async function updateMedicine(req, res) {
  const id = Number(req.params.id);
  const updates = medicineFields.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE medicines SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Medicine not found');
  await auditFromRequest(req, 'update', 'pharmacy', id, { fields: updates });
  res.json({ success: true, data: rows[0], message: 'Medicine updated' });
}

export async function deleteMedicine(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query('UPDATE medicines SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  if (!rows[0]) throw ApiError.notFound('Medicine not found');
  await auditFromRequest(req, 'deactivate', 'pharmacy', id, null);
  res.json({ success: true, message: 'Medicine deactivated' });
}

export async function adjustStock(req, res) {
  const id = Number(req.params.id);
  const { type, quantity, reason } = req.body;
  const result = await withTransaction(async (client) => {
    const medicineResult = await client.query('SELECT * FROM medicines WHERE id = $1 AND is_active = TRUE FOR UPDATE', [id]);
    const medicine = medicineResult.rows[0];
    if (!medicine) throw ApiError.notFound('Medicine not found');
    let newQuantity = Number(medicine.stock_quantity);
    if (type === 'in') newQuantity += quantity;
    if (type === 'out') {
      if (newQuantity < quantity) throw ApiError.badRequest('Not enough stock for this deduction');
      newQuantity -= quantity;
    }
    if (type === 'adjustment') newQuantity = quantity;
    await client.query('UPDATE medicines SET stock_quantity = $1 WHERE id = $2', [newQuantity, id]);
    await client.query(
      `INSERT INTO medicine_stock_movements (medicine_id, movement_type, quantity, reason, performed_by)
       VALUES ($1,$2,$3,$4,$5)`,
      [id, type, type === 'adjustment' ? Math.abs(newQuantity - Number(medicine.stock_quantity)) || quantity : quantity, reason, req.user.id],
    );
    return { ...medicine, stock_quantity: newQuantity };
  });
  await auditFromRequest(req, 'stock', 'pharmacy', id, { type, quantity });
  res.json({ success: true, data: result, message: 'Stock updated successfully' });
}

export async function listStockMovements(req, res) {
  const limit = Math.min(500, Number(req.query.limit) || 100);
  const { rows } = await query(`
    SELECT msm.*, m.name AS medicine_name, u.first_name || ' ' || u.last_name AS performed_by_name
    FROM medicine_stock_movements msm JOIN medicines m ON m.id = msm.medicine_id
    LEFT JOIN users u ON u.id = msm.performed_by
    ORDER BY msm.created_at DESC LIMIT $1
  `, [limit]);
  res.json({ success: true, data: rows });
}

export async function listSuppliers(req, res) {
  const params = [];
  let where = '';
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    where = `WHERE name ILIKE $1 OR contact_person ILIKE $1`;
  }
  const { rows } = await query(`SELECT * FROM suppliers ${where} ORDER BY name`, params);
  res.json({ success: true, data: rows });
}

export async function createSupplier(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO suppliers (name, contact_person, phone, email, address, tax_number, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [body.name, body.contact_person || null, body.phone || null, body.email || null,
      body.address || null, body.tax_number || null, body.status || 'active'],
  );
  await auditFromRequest(req, 'create', 'pharmacy', rows[0].id, { type: 'supplier', name: body.name });
  res.status(201).json({ success: true, data: rows[0], message: 'Supplier added' });
}

export async function updateSupplier(req, res) {
  const id = Number(req.params.id);
  const allowed = ['name', 'contact_person', 'phone', 'email', 'address', 'tax_number', 'status'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE suppliers SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Supplier not found');
  await auditFromRequest(req, 'update', 'pharmacy', id, { type: 'supplier' });
  res.json({ success: true, data: rows[0], message: 'Supplier updated' });
}

export async function deleteSupplier(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query("UPDATE suppliers SET status = 'inactive' WHERE id = $1 RETURNING id", [id]);
  if (!rows[0]) throw ApiError.notFound('Supplier not found');
  await auditFromRequest(req, 'deactivate', 'pharmacy', id, { type: 'supplier' });
  res.json({ success: true, message: 'Supplier deactivated' });
}

export async function listPurchases(_req, res) {
  const { rows } = await query(`
    SELECT p.*, s.name AS supplier_name,
      (SELECT COUNT(*)::int FROM purchase_items pi WHERE pi.purchase_id = p.id) AS item_count
    FROM purchases p JOIN suppliers s ON s.id = p.supplier_id
    ORDER BY p.purchase_date DESC, p.id DESC LIMIT 200
  `);
  res.json({ success: true, data: rows });
}

export async function getPurchase(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query(
    'SELECT p.*, s.name AS supplier_name FROM purchases p JOIN suppliers s ON s.id = p.supplier_id WHERE p.id = $1',
    [id],
  );
  if (!rows[0]) throw ApiError.notFound('Purchase not found');
  const items = await query(
    'SELECT pi.*, m.name AS medicine_name, m.unit FROM purchase_items pi JOIN medicines m ON m.id = pi.medicine_id WHERE pi.purchase_id = $1',
    [id],
  );
  res.json({ success: true, data: { ...rows[0], items: items.rows } });
}

export async function createPurchase(req, res) {
  const body = req.body;
  const purchase = await withTransaction(async (client) => {
    const supplier = await client.query('SELECT id FROM suppliers WHERE id = $1', [body.supplier_id]);
    if (!supplier.rows[0]) throw ApiError.badRequest('Select a valid supplier');
    let total = 0;
    for (const item of body.items) {
      const medicine = await client.query('SELECT id, name FROM medicines WHERE id = $1', [item.medicine_id]);
      if (!medicine.rows[0]) throw ApiError.badRequest('One of the selected medicines no longer exists');
      total += Number(item.quantity) * Number(item.unit_price);
    }
    const { rows } = await client.query(
      `INSERT INTO purchases (supplier_id, purchase_date, total_amount, status, notes, created_by)
       VALUES ($1,$2,$3,'received',$4,$5) RETURNING *`,
      [body.supplier_id, body.purchase_date, roundMoney(total), body.notes || null, req.user.id],
    );
    const record = rows[0];
    for (const item of body.items) {
      const lineTotal = roundMoney(Number(item.quantity) * Number(item.unit_price));
      await client.query(
        `INSERT INTO purchase_items (purchase_id, medicine_id, quantity, unit_price, total, batch_no, expiry_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [record.id, item.medicine_id, item.quantity, item.unit_price, lineTotal, item.batch_no || null, item.expiry_date || null],
      );
      await client.query(
        `UPDATE medicines SET stock_quantity = stock_quantity + $1,
          batch_no = COALESCE($2, batch_no), expiry_date = COALESCE($3, expiry_date) WHERE id = $4`,
        [item.quantity, item.batch_no || null, item.expiry_date || null, item.medicine_id],
      );
      await client.query(
        `INSERT INTO medicine_stock_movements (medicine_id, movement_type, quantity, reason, reference_type, reference_id, performed_by)
         VALUES ($1,'in',$2,$3,'purchase',$4,$5)`,
        [item.medicine_id, item.quantity, `Purchase ${record.purchase_no}`, record.id, req.user.id],
      );
    }
    return record;
  });
  await auditFromRequest(req, 'create', 'pharmacy', purchase.id, { purchase_no: purchase.purchase_no });
  res.status(201).json({ success: true, data: purchase, message: 'Purchase recorded and stock updated' });
}
