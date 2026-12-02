import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { auditFromRequest } from '../services/auditService.js';

export async function listItems(req, res) {
  const params = [];
  const conditions = ['i.is_active = TRUE'];
  if (req.query.search) {
    params.push(`%${String(req.query.search).trim()}%`);
    conditions.push(`(i.name ILIKE $${params.length} OR i.sku ILIKE $${params.length})`);
  }
  if (req.query.category) {
    params.push(req.query.category);
    conditions.push(`i.category = $${params.length}`);
  }
  if (req.query.lowStock === 'true') conditions.push('i.quantity <= i.reorder_level');
  const { rows } = await query(`
    SELECT i.*, v.name AS vendor_name,
      CASE WHEN i.quantity = 0 THEN 'out' WHEN i.quantity <= i.reorder_level THEN 'low' ELSE 'ok' END AS stock_status
    FROM inventory_items i LEFT JOIN inventory_vendors v ON v.id = i.vendor_id
    WHERE ${conditions.join(' AND ')} ORDER BY i.name
  `, params);
  res.json({ success: true, data: rows });
}

export async function createItem(req, res) {
  const body = req.body;
  const item = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO inventory_items (name, category, sku, unit, quantity, reorder_level, unit_cost, location, vendor_id, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [body.name, body.category || null, body.sku || null, body.unit, body.quantity, body.reorder_level,
        body.unit_cost, body.location || null, body.vendor_id || null, body.is_active ?? true],
    );
    if (body.quantity > 0) {
      await client.query(
        `INSERT INTO inventory_transactions (item_id, transaction_type, quantity, reason, performed_by)
         VALUES ($1,'in',$2,'Initial stock',$3)`,
        [rows[0].id, body.quantity, req.user.id],
      );
    }
    return rows[0];
  });
  await auditFromRequest(req, 'create', 'inventory', item.id, { name: body.name });
  res.status(201).json({ success: true, data: item, message: 'Inventory item created' });
}

export async function updateItem(req, res) {
  const id = Number(req.params.id);
  const allowed = ['name', 'category', 'sku', 'unit', 'reorder_level', 'unit_cost', 'location', 'vendor_id', 'is_active'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE inventory_items SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Inventory item not found');
  await auditFromRequest(req, 'update', 'inventory', id, { fields: updates });
  res.json({ success: true, data: rows[0], message: 'Inventory item updated' });
}

export async function deleteItem(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query('UPDATE inventory_items SET is_active = FALSE WHERE id = $1 RETURNING id', [id]);
  if (!rows[0]) throw ApiError.notFound('Inventory item not found');
  await auditFromRequest(req, 'deactivate', 'inventory', id, null);
  res.json({ success: true, message: 'Inventory item deactivated' });
}

export async function listTransactions(req, res) {
  const { rows } = await query(`
    SELECT t.*, i.name AS item_name, i.unit, u.first_name || ' ' || u.last_name AS performed_by_name
    FROM inventory_transactions t JOIN inventory_items i ON i.id = t.item_id
    LEFT JOIN users u ON u.id = t.performed_by
    ORDER BY t.created_at DESC LIMIT 300
  `);
  res.json({ success: true, data: rows });
}

export async function createTransaction(req, res) {
  const body = req.body;
  const transaction = await withTransaction(async (client) => {
    const itemResult = await client.query('SELECT * FROM inventory_items WHERE id = $1 FOR UPDATE', [body.item_id]);
    const item = itemResult.rows[0];
    if (!item) throw ApiError.notFound('Inventory item not found');
    let newQuantity = Number(item.quantity);
    if (body.transaction_type === 'in') newQuantity += body.quantity;
    if (body.transaction_type === 'out') {
      if (newQuantity < body.quantity) throw ApiError.badRequest('Not enough stock for this issue');
      newQuantity -= body.quantity;
    }
    if (body.transaction_type === 'adjustment') newQuantity = body.quantity;
    await client.query('UPDATE inventory_items SET quantity = $1 WHERE id = $2', [newQuantity, body.item_id]);
    const { rows } = await client.query(
      `INSERT INTO inventory_transactions (item_id, transaction_type, quantity, reason, performed_by)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [body.item_id, body.transaction_type, body.quantity, body.reason, req.user.id],
    );
    return { ...rows[0], new_quantity: newQuantity };
  });
  await auditFromRequest(req, 'stock', 'inventory', body.item_id, { type: body.transaction_type, quantity: body.quantity });
  res.status(201).json({ success: true, data: transaction, message: 'Stock transaction recorded' });
}

export async function listVendors(_req, res) {
  const { rows } = await query(`
    SELECT v.*, (SELECT COUNT(*)::int FROM inventory_items i WHERE i.vendor_id = v.id) AS item_count
    FROM inventory_vendors v ORDER BY v.name
  `);
  res.json({ success: true, data: rows });
}

export async function createVendor(req, res) {
  const body = req.body;
  const { rows } = await query(
    `INSERT INTO inventory_vendors (name, contact_person, phone, email, address, status)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [body.name, body.contact_person || null, body.phone || null, body.email || null, body.address || null, body.status || 'active'],
  );
  await auditFromRequest(req, 'create', 'inventory', rows[0].id, { type: 'vendor', name: body.name });
  res.status(201).json({ success: true, data: rows[0], message: 'Vendor added' });
}

export async function updateVendor(req, res) {
  const id = Number(req.params.id);
  const allowed = ['name', 'contact_person', 'phone', 'email', 'address', 'status'];
  const updates = allowed.filter((field) => req.body[field] !== undefined);
  if (!updates.length) throw ApiError.badRequest('No fields supplied for update');
  const params = updates.map((field) => req.body[field] === '' ? null : req.body[field]);
  params.push(id);
  const { rows } = await query(
    `UPDATE inventory_vendors SET ${updates.map((field, index) => `${field} = $${index + 1}`).join(', ')} WHERE id = $${params.length} RETURNING *`,
    params,
  );
  if (!rows[0]) throw ApiError.notFound('Vendor not found');
  await auditFromRequest(req, 'update', 'inventory', id, { type: 'vendor' });
  res.json({ success: true, data: rows[0], message: 'Vendor updated' });
}

export async function deleteVendor(req, res) {
  const id = Number(req.params.id);
  const { rows } = await query("UPDATE inventory_vendors SET status = 'inactive' WHERE id = $1 RETURNING id", [id]);
  if (!rows[0]) throw ApiError.notFound('Vendor not found');
  await auditFromRequest(req, 'deactivate', 'inventory', id, { type: 'vendor' });
  res.json({ success: true, message: 'Vendor deactivated' });
}
