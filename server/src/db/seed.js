import bcrypt from 'bcryptjs';
import { pool } from '../config/db.js';
import { env } from '../config/env.js';

const TODAY = new Date();
const isoDate = (date) => date.toISOString().slice(0, 10);
const addDays = (days, base = TODAY) => {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  return date;
};
const addMonths = (months) => {
  const date = new Date(TODAY);
  date.setMonth(date.getMonth() + months);
  return date;
};
const at = (date, time) => `${isoDate(date)}T${time}:00`;
const money = (value) => Number(Number(value).toFixed(2));

const MODULES = [
  'dashboard', 'patients', 'appointments', 'staff', 'opd_ipd', 'beds',
  'pharmacy', 'laboratory', 'billing', 'inventory', 'reports', 'settings',
];

const allow = (view = false, create = false, edit = false, remove = false) => ({
  view, create, edit, delete: remove,
});
const none = allow();
const full = allow(true, true, true, true);

const PERMISSIONS = {
  admin: Object.fromEntries(MODULES.map((module) => [module, full])),
  doctor: {
    dashboard: allow(true), patients: allow(true, false, true), appointments: allow(true, true, true),
    staff: allow(true), opd_ipd: allow(true, true, true), beds: allow(true),
    pharmacy: allow(true), laboratory: allow(true, true, true), billing: allow(true),
    inventory: none, reports: allow(true), settings: none,
  },
  nurse: {
    dashboard: allow(true), patients: allow(true, true, true), appointments: allow(true, false, true),
    staff: allow(true), opd_ipd: allow(true, true, true), beds: allow(true, true, true),
    pharmacy: allow(true), laboratory: allow(true, false, true), billing: allow(true),
    inventory: allow(true), reports: allow(true), settings: none,
  },
  receptionist: {
    dashboard: allow(true), patients: full, appointments: full, staff: allow(true),
    opd_ipd: allow(true, true, false), beds: allow(true), pharmacy: allow(true),
    laboratory: allow(true), billing: allow(true, true, true), inventory: none,
    reports: allow(true), settings: none,
  },
  pharmacist: {
    dashboard: allow(true), patients: allow(true), appointments: allow(true),
    staff: none, opd_ipd: allow(true), beds: none, pharmacy: full,
    laboratory: none, billing: allow(true, true, false), inventory: allow(true, true, true),
    reports: allow(true), settings: none,
  },
  lab_technician: {
    dashboard: allow(true), patients: allow(true), appointments: allow(true),
    staff: none, opd_ipd: allow(true), beds: none, pharmacy: none,
    laboratory: full, billing: allow(true), inventory: none, reports: allow(true), settings: none,
  },
  accountant: {
    dashboard: allow(true), patients: allow(true), appointments: allow(true),
    staff: allow(true), opd_ipd: allow(true), beds: allow(true), pharmacy: allow(true),
    laboratory: allow(true), billing: full, inventory: allow(true), reports: full,
    settings: allow(true),
  },
};

async function insert(client, table, data) {
  const keys = Object.keys(data);
  const values = keys.map((key) => data[key]);
  const placeholders = keys.map((_, index) => `$${index + 1}`);
  const sql = `INSERT INTO ${table} (${keys.map((key) => `"${key}"`).join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`;
  const { rows } = await client.query(sql, values);
  return rows[0];
}

async function truncateAll(client) {
  await client.query(`
    TRUNCATE TABLE
      audit_logs, inventory_transactions, inventory_items, inventory_vendors,
      payments, invoice_items, invoices, lab_request_items, lab_requests, lab_tests,
      medicine_stock_movements, purchase_items, purchases, prescription_items,
      prescriptions, medicines, suppliers, opd_visits, bed_transfers, admissions,
      beds, rooms, wards, attendance, shifts, appointments, doctor_schedules,
      patient_documents, patients, role_permissions, users, departments, hospital_settings
    RESTART IDENTITY CASCADE;
  `);
  for (const sequence of [
    'seq_employee', 'seq_patient', 'seq_appointment', 'seq_admission', 'seq_visit',
    'seq_prescription', 'seq_purchase', 'seq_lab_request', 'seq_invoice', 'seq_payment',
    'seq_inventory_txn',
  ]) {
    await client.query(`ALTER SEQUENCE ${sequence} RESTART WITH 1`);
  }
}

