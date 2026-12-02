import { roundMoney } from '../utils/ids.js';
import { addDaysISO, todayISO } from '../utils/date.js';

export function computeInvoiceTotals(items, discount = 0, tax = 0, insurance = 0, paid = 0) {
  const subtotal = roundMoney(items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unit_price), 0));
  const total = roundMoney(subtotal - Number(discount || 0) + Number(tax || 0));
  const balance = roundMoney(Math.max(0, total - Number(insurance || 0) - Number(paid || 0)));
  return { subtotal, total, balance };
}

export async function insertInvoice(client, {
  patientId,
  appointmentId = null,
  admissionId = null,
  invoiceDate = todayISO(),
  dueDate = addDaysISO(14),
  discount = 0,
  tax = 0,
  insurance = 0,
  notes = null,
  createdBy = null,
  items,
}) {
  const { subtotal, total, balance } = computeInvoiceTotals(items, discount, tax, insurance, 0);
  const { rows } = await client.query(
    `INSERT INTO invoices (patient_id, appointment_id, admission_id, invoice_date, due_date,
       subtotal, discount, tax, insurance_coverage, total, paid_amount, balance, status, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$11,$12,$13,$14) RETURNING *`,
    [patientId, appointmentId, admissionId, invoiceDate, dueDate, subtotal, discount, tax,
      insurance, total, balance, balance <= 0 ? 'paid' : 'unpaid', notes, createdBy],
  );
  const invoice = rows[0];
  for (const item of items) {
    await client.query(
      `INSERT INTO invoice_items (invoice_id, item_type, description, quantity, unit_price, total)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [invoice.id, item.item_type, item.description, item.quantity, item.unit_price,
        roundMoney(Number(item.quantity) * Number(item.unit_price))],
    );
  }
  return invoice;
}
