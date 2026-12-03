import { z } from 'zod';

const text = (max = 255) => z.string().trim().min(1, 'This field is required').max(max);
const optionalText = (max = 2000) => z.string().trim().max(max).optional().nullable();
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a valid date (YYYY-MM-DD)');
const optionalDate = dateString.optional().nullable();
const timeString = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use a valid time (HH:MM)');
const optionalTime = timeString.optional().nullable();
const money = z.coerce.number().min(0, 'Amount cannot be negative');
const id = z.coerce.number().int().positive('Select a valid record');
const optionalId = z.coerce.number().int().positive().optional().nullable();
const email = z.string().trim().email('Enter a valid email address').max(160);
const phone = z.string().trim().max(30).optional().nullable();

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required').max(200),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters').max(100),
});

export const profileUpdateSchema = z.object({
  first_name: text(80),
  last_name: text(80),
  phone,
  gender: z.enum(['male', 'female', 'other']).optional().nullable(),
  date_of_birth: optionalDate,
  address: optionalText(500),
});

export const patientCreateSchema = z.object({
  first_name: text(80),
  last_name: text(80),
  date_of_birth: optionalDate,
  gender: z.enum(['male', 'female', 'other']).optional().nullable(),
  blood_group: z.string().trim().max(10).optional().nullable(),
  phone: phone,
  email: z.union([z.string().trim().email('Enter a valid email'), z.literal(''), z.null()]).optional(),
  address: optionalText(500),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(80).optional().nullable(),
  postal_code: z.string().trim().max(20).optional().nullable(),
  national_id: z.string().trim().max(50).optional().nullable(),
  marital_status: z.enum(['single', 'married', 'divorced', 'widowed', 'other']).optional().nullable(),
  occupation: z.string().trim().max(100).optional().nullable(),
  emergency_name: z.string().trim().max(120).optional().nullable(),
  emergency_relation: z.string().trim().max(60).optional().nullable(),
  emergency_phone: phone,
  allergies: optionalText(2000),
  medical_history: optionalText(5000),
  notes: optionalText(2000),
});

export const patientUpdateSchema = patientCreateSchema.partial();

export const appointmentSchema = z.object({
  patient_id: id,
  doctor_id: id,
  department_id: optionalId,
  appointment_date: dateString,
  start_time: timeString,
  end_time: optionalTime,
  type: z.enum(['consultation', 'follow_up', 'procedure', 'emergency']).default('consultation'),
  reason: optionalText(1000),
  notes: optionalText(1000),
});

export const appointmentUpdateSchema = appointmentSchema.partial().extend({
  status: z.enum(['scheduled', 'completed', 'cancelled', 'no_show']).optional(),
  cancel_reason: optionalText(500),
});

export const userCreateSchema = z.object({
  first_name: text(80),
  last_name: text(80),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  role: z.enum(['admin', 'doctor', 'nurse', 'receptionist', 'pharmacist', 'lab_technician', 'accountant']),
  phone: phone,
  gender: z.enum(['male', 'female', 'other']).optional().nullable(),
  date_of_birth: optionalDate,
  address: optionalText(500),
  department_id: optionalId,
  specialization: z.string().trim().max(160).optional().nullable(),
  license_number: z.string().trim().max(80).optional().nullable(),
  joined_at: optionalDate,
  is_active: z.boolean().optional(),
});

export const userUpdateSchema = userCreateSchema.partial().omit({ password: true }).extend({
  password: z.string().min(8).max(100).optional(),
});

export const attendanceSchema = z.object({
  user_id: id,
  attendance_date: dateString,
  check_in: optionalTime,
  check_out: optionalTime,
  status: z.enum(['present', 'absent', 'leave', 'half_day']).default('present'),
  notes: optionalText(500),
});

export const shiftSchema = z.object({
  user_id: id,
  shift_date: dateString,
  shift_type: z.enum(['morning', 'evening', 'night']).default('morning'),
  start_time: timeString,
  end_time: timeString,
  ward_id: optionalId,
  status: z.enum(['scheduled', 'completed', 'absent', 'leave']).optional(),
  notes: optionalText(500),
});

export const scheduleSchema = z.object({
  doctor_id: id,
  day_of_week: z.coerce.number().int().min(0).max(6),
  start_time: timeString,
  end_time: timeString,
  slot_minutes: z.coerce.number().int().min(5).max(180).default(30),
  max_patients: z.coerce.number().int().min(1).max(100).optional(),
  room_no: z.string().trim().max(20).optional().nullable(),
  is_active: z.boolean().optional(),
});

