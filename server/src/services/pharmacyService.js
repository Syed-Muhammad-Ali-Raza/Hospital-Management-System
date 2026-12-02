import { withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { insertInvoice } from './billingService.js';
import { addDaysISO, todayISO } from '../utils/date.js';

export async function dispensePrescription(prescriptionId, userId) {
  return withTransaction(async (client) => {
    const prescriptionResult = await client.query(
      `SELECT pr.*, p.first_name || ' ' || p.last_name AS patient_name, p.patient_code
       FROM prescriptions pr JOIN patients p ON p.id = pr.patient_id
       WHERE pr.id = $1 FOR UPDATE OF pr`,
      [prescriptionId],
    );
    const prescription = prescriptionResult.rows[0];
    if (!prescription) throw ApiError.notFound('Prescription not found');
    if (prescription.status === 'dispensed') throw ApiError.conflict('This prescription has already been dispensed');
    if (prescription.status === 'cancelled') throw ApiError.badRequest('Cancelled prescriptions cannot be dispensed');

    const itemsResult = await client.query(
      `SELECT pi.*, m.name AS medicine_name, m.stock_quantity, m.unit, m.selling_price
       FROM prescription_items pi JOIN medicines m ON m.id = pi.medicine_id
       WHERE pi.prescription_id = $1 FOR UPDATE OF m`,
      [prescriptionId],
    );
    if (!itemsResult.rows.length) throw ApiError.badRequest('Prescription has no medicines');
    const shortages = itemsResult.rows.filter((item) => item.stock_quantity < item.quantity);
    if (shortages.length) {
      throw ApiError.conflict(
        `Insufficient stock for: ${shortages.map((item) => `${item.medicine_name} (need ${item.quantity}, have ${item.stock_quantity})`).join(', ')}`,
      );
    }

    let total = 0;
    for (const item of itemsResult.rows) {
      await client.query('UPDATE medicines SET stock_quantity = stock_quantity - $1 WHERE id = $2', [item.quantity, item.medicine_id]);
      await client.query(
        `INSERT INTO medicine_stock_movements (medicine_id, movement_type, quantity, reason, reference_type, reference_id, performed_by)
         VALUES ($1,'out',$2,$3,'prescription',$4,$5)`,
        [item.medicine_id, item.quantity, `Dispensed on ${prescription.prescription_no}`, prescriptionId, userId],
      );
      total += Number(item.quantity) * Number(item.selling_price);
    }

    await client.query(
      "UPDATE prescriptions SET status = 'dispensed', dispensed_by = $1, dispensed_at = NOW() WHERE id = $2",
      [userId, prescriptionId],
    );

    let invoice = null;
    if (total > 0) {
      invoice = await insertInvoice(client, {
        patientId: prescription.patient_id,
        admissionId: prescription.admission_id || null,
        invoiceDate: todayISO(),
        dueDate: addDaysISO(7),
        notes: `Pharmacy charges for ${prescription.prescription_no}`,
        createdBy: userId,
        items: itemsResult.rows.map((item) => ({
          item_type: 'pharmacy',
          description: `${item.medicine_name} x ${item.quantity} ${item.unit}`,
          quantity: 1,
          unit_price: Number(item.quantity) * Number(item.selling_price),
        })),
      });
    }

    return { prescriptionNo: prescription.prescription_no, total: Number(total.toFixed(2)), invoice };
  });
}