export async function seedDatabase() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await truncateAll(client);

    console.log('Seeding departments and users...');
    const departmentNames = [
      ['General Medicine', 'GEN', 'General outpatient care and internal medicine', 'Ground Floor'],
      ['Cardiology', 'CARD', 'Heart and cardiovascular care', 'First Floor'],
      ['Pediatrics', 'PED', 'Care for infants, children and adolescents', 'Second Floor'],
      ['Orthopedics', 'ORTH', 'Bone, joint and musculoskeletal care', 'First Floor'],
      ['Obstetrics & Gynecology', 'OBGYN', 'Women health and maternity services', 'Second Floor'],
      ['Emergency', 'EMR', '24/7 emergency and trauma care', 'Ground Floor'],
      ['General Surgery', 'SURG', 'Surgical consultation and procedures', 'Third Floor'],
      ['Radiology', 'RAD', 'Diagnostic imaging services', 'Basement'],
    ];
    const departments = {};
    for (const [name, code, description, location] of departmentNames) {
      departments[code] = await insert(client, 'departments', {
        name, code, description, location, phone: '+1-555-0100', is_active: true,
      });
    }

    const passwordHash = await bcrypt.hash(env.seedPassword, 10);
    const userSpecs = [
      ['Amina', 'Yousaf', 'admin@medicore.local', 'admin', 'GEN', null, '+1-555-0201', 'female'],
      ['Sarah', 'Ahmed', 'doctor@medicore.local', 'doctor', 'CARD', 'Interventional Cardiology', '+1-555-0202', 'female'],
      ['David', 'Chen', 'dr.chen@medicore.local', 'doctor', 'GEN', 'Internal Medicine', '+1-555-0203', 'male'],
      ['Ayesha', 'Khan', 'dr.khan@medicore.local', 'doctor', 'PED', 'Pediatric Medicine', '+1-555-0204', 'female'],
      ['Michael', 'Ross', 'dr.ross@medicore.local', 'doctor', 'ORTH', 'Orthopedic Surgery', '+1-555-0205', 'male'],
      ['Emily', 'Davis', 'nurse@medicore.local', 'nurse', 'GEN', null, '+1-555-0206', 'female'],
      ['Olivia', 'Brown', 'reception@medicore.local', 'receptionist', 'GEN', null, '+1-555-0207', 'female'],
      ['Mark', 'Johnson', 'pharmacy@medicore.local', 'pharmacist', 'GEN', null, '+1-555-0208', 'male'],
      ['Priya', 'Patel', 'lab@medicore.local', 'lab_technician', 'RAD', null, '+1-555-0209', 'female'],
      ['James', 'Wilson', 'accounts@medicore.local', 'accountant', 'GEN', null, '+1-555-0210', 'male'],
      ['Robert', 'Taylor', 'nurse.taylor@medicore.local', 'nurse', 'EMR', null, '+1-555-0211', 'male'],
      ['Lina', 'Martinez', 'reception2@medicore.local', 'receptionist', 'PED', null, '+1-555-0212', 'female'],
    ];

    const users = {};
    for (const [first_name, last_name, email, role, deptCode, specialization, phone, gender] of userSpecs) {
      users[email] = await insert(client, 'users', {
        first_name, last_name, email, password_hash: passwordHash, role,
        department_id: departments[deptCode].id, specialization, phone, gender,
        license_number: role === 'doctor' ? `MD-${Math.floor(10000 + Math.random() * 89999)}` : null,
        address: '100 Health Avenue, Springfield', joined_at: isoDate(addDays(-500)),
        is_active: true,
      });
    }
    await client.query('UPDATE departments SET head_doctor_id = $1 WHERE code = $2', [users['doctor@medicore.local'].id, 'CARD']);
    await client.query('UPDATE departments SET head_doctor_id = $1 WHERE code = $2', [users['dr.chen@medicore.local'].id, 'GEN']);
    await client.query('UPDATE departments SET head_doctor_id = $1 WHERE code = $2', [users['dr.khan@medicore.local'].id, 'PED']);

    for (const role of Object.keys(PERMISSIONS)) {
      for (const module of MODULES) {
        const permission = PERMISSIONS[role][module] || none;
        await insert(client, 'role_permissions', {
          role, module, can_view: permission.view, can_create: permission.create,
          can_edit: permission.edit, can_delete: permission.delete,
        });
      }
    }

    console.log('Seeding patients...');
    const patientSpecs = [
      ['Emma', 'Thompson', '1988-04-12', 'female', 'O+', '+1-555-1001', 'emma.thompson@example.com', 'Penicillin', 'Hypertension diagnosed 2021'],
      ['Liam', 'Walker', '1975-09-23', 'male', 'A+', '+1-555-1002', 'liam.walker@example.com', 'None', 'Type 2 diabetes, managed with metformin'],
      ['Sophia', 'Lee', '1992-01-30', 'female', 'B+', '+1-555-1003', 'sophia.lee@example.com', 'Sulfa drugs', 'No significant history'],
      ['Noah', 'Harris', '2016-06-18', 'male', 'O-', '+1-555-1004', 'noah.harris@example.com', 'Peanuts', 'Asthma since age 5'],
      ['Ava', 'Martin', '1969-11-05', 'female', 'AB+', '+1-555-1005', 'ava.martin@example.com', 'Aspirin', 'Osteoarthritis, high cholesterol'],
      ['Ethan', 'Clark', '1983-03-14', 'male', 'A-', '+1-555-1006', 'ethan.clark@example.com', 'None', 'Appendectomy 2010'],
      ['Mia', 'Lewis', '1995-07-22', 'female', 'B-', '+1-555-1007', 'mia.lewis@example.com', 'Latex', 'Migraine with aura'],
      ['Lucas', 'Robinson', '1958-12-09', 'male', 'O+', '+1-555-1008', 'lucas.robinson@example.com', 'Codeine', 'Coronary artery disease, CABG 2018'],
      ['Isabella', 'Young', '2001-05-27', 'female', 'A+', '+1-555-1009', 'isabella.young@example.com', 'None', 'No significant history'],
      ['Mason', 'King', '1979-08-02', 'male', 'AB-', '+1-555-1010', 'mason.king@example.com', 'Ibuprofen', 'Chronic lower back pain'],
      ['Amelia', 'Wright', '1990-10-16', 'female', 'O+', '+1-555-1011', 'amelia.wright@example.com', 'Penicillin, shellfish', 'Pregnant, second trimester'],
      ['James', 'Scott', '2010-02-08', 'male', 'B+', '+1-555-1012', 'james.scott@example.com', 'None', 'Frequent tonsillitis'],
      ['Harper', 'Green', '1986-06-04', 'female', 'A-', '+1-555-1013', 'harper.green@example.com', 'Metformin', 'Polycystic ovary syndrome'],
      ['Benjamin', 'Baker', '1954-01-19', 'male', 'O-', '+1-555-1014', 'benjamin.baker@example.com', 'None', 'COPD, former smoker'],
    ];
    const patients = [];
    for (const [first_name, last_name, dob, gender, blood_group, phone, email, allergies, medical_history] of patientSpecs) {
      const patient = await insert(client, 'patients', {
        first_name, last_name, date_of_birth: dob, gender, blood_group, phone, email,
        address: `${Math.floor(10 + Math.random() * 90)} Maple Street`, city: 'Springfield',
        state: 'Illinois', postal_code: '62704', marital_status: 'married',
        occupation: 'Professional', emergency_name: 'Family Contact', emergency_relation: 'Spouse',
        emergency_phone: phone.replace(/\d{4}$/, '9999'), allergies, medical_history,
        created_by: users['reception@medicore.local'].id,
      });
      patients.push(patient);
    }

    console.log('Seeding schedules and appointments...');
    const doctors = [
      users['doctor@medicore.local'], users['dr.chen@medicore.local'],
      users['dr.khan@medicore.local'], users['dr.ross@medicore.local'],
    ];
    for (const doctor of doctors) {
      for (const day of [1, 2, 3, 4, 5]) {
        await insert(client, 'doctor_schedules', {
          doctor_id: doctor.id, day_of_week: day, start_time: '09:00', end_time: '13:00',
          slot_minutes: 30, max_patients: 8, room_no: `R-${doctor.id}0${day}`,
        });
        if (day !== 5) {
          await insert(client, 'doctor_schedules', {
            doctor_id: doctor.id, day_of_week: day, start_time: '14:00', end_time: '17:00',
            slot_minutes: 30, max_patients: 6, room_no: `R-${doctor.id}0${day}`,
          });
        }
      }
    }

    const appointmentStatuses = ['completed', 'completed', 'scheduled', 'cancelled', 'no_show', 'scheduled', 'completed'];
    const appointmentDates = [-6, -4, -2, 0, 0, 1, 2, 3, 5, 7, -1, 0, 4, 8, -9];
    for (let index = 0; index < appointmentDates.length; index += 1) {
      const doctor = doctors[index % doctors.length];
      const patient = patients[index % patients.length];
      const date = addDays(appointmentDates[index]);
      const hour = 9 + Math.floor(index / 2);
      const status = appointmentStatuses[index % appointmentStatuses.length];
      await insert(client, 'appointments', {
        patient_id: patient.id, doctor_id: doctor.id, department_id: doctor.department_id,
        appointment_date: isoDate(date), start_time: `${String(hour).padStart(2, '0')}:00`,
        end_time: `${String(hour).padStart(2, '0')}:30`, type: index % 3 === 0 ? 'follow_up' : 'consultation',
        reason: ['Chest pain evaluation', 'Routine diabetes check', 'Child fever', 'Knee pain follow-up', 'Annual physical'][index % 5],
        status, created_by: users['reception@medicore.local'].id,
        cancel_reason: status === 'cancelled' ? 'Patient requested cancellation' : null,
      });
    }

    console.log('Seeding wards, rooms, beds and admissions...');
    const wardSpecs = [
      ['General Ward A', 'general', '1', 10, '+1-555-3001'],
      ['Intensive Care Unit', 'icu', '2', 6, '+1-555-3002'],
      ['Private Suites', 'private', '3', 6, '+1-555-3003'],
      ['Maternity Ward', 'maternity', '2', 8, '+1-555-3004'],
    ];
    const wards = [];
    for (const [name, ward_type, floor, capacity, phone] of wardSpecs) {
      wards.push(await insert(client, 'wards', {
        name, ward_type, floor, capacity, phone, description: `${name} inpatient services`, is_active: true,
      }));
    }
    const rooms = [];
    const roomPlan = [
      [wards[0], 'G-101', 'standard', 120], [wards[0], 'G-102', 'standard', 120],
      [wards[1], 'ICU-01', 'isolation', 450], [wards[1], 'ICU-02', 'isolation', 450],
      [wards[2], 'P-201', 'private', 300], [wards[2], 'P-202', 'private', 300],
      [wards[3], 'M-301', 'private', 250], [wards[3], 'M-302', 'semi_private', 180],
    ];
    const roomWard = [];
    for (const [ward, room_number, room_type, daily_rate] of roomPlan) {
      rooms.push(await insert(client, 'rooms', {
        ward_id: ward.id, room_number, room_type, daily_rate, status: 'active',
      }));
      roomWard.push(ward);
    }
    const beds = [];
    for (let roomIndex = 0; roomIndex < rooms.length; roomIndex += 1) {
      const room = rooms[roomIndex];
      const bedCount = room.room_number.startsWith('ICU') ? 2 : room.room_number.startsWith('P-') ? 1 : 3;
      for (let bedIndex = 1; bedIndex <= bedCount; bedIndex += 1) {
        beds.push(await insert(client, 'beds', {
          room_id: room.id, bed_number: `${room.room_number}-${bedIndex}`, bed_type: 'standard',
          status: 'available', daily_rate: room.daily_rate,
        }));
      }
    }

    const activeAdmissions = [];
    for (let index = 0; index < 3; index += 1) {
      const bed = beds[index];
      const room = rooms.find((r) => r.id === bed.room_id);
      const admission = await insert(client, 'admissions', {
        patient_id: patients[index + 1].id, doctor_id: doctors[index % doctors.length].id,
        bed_id: bed.id, ward_id: room.ward_id, admitted_at: at(addDays(-2 - index, TODAY), '10:30'),
        reason: ['Observation for chest pain', 'Pneumonia treatment', 'Post-operative recovery'][index],
        diagnosis: ['Unstable angina', 'Community-acquired pneumonia', 'Knee replacement'][index],
        status: 'admitted', created_by: users['nurse@medicore.local'].id,
        notes: 'Monitor vitals every four hours.',
      });
      activeAdmissions.push(admission);
      await client.query("UPDATE beds SET status = 'occupied' WHERE id = $1", [bed.id]);
    }
    const dischargedBed = beds[8];
    await insert(client, 'admissions', {
      patient_id: patients[7].id, doctor_id: doctors[0].id, bed_id: dischargedBed.id,
      ward_id: rooms.find((r) => r.id === dischargedBed.room_id).ward_id,
      admitted_at: at(addDays(-12, TODAY), '08:15'), discharged_at: at(addDays(-8, TODAY), '11:00'),
      reason: 'Chest pain observation', diagnosis: 'Stable angina',
      status: 'discharged', discharge_summary: 'Patient stabilized on medical therapy. Follow up in cardiology clinic in two weeks.',
      created_by: users['doctor@medicore.local'].id,
    });
    await client.query("UPDATE beds SET status = 'maintenance' WHERE id = $1", [beds[12].id]);

    console.log('Seeding clinical visits and prescriptions...');
    const visits = [];
    for (let index = 0; index < 6; index += 1) {
      visits.push(await insert(client, 'opd_visits', {
        patient_id: patients[index].id, doctor_id: doctors[index % doctors.length].id,
        visit_date: isoDate(addDays(-index)), chief_complaint: ['Chest tightness', 'High blood sugar', 'Fever and cough', 'Knee stiffness', 'Routine checkup', 'Headache'][index],
        diagnosis: ['Angina pectoris', 'Type 2 diabetes mellitus', 'Upper respiratory infection', 'Osteoarthritis', 'Healthy adult', 'Tension headache'][index],
        notes: 'Patient advised lifestyle modification and follow-up.',
        vitals: JSON.stringify({ temperature: '98.6 F', bp: '128/84', pulse: '78', weight: '72 kg', height: '170 cm' }),
        fee: money(80 + index * 10), status: 'completed', created_by: users['doctor@medicore.local'].id,
      }));
    }

    const suppliers = [];
    for (const [name, contact_person, phone, email] of [
      ['MediSupply Co.', 'Daniel Reed', '+1-555-4001', 'orders@medisupply.example'],
      ['PharmaLink Distribution', 'Grace Kim', '+1-555-4002', 'sales@pharmalink.example'],
      ['HealthBridge Wholesale', 'Omar Farooq', '+1-555-4003', 'hello@healthbridge.example'],
      ['CarePlus Medical', 'Nina Lopez', '+1-555-4004', 'support@careplus.example'],
    ]) {
      suppliers.push(await insert(client, 'suppliers', {
        name, contact_person, phone, email, address: 'Industrial Area, Springfield', tax_number: `TAX-${Math.floor(1000 + Math.random() * 8999)}`, status: 'active',
      }));
    }

    const medicineSpecs = [
      ['Amoxicillin 500mg', 'Amoxicillin', 'Antibiotic', 'MediSupply Co.', 'Capsule', 0.35, 0.9, 240, 50, 420],
      ['Metformin 500mg', 'Metformin HCl', 'Antidiabetic', 'PharmaLink Distribution', 'Tablet', 0.12, 0.4, 520, 100, 300],
      ['Atorvastatin 20mg', 'Atorvastatin', 'Statin', 'PharmaLink Distribution', 'Tablet', 0.2, 0.75, 36, 40, 240],
      ['Paracetamol 500mg', 'Acetaminophen', 'Analgesic', 'HealthBridge Wholesale', 'Tablet', 0.05, 0.2, 1200, 200, 500],
      ['Omeprazole 20mg', 'Omeprazole', 'Antacid', 'MediSupply Co.', 'Capsule', 0.18, 0.6, 180, 50, 45],
      ['Amlodipine 5mg', 'Amlodipine', 'Antihypertensive', 'CarePlus Medical', 'Tablet', 0.14, 0.5, 310, 80, 190],
      ['Salbutamol Inhaler', 'Salbutamol', 'Respiratory', 'CarePlus Medical', 'Inhaler', 4.5, 9.5, 22, 15, 25],
      ['Ibuprofen 400mg', 'Ibuprofen', 'NSAID', 'HealthBridge Wholesale', 'Tablet', 0.08, 0.3, 90, 100, 380],
      ['Azithromycin 250mg', 'Azithromycin', 'Antibiotic', 'PharmaLink Distribution', 'Tablet', 0.5, 1.4, 8, 30, 270],
      ['Insulin Glargine', 'Insulin Glargine', 'Antidiabetic', 'MediSupply Co.', 'Vial', 18, 32, 31, 10, 150],
    ];
    const medicines = [];
    for (const [name, generic_name, category, supplierName, unit, purchase_price, selling_price, stock_quantity, reorder_level, expiryInDays] of medicineSpecs) {
      medicines.push(await insert(client, 'medicines', {
        name, generic_name, category, manufacturer: 'MediCore Pharma', batch_no: `B${Math.floor(10000 + Math.random() * 89999)}`,
        barcode: `890${Math.floor(100000000 + Math.random() * 899999999)}`, unit,
        purchase_price, selling_price, stock_quantity, reorder_level,
        expiry_date: isoDate(addDays(expiryInDays)), supplier_id: suppliers.find((s) => s.name === supplierName).id,
        is_active: true,
      }));
    }

    const prescription = await insert(client, 'prescriptions', {
      patient_id: patients[0].id, doctor_id: doctors[0].id, visit_id: visits[0].id,
      notes: 'Take medicines after meals.', status: 'pending', created_by: doctors[0].id,
    });
    await insert(client, 'prescription_items', {
      prescription_id: prescription.id, medicine_id: medicines[1].id,
      dosage: '500 mg', frequency: 'Twice daily', duration_days: 30, quantity: 60, instructions: 'After breakfast and dinner',
    });
    await insert(client, 'prescription_items', {
      prescription_id: prescription.id, medicine_id: medicines[2].id,
      dosage: '20 mg', frequency: 'Once daily', duration_days: 30, quantity: 30, instructions: 'At bedtime',
    });
    const prescription2 = await insert(client, 'prescriptions', {
      patient_id: patients[4].id, doctor_id: doctors[1].id, visit_id: visits[4].id,
      status: 'dispensed', dispensed_by: users['pharmacy@medicore.local'].id,
      dispensed_at: at(addDays(-3), '15:45'), created_by: doctors[1].id,
    });
    await insert(client, 'prescription_items', {
      prescription_id: prescription2.id, medicine_id: medicines[5].id,
      dosage: '5 mg', frequency: 'Once daily', duration_days: 30, quantity: 30, instructions: 'Morning',
    });

    console.log('Seeding purchases and lab data...');
    const purchases = [];
    for (let index = 0; index < 2; index += 1) {
      const purchase = await insert(client, 'purchases', {
        supplier_id: suppliers[index].id, purchase_date: isoDate(addDays(-20 - index * 5)),
        total_amount: 0, status: 'received', notes: 'Monthly stock replenishment',
        created_by: users['pharmacy@medicore.local'].id,
      });
      let total = 0;
      for (let itemIndex = 0; itemIndex < 2; itemIndex += 1) {
        const medicine = medicines[index * 2 + itemIndex];
        const quantity = 50 + itemIndex * 25;
        const unitPrice = Number(medicine.purchase_price);
        total += quantity * unitPrice;
        await insert(client, 'purchase_items', {
          purchase_id: purchase.id, medicine_id: medicine.id, quantity,
          unit_price: unitPrice, total: money(quantity * unitPrice),
          batch_no: `PB-${purchase.id}-${itemIndex}`, expiry_date: isoDate(addDays(365)),
        });
        await insert(client, 'medicine_stock_movements', {
          medicine_id: medicine.id, movement_type: 'in', quantity,
          reason: 'Purchase received', reference_type: 'purchase', reference_id: purchase.id,
          performed_by: users['pharmacy@medicore.local'].id,
        });
      }
      await client.query('UPDATE purchases SET total_amount = $1 WHERE id = $2', [money(total), purchase.id]);
      purchases.push(purchase);
    }

    const labTestSpecs = [
      ['CBC', 'Complete Blood Count', 'Hematology', 'Blood', '4.0 - 11.0', '10^3/uL', 25, 4],
      ['FBS', 'Fasting Blood Sugar', 'Biochemistry', 'Blood', '70 - 100', 'mg/dL', 15, 2],
      ['HBA1C', 'Hemoglobin A1c', 'Biochemistry', 'Blood', '4.0 - 5.6', '%', 35, 24],
      ['LFT', 'Liver Function Test', 'Biochemistry', 'Blood', 'ALT 7 - 56', 'U/L', 45, 12],
      ['RFT', 'Renal Function Test', 'Biochemistry', 'Blood', 'Creatinine 0.6 - 1.2', 'mg/dL', 40, 12],
      ['TSH', 'Thyroid Stimulating Hormone', 'Endocrinology', 'Blood', '0.4 - 4.0', 'mIU/L', 30, 24],
      ['URINE', 'Urinalysis', 'Clinical Pathology', 'Urine', 'Negative', '-', 12, 2],
      ['ECG', 'Electrocardiogram', 'Cardiology', 'N/A', 'Normal sinus rhythm', '-', 50, 1],
    ];
    const labTests = [];
    for (const [code, name, category, sample_type, normal_range, unit, price, turnaround_hours] of labTestSpecs) {
      labTests.push(await insert(client, 'lab_tests', {
        code, name, category, sample_type, normal_range, unit, price, turnaround_hours,
        description: `${name} diagnostic test`, is_active: true,
      }));
    }

    const labStatuses = ['pending', 'collected', 'processing', 'completed', 'completed'];
    const labRequests = [];
    for (let index = 0; index < 6; index += 1) {
      const status = labStatuses[index % labStatuses.length];
      const request = await insert(client, 'lab_requests', {
        patient_id: patients[index].id, doctor_id: doctors[index % doctors.length].id,
        priority: index % 4 === 0 ? 'urgent' : 'routine', status,
        notes: 'Please process on priority.' , total_amount: 0,
        requested_at: at(addDays(-index), '09:30'),
        collected_at: ['collected', 'processing', 'completed'].includes(status) ? at(addDays(-index), '10:15') : null,
        completed_at: status === 'completed' ? at(addDays(-index), '14:00') : null,
        created_by: doctors[index % doctors.length].id,
      });
      let total = 0;
      const testCount = index % 2 === 0 ? 2 : 1;
      for (let itemIndex = 0; itemIndex < testCount; itemIndex += 1) {
        const test = labTests[(index + itemIndex) % labTests.length];
        total += Number(test.price);
        await insert(client, 'lab_request_items', {
          lab_request_id: request.id, test_id: test.id, price: test.price,
          status: status === 'completed' ? 'completed' : status === 'cancelled' ? 'cancelled' : status,
          result_value: status === 'completed' ? ['12.4', '96', '5.2', '28', '0.9'][itemIndex % 5] : null,
          result_flag: status === 'completed' ? 'normal' : null,
          result_notes: status === 'completed' ? 'Within reference range.' : null,
          completed_at: status === 'completed' ? at(addDays(-index), '14:00') : null,
        });
      }
      await client.query('UPDATE lab_requests SET total_amount = $1 WHERE id = $2', [money(total), request.id]);
      labRequests.push(request);
    }

    console.log('Seeding invoices, payments and inventory...');
    const invoiceSpecs = [
      { patient: patients[0], offset: 0, items: [['consultation', 'Cardiology consultation', 1, 120], ['laboratory', 'CBC + FBS', 1, 40]], discount: 0, tax: 0, insurance: 0, payment: 160, method: 'card' },
      { patient: patients[1], offset: 0, items: [['consultation', 'General medicine consultation', 1, 80], ['pharmacy', 'Metformin 500mg x 60', 1, 24]], discount: 4, tax: 0, insurance: 0, payment: 100, method: 'cash' },
      { patient: patients[2], offset: -1, items: [['consultation', 'Pediatric consultation', 1, 90], ['laboratory', 'Urinalysis', 1, 12]], discount: 0, tax: 0, insurance: 0, payment: 102, method: 'online' },
      { patient: patients[3], offset: -4, items: [['room', 'Private room - 2 nights', 2, 300], ['procedure', 'Minor procedure', 1, 250]], discount: 50, tax: 0, insurance: 100, payment: 700, method: 'card' },
      { patient: patients[4], offset: -8, items: [['consultation', 'Orthopedic consultation', 1, 110], ['pharmacy', 'Amlodipine 5mg x 30', 1, 15]], discount: 0, tax: 0, insurance: 0, payment: 60, method: 'cash' },
      { patient: patients[5], offset: 0, items: [['consultation', 'General consultation', 1, 80], ['laboratory', 'Liver Function Test', 1, 45]], discount: 0, tax: 0, insurance: 0, payment: 0, method: null },
      { patient: patients[6], offset: -35, items: [['consultation', 'Neurology consultation', 1, 130], ['procedure', 'ECG', 1, 50]], discount: 0, tax: 0, insurance: 0, payment: 180, method: 'card' },
      { patient: patients[7], offset: -65, items: [['room', 'General ward - 4 nights', 4, 120], ['laboratory', 'Cardiac panel', 1, 95]], discount: 35, tax: 0, insurance: 0, payment: 540, method: 'online' },
      { patient: patients[8], offset: -95, items: [['consultation', 'Annual physical', 1, 100], ['laboratory', 'CBC', 1, 25]], discount: 0, tax: 0, insurance: 0, payment: 125, method: 'cash' },
      { patient: patients[9], offset: -125, items: [['consultation', 'Orthopedic consultation', 1, 110], ['pharmacy', 'Ibuprofen 400mg x 30', 1, 9]], discount: 9, tax: 0, insurance: 0, payment: 110, method: 'card' },
      { patient: patients[10], offset: -160, items: [['consultation', 'Maternity checkup', 1, 120], ['laboratory', 'CBC + TSH', 1, 55]], discount: 0, tax: 0, insurance: 60, payment: 115, method: 'online' },
      { patient: patients[11], offset: -190, items: [['consultation', 'Pediatric consultation', 1, 90]], discount: 0, tax: 0, insurance: 0, payment: 90, method: 'cash' },
    ];
    for (const spec of invoiceSpecs) {
      const subtotal = spec.items.reduce((sum, item) => sum + item[2] * item[3], 0);
      const total = money(subtotal - spec.discount + spec.tax);
      const balance = money(Math.max(0, total - spec.insurance - spec.payment));
      const status = balance <= 0 ? 'paid' : spec.payment > 0 ? 'partial' : 'unpaid';
      const invoice = await insert(client, 'invoices', {
        patient_id: spec.patient.id, invoice_date: isoDate(addDays(spec.offset)),
        due_date: isoDate(addDays(spec.offset + 14)), subtotal: money(subtotal),
        discount: spec.discount, tax: spec.tax, insurance_coverage: spec.insurance,
        total, paid_amount: spec.payment, balance, status,
        notes: status === 'unpaid' ? 'Payment pending at reception.' : null,
        created_by: users['accounts@medicore.local'].id,
      });
      for (const [item_type, description, quantity, unit_price] of spec.items) {
        await insert(client, 'invoice_items', {
          invoice_id: invoice.id, item_type, description, quantity,
          unit_price, total: money(quantity * unit_price),
        });
      }
      if (spec.payment > 0) {
        const paymentDate = spec.offset === 0 ? TODAY : addDays(spec.offset);
        await insert(client, 'payments', {
          invoice_id: invoice.id, amount: spec.payment, method: spec.method,
          reference: spec.method === 'online' ? `TXN-${Math.floor(100000 + Math.random() * 899999)}` : null,
          paid_at: at(paymentDate, '13:20'), received_by: users['accounts@medicore.local'].id,
          notes: 'Payment recorded at billing counter.',
        });
      }
    }

    const vendors = [];
    for (const [name, contact_person, phone, email] of [
      ['SafeCare Equipment', 'Helen Park', '+1-555-5001', 'sales@safecare.example'],
      ['OfficePlus Supplies', 'Chris Adams', '+1-555-5002', 'orders@officeplus.example'],
      ['CleanMed Solutions', 'Fatima Noor', '+1-555-5003', 'info@cleanmed.example'],
    ]) {
      vendors.push(await insert(client, 'inventory_vendors', {
        name, contact_person, phone, email, address: 'Commerce Park, Springfield', status: 'active',
      }));
    }
    const inventorySpecs = [
      ['Nitrile Examination Gloves', 'consumable', 'GLV-001', 'box', 85, 20, 8.5, 'Store Room A', 0],
      ['Surgical Masks', 'consumable', 'MSK-002', 'box', 12, 25, 6, 'Store Room A', 0],
      ['Digital Thermometer', 'equipment', 'THM-003', 'piece', 18, 5, 24, 'Equipment Room', 0],
      ['Wheelchair', 'equipment', 'WCH-004', 'piece', 4, 2, 150, 'Equipment Room', 0],
      ['Hand Sanitizer 500ml', 'consumable', 'SAN-005', 'bottle', 48, 15, 3.5, 'Store Room B', 2],
      ['IV Cannula 20G', 'consumable', 'IVC-006', 'box', 30, 10, 12, 'Store Room B', 2],
      ['Blood Pressure Monitor', 'equipment', 'BPM-007', 'piece', 7, 3, 45, 'Equipment Room', 0],
      ['Disposable Syringes 5ml', 'consumable', 'SYR-008', 'box', 62, 20, 7, 'Store Room A', 2],
    ];
    const inventoryItems = [];
    for (const [name, category, sku, unit, quantity, reorder_level, unit_cost, location, vendorIndex] of inventorySpecs) {
      inventoryItems.push(await insert(client, 'inventory_items', {
        name, category, sku, unit, quantity, reorder_level, unit_cost, location,
        vendor_id: vendors[vendorIndex].id, is_active: true,
      }));
    }
    for (let index = 0; index < 6; index += 1) {
      const item = inventoryItems[index % inventoryItems.length];
      await insert(client, 'inventory_transactions', {
        item_id: item.id, transaction_type: index % 3 === 0 ? 'in' : 'out',
        quantity: index % 3 === 0 ? 20 : 5,
        reason: index % 3 === 0 ? 'Stock received from vendor' : 'Issued to ward',
        performed_by: users['nurse@medicore.local'].id,
      });
    }

    console.log('Seeding shifts, attendance and audit logs...');
    const shiftTypes = [['morning', '08:00', '16:00'], ['evening', '16:00', '00:00'], ['night', '00:00', '08:00']];
    const shiftUsers = [
      users['nurse@medicore.local'], users['nurse.taylor@medicore.local'],
      users['doctor@medicore.local'], users['dr.chen@medicore.local'],
      users['reception@medicore.local'], users['pharmacy@medicore.local'],
    ];
    for (let dayOffset = -3; dayOffset <= 6; dayOffset += 1) {
      for (let index = 0; index < shiftUsers.length; index += 1) {
        const [shift_type, start_time, end_time] = shiftTypes[(index + dayOffset + 30) % 3];
        await insert(client, 'shifts', {
          user_id: shiftUsers[index].id, shift_date: isoDate(addDays(dayOffset)),
          shift_type, start_time, end_time, status: dayOffset < 0 ? 'completed' : 'scheduled',
          created_by: users['admin@medicore.local'].id,
        });
      }
    }
    for (let dayOffset = -6; dayOffset <= 0; dayOffset += 1) {
      for (let index = 0; index < 6; index += 1) {
        const status = (index + dayOffset + 20) % 9 === 0 ? 'absent' : 'present';
        await insert(client, 'attendance', {
          user_id: shiftUsers[index].id, attendance_date: isoDate(addDays(dayOffset)),
          check_in: status === 'present' ? '08:02' : null,
          check_out: status === 'present' ? '16:10' : null,
          status, recorded_by: users['admin@medicore.local'].id,
        });
      }
    }
    for (const [action, module, details] of [
      ['login', 'auth', 'Administrator signed in'],
      ['create', 'patients', 'Registered patient Emma Thompson'],
      ['update', 'appointments', 'Rescheduled appointment'],
      ['dispense', 'pharmacy', 'Dispensed prescription RX-00002'],
      ['payment', 'billing', 'Recorded card payment'],
    ]) {
      await insert(client, 'audit_logs', {
        user_id: users['admin@medicore.local'].id, action, module,
        entity_id: String(Math.floor(1 + Math.random() * 10)),
        details: JSON.stringify({ message: details }), ip_address: '127.0.0.1',
        user_agent: 'Seed script',
      });
    }

    await insert(client, 'hospital_settings', {
      id: 1, name: 'MediCore General Hospital', legal_name: 'MediCore Health Systems LLC',
      address: '100 Health Avenue', city: 'Springfield', country: 'United States',
      phone: '+1-555-0100', email: 'info@medicore.local', website: 'https://medicore.local',
      registration_no: 'REG-HOSP-2024-118', tax_number: 'TAX-88-920144', currency: 'USD',
      timezone: 'Asia/Karachi', opening_time: '08:00', closing_time: '20:00',
      invoice_footer: 'Thank you for choosing MediCore. Please retain this invoice for your records.',
    });

    await client.query('COMMIT');
    console.log('Seed data inserted successfully.');
    console.log(`Login: ${env.seedAdminEmail} / ${env.seedPassword}`);
    console.log('All sample accounts use the same password.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

const isDirectRun = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/db/seed.js');
if (isDirectRun) {
  seedDatabase()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (error) => {
      console.error('Seeding failed:', error);
      await pool.end();
      process.exit(1);
    });
}