export const departmentSchema = z.object({
  name: text(120),
  code: z.string().trim().max(20).optional().nullable(),
  description: optionalText(1000),
  phone: phone,
  location: z.string().trim().max(120).optional().nullable(),
  head_doctor_id: optionalId,
  is_active: z.boolean().optional(),
});

const prescriptionItemSchema = z.object({
  medicine_id: id,
  dosage: z.string().trim().max(100).optional().nullable(),
  frequency: z.string().trim().max(100).optional().nullable(),
  duration_days: z.coerce.number().int().min(1).max(365).default(1),
  quantity: z.coerce.number().int().min(1).max(10000),
  instructions: optionalText(500),
});

export const visitSchema = z.object({
  patient_id: id,
  doctor_id: id,
  appointment_id: optionalId,
  admission_id: optionalId,
  visit_date: dateString,
  chief_complaint: optionalText(2000),
  diagnosis: optionalText(2000),
  notes: optionalText(4000),
  vitals: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
  fee: money.optional(),
  status: z.enum(['open', 'completed', 'referred']).default('completed'),
  prescription_notes: optionalText(1000),
  prescription_items: z.array(prescriptionItemSchema).optional(),
});

export const prescriptionSchema = z.object({
  patient_id: id,
  doctor_id: id,
  visit_id: optionalId,
  admission_id: optionalId,
  notes: optionalText(2000),
  items: z.array(prescriptionItemSchema).min(1, 'Add at least one medicine'),
});

export const admissionSchema = z.object({
  patient_id: id,
  doctor_id: id,
  bed_id: id,
  admitted_at: z.string().optional().nullable(),
  reason: optionalText(2000),
  diagnosis: optionalText(2000),
  notes: optionalText(2000),
});

export const transferSchema = z.object({
  bed_id: id,
  reason: optionalText(500),
});

export const dischargeSchema = z.object({
  discharge_summary: text(8000),
  diagnosis: optionalText(2000),
  discharged_at: z.string().optional().nullable(),
});

export const wardSchema = z.object({
  name: text(120),
  ward_type: z.enum(['general', 'icu', 'private', 'maternity', 'pediatric', 'surgical', 'emergency']),
  floor: z.string().trim().max(30).optional().nullable(),
  capacity: z.coerce.number().int().min(0).default(0),
  phone: phone,
  description: optionalText(1000),
  is_active: z.boolean().optional(),
});

export const roomSchema = z.object({
  ward_id: id,
  room_number: text(20),
  room_type: z.enum(['standard', 'private', 'semi_private', 'isolation', 'operation']),
  daily_rate: money,
  status: z.enum(['active', 'maintenance', 'inactive']).default('active'),
});

export const bedSchema = z.object({
  room_id: id,
  bed_number: text(20),
  bed_type: z.string().trim().max(30).default('standard'),
  status: z.enum(['available', 'occupied', 'maintenance', 'reserved']).default('available'),
  daily_rate: money,
  notes: optionalText(500),
});

export const medicineSchema = z.object({
  name: text(160),
  generic_name: z.string().trim().max(160).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  manufacturer: z.string().trim().max(160).optional().nullable(),
  batch_no: z.string().trim().max(60).optional().nullable(),
  barcode: z.string().trim().max(80).optional().nullable(),
  unit: z.string().trim().max(30).default('tablet'),
  purchase_price: money.default(0),
  selling_price: money.default(0),
  stock_quantity: z.coerce.number().int().min(0).default(0),
  reorder_level: z.coerce.number().int().min(0).default(10),
  expiry_date: optionalDate,
  supplier_id: optionalId,
  is_active: z.boolean().optional(),
});

export const stockAdjustmentSchema = z.object({
  type: z.enum(['in', 'out', 'adjustment']),
  quantity: z.coerce.number().int().min(1),
  reason: text(160),
});

export const supplierSchema = z.object({
  name: text(160),
  contact_person: z.string().trim().max(120).optional().nullable(),
  phone: phone,
  email: z.union([z.string().trim().email(), z.literal(''), z.null()]).optional(),
  address: optionalText(500),
  tax_number: z.string().trim().max(60).optional().nullable(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const purchaseSchema = z.object({
  supplier_id: id,
  purchase_date: dateString,
  notes: optionalText(1000),
  items: z.array(z.object({
    medicine_id: id,
    quantity: z.coerce.number().int().min(1),
    unit_price: money,
    batch_no: z.string().trim().max(60).optional().nullable(),
    expiry_date: optionalDate,
  })).min(1, 'Add at least one purchase item'),
});

export const labTestSchema = z.object({
  code: text(30),
  name: text(160),
  category: z.string().trim().max(80).optional().nullable(),
  sample_type: z.string().trim().max(60).optional().nullable(),
  normal_range: z.string().trim().max(120).optional().nullable(),
  unit: z.string().trim().max(40).optional().nullable(),
  price: money,
  turnaround_hours: z.coerce.number().int().min(1).max(720).optional(),
  description: optionalText(1000),
  is_active: z.boolean().optional(),
});

export const labRequestSchema = z.object({
  patient_id: id,
  doctor_id: id,
  appointment_id: optionalId,
  priority: z.enum(['routine', 'urgent', 'stat']).default('routine'),
  notes: optionalText(1000),
  test_ids: z.array(id).min(1, 'Select at least one test'),
});

export const labResultSchema = z.object({
  result_value: text(1000),
  result_notes: optionalText(1000),
  result_flag: z.enum(['normal', 'high', 'low', 'abnormal']).optional().nullable(),
});

export const invoiceItemSchema = z.object({
  item_type: z.enum(['consultation', 'procedure', 'room', 'pharmacy', 'laboratory', 'inventory', 'other']),
  description: text(255),
  quantity: z.coerce.number().positive().default(1),
  unit_price: money,
});

export const invoiceSchema = z.object({
  patient_id: id,
  appointment_id: optionalId,
  admission_id: optionalId,
  invoice_date: dateString,
  due_date: optionalDate,
  discount: money.default(0),
  tax: money.default(0),
  insurance_coverage: money.default(0),
  notes: optionalText(1000),
  items: z.array(invoiceItemSchema).min(1, 'Add at least one invoice item'),
});

export const paymentSchema = z.object({
  amount: z.coerce.number().positive('Payment must be greater than zero'),
  method: z.enum(['cash', 'card', 'online', 'cheque']),
  reference: z.string().trim().max(120).optional().nullable(),
  notes: optionalText(500),
});

export const inventoryItemSchema = z.object({
  name: text(160),
  category: z.string().trim().max(80).optional().nullable(),
  sku: z.string().trim().max(60).optional().nullable(),
  unit: z.string().trim().max(30).default('piece'),
  quantity: z.coerce.number().int().min(0).default(0),
  reorder_level: z.coerce.number().int().min(0).default(5),
  unit_cost: money.default(0),
  location: z.string().trim().max(120).optional().nullable(),
  vendor_id: optionalId,
  is_active: z.boolean().optional(),
});

export const inventoryTransactionSchema = z.object({
  item_id: id,
  transaction_type: z.enum(['in', 'out', 'adjustment']),
  quantity: z.coerce.number().int().min(1),
  reason: text(200),
});

export const vendorSchema = z.object({
  name: text(160),
  contact_person: z.string().trim().max(120).optional().nullable(),
  phone: phone,
  email: z.union([z.string().trim().email(), z.literal(''), z.null()]).optional(),
  address: optionalText(500),
  status: z.enum(['active', 'inactive']).optional(),
});

export const hospitalSettingsSchema = z.object({
  name: text(160),
  legal_name: z.string().trim().max(160).optional().nullable(),
  address: optionalText(500),
  city: z.string().trim().max(80).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
  phone: phone,
  email: z.union([z.string().trim().email(), z.literal(''), z.null()]).optional(),
  website: z.string().trim().max(160).optional().nullable(),
  logo_url: z.string().trim().max(1000).optional().nullable(),
  registration_no: z.string().trim().max(80).optional().nullable(),
  tax_number: z.string().trim().max(80).optional().nullable(),
  currency: z.string().trim().min(1).max(10),
  timezone: z.string().trim().min(1).max(60),
  opening_time: optionalTime,
  closing_time: optionalTime,
  invoice_footer: optionalText(1000),
});

export const permissionsSchema = z.object({
  permissions: z.array(z.object({
    role: z.enum(['admin', 'doctor', 'nurse', 'receptionist', 'pharmacist', 'lab_technician', 'accountant']),
    module: z.string().trim().min(1).max(40),
    can_view: z.boolean(),
    can_create: z.boolean(),
    can_edit: z.boolean(),
    can_delete: z.boolean(),
  })).min(1),
});
