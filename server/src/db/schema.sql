-- ============================================================
-- Syed Medical Core Hospital Management System - PostgreSQL Schema
-- ============================================================
-- Safe to run on a fresh development database. It drops existing
-- tables owned by this application before recreating them.
-- ============================================================

BEGIN;

DROP TABLE IF EXISTS
  audit_logs, inventory_transactions, inventory_items, inventory_vendors,
  payments, invoice_items, invoices,
  lab_request_items, lab_requests, lab_tests,
  medicine_stock_movements, purchase_items, purchases,
  prescription_items, prescriptions, medicines, suppliers,
  opd_visits, bed_transfers, admissions, beds, rooms, wards,
  attendance, shifts, appointments, doctor_schedules,
  patient_documents, patients, role_permissions, users, departments,
  hospital_settings
CASCADE;

DROP SEQUENCE IF EXISTS
  seq_employee, seq_patient, seq_appointment, seq_admission, seq_visit,
  seq_prescription, seq_purchase, seq_lab_request, seq_invoice, seq_payment,
  seq_inventory_txn
CASCADE;

CREATE SEQUENCE seq_employee START 1;
CREATE SEQUENCE seq_patient START 1;
CREATE SEQUENCE seq_appointment START 1;
CREATE SEQUENCE seq_admission START 1;
CREATE SEQUENCE seq_visit START 1;
CREATE SEQUENCE seq_prescription START 1;
CREATE SEQUENCE seq_purchase START 1;
CREATE SEQUENCE seq_lab_request START 1;
CREATE SEQUENCE seq_invoice START 1;
CREATE SEQUENCE seq_payment START 1;
CREATE SEQUENCE seq_inventory_txn START 1;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ------------------------------------------------------------
-- Organisation
-- ------------------------------------------------------------
CREATE TABLE departments (
  id            SERIAL PRIMARY KEY,
  name          VARCHAR(120) NOT NULL UNIQUE,
  code          VARCHAR(20) UNIQUE,
  description   TEXT,
  phone         VARCHAR(30),
  location      VARCHAR(120),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE users (
  id              SERIAL PRIMARY KEY,
  employee_id     VARCHAR(30) NOT NULL UNIQUE DEFAULT ('EMP-' || lpad(nextval('seq_employee')::text, 4, '0')),
  first_name      VARCHAR(80) NOT NULL,
  last_name       VARCHAR(80) NOT NULL,
  email           VARCHAR(160) NOT NULL,
  password_hash   TEXT NOT NULL,
  role            VARCHAR(30) NOT NULL CHECK (role IN ('admin','doctor','nurse','receptionist','pharmacist','lab_technician','accountant')),
  phone           VARCHAR(30),
  gender          VARCHAR(20) CHECK (gender IN ('male','female','other')),
  date_of_birth   DATE,
  address         TEXT,
  department_id   INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  specialization  VARCHAR(160),
  license_number  VARCHAR(80),
  joined_at       DATE DEFAULT CURRENT_DATE,
  avatar_url      TEXT,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  last_login      TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX uq_users_email_lower ON users (LOWER(email));
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_department ON users(department_id);

ALTER TABLE departments
  ADD COLUMN head_doctor_id INTEGER REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE role_permissions (
  id          SERIAL PRIMARY KEY,
  role        VARCHAR(30) NOT NULL CHECK (role IN ('admin','doctor','nurse','receptionist','pharmacist','lab_technician','accountant')),
  module      VARCHAR(40) NOT NULL,
  can_view    BOOLEAN NOT NULL DEFAULT FALSE,
  can_create  BOOLEAN NOT NULL DEFAULT FALSE,
  can_edit    BOOLEAN NOT NULL DEFAULT FALSE,
  can_delete  BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (role, module)
);

-- ------------------------------------------------------------
-- Patients
-- ------------------------------------------------------------
CREATE TABLE patients (
  id                    SERIAL PRIMARY KEY,
  patient_code          VARCHAR(30) NOT NULL UNIQUE DEFAULT ('PAT-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_patient')::text, 5, '0')),
  first_name            VARCHAR(80) NOT NULL,
  last_name             VARCHAR(80) NOT NULL,
  date_of_birth         DATE,
  gender                VARCHAR(20) CHECK (gender IN ('male','female','other')),
  blood_group           VARCHAR(10),
  phone                 VARCHAR(30),
  email                 VARCHAR(160),
  address               TEXT,
  city                  VARCHAR(80),
  state                 VARCHAR(80),
  postal_code           VARCHAR(20),
  national_id           VARCHAR(50),
  marital_status        VARCHAR(20) CHECK (marital_status IN ('single','married','divorced','widowed','other')),
  occupation            VARCHAR(100),
  emergency_name        VARCHAR(120),
  emergency_relation    VARCHAR(60),
  emergency_phone       VARCHAR(30),
  allergies             TEXT,
  medical_history       TEXT,
  notes                 TEXT,
  photo_url             TEXT,
  is_active             BOOLEAN NOT NULL DEFAULT TRUE,
  created_by            INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_patients_name ON patients(LOWER(first_name), LOWER(last_name));
CREATE INDEX idx_patients_phone ON patients(phone);

CREATE TABLE patient_documents (
  id            SERIAL PRIMARY KEY,
  patient_id    INTEGER NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  title         VARCHAR(160) NOT NULL,
  document_type VARCHAR(60) DEFAULT 'other',
  file_name     VARCHAR(255) NOT NULL,
  file_url      TEXT NOT NULL,
  mime_type     VARCHAR(100),
  file_size     INTEGER,
  uploaded_by   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_patient_documents_patient ON patient_documents(patient_id);

-- ------------------------------------------------------------
-- Scheduling
-- ------------------------------------------------------------
CREATE TABLE doctor_schedules (
  id            SERIAL PRIMARY KEY,
  doctor_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_of_week   SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  slot_minutes  INTEGER NOT NULL DEFAULT 30 CHECK (slot_minutes BETWEEN 5 AND 180),
  max_patients  INTEGER DEFAULT 20,
  room_no       VARCHAR(20),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time),
  UNIQUE (doctor_id, day_of_week, start_time)
);

CREATE TABLE appointments (
  id                SERIAL PRIMARY KEY,
  appointment_no    VARCHAR(30) NOT NULL UNIQUE DEFAULT ('APT-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_appointment')::text, 5, '0')),
  patient_id        INTEGER NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  department_id     INTEGER REFERENCES departments(id) ON DELETE SET NULL,
  appointment_date  DATE NOT NULL,
  start_time        TIME NOT NULL,
  end_time          TIME,
  type              VARCHAR(30) NOT NULL DEFAULT 'consultation' CHECK (type IN ('consultation','follow_up','procedure','emergency')),
  reason            TEXT,
  status            VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled','no_show')),
  notes             TEXT,
  cancel_reason     TEXT,
  created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_appointments_date ON appointments(appointment_date);
CREATE INDEX idx_appointments_doctor ON appointments(doctor_id, appointment_date);
CREATE INDEX idx_appointments_patient ON appointments(patient_id);
CREATE UNIQUE INDEX uq_appointment_active_slot
  ON appointments(doctor_id, appointment_date, start_time)
  WHERE status IN ('scheduled','completed');

CREATE TABLE shifts (
  id          SERIAL PRIMARY KEY,
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  shift_date  DATE NOT NULL,
  shift_type  VARCHAR(20) NOT NULL DEFAULT 'morning' CHECK (shift_type IN ('morning','evening','night')),
  start_time  TIME NOT NULL,
  end_time    TIME NOT NULL,
  ward_id     INTEGER,
  status      VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','absent','leave')),
  notes       TEXT,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, shift_date, shift_type)
);
CREATE INDEX idx_shifts_date ON shifts(shift_date);

CREATE TABLE attendance (
  id              SERIAL PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  check_in        TIME,
  check_out       TIME,
  status          VARCHAR(20) NOT NULL DEFAULT 'present' CHECK (status IN ('present','absent','leave','half_day')),
  notes           TEXT,
  recorded_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, attendance_date)
);
CREATE INDEX idx_attendance_date ON attendance(attendance_date);

-- ------------------------------------------------------------
-- Wards / rooms / beds / admissions
-- ------------------------------------------------------------
CREATE TABLE wards (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(120) NOT NULL UNIQUE,
  ward_type   VARCHAR(40) NOT NULL DEFAULT 'general' CHECK (ward_type IN ('general','icu','private','maternity','pediatric','surgical','emergency')),
  floor       VARCHAR(30),
  capacity    INTEGER NOT NULL DEFAULT 0,
  phone       VARCHAR(30),
  description TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE rooms (
  id            SERIAL PRIMARY KEY,
  ward_id       INTEGER NOT NULL REFERENCES wards(id) ON DELETE CASCADE,
  room_number   VARCHAR(20) NOT NULL,
  room_type     VARCHAR(30) NOT NULL DEFAULT 'standard' CHECK (room_type IN ('standard','private','semi_private','isolation','operation')),
  daily_rate    NUMERIC(12,2) NOT NULL DEFAULT 0,
  status        VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','maintenance','inactive')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (ward_id, room_number)
);

CREATE TABLE beds (
  id            SERIAL PRIMARY KEY,
  room_id       INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  bed_number    VARCHAR(20) NOT NULL,
  bed_type      VARCHAR(30) NOT NULL DEFAULT 'standard',
  status        VARCHAR(20) NOT NULL DEFAULT 'available' CHECK (status IN ('available','occupied','maintenance','reserved')),
  daily_rate    NUMERIC(12,2) NOT NULL DEFAULT 0,
  notes         TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (room_id, bed_number)
);

CREATE TABLE admissions (
  id                SERIAL PRIMARY KEY,
  admission_no      VARCHAR(30) NOT NULL UNIQUE DEFAULT ('ADM-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_admission')::text, 5, '0')),
  patient_id        INTEGER NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  bed_id            INTEGER REFERENCES beds(id) ON DELETE SET NULL,
  ward_id           INTEGER REFERENCES wards(id) ON DELETE SET NULL,
  admitted_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  discharged_at     TIMESTAMPTZ,
  reason            TEXT,
  diagnosis         TEXT,
  status            VARCHAR(20) NOT NULL DEFAULT 'admitted' CHECK (status IN ('admitted','discharged','transferred')),
  discharge_summary TEXT,
  notes             TEXT,
  created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_admissions_patient ON admissions(patient_id);
CREATE INDEX idx_admissions_status ON admissions(status);
CREATE UNIQUE INDEX uq_bed_active_admission
  ON admissions(bed_id)
  WHERE status = 'admitted' AND bed_id IS NOT NULL;

CREATE TABLE bed_transfers (
  id              SERIAL PRIMARY KEY,
  admission_id    INTEGER NOT NULL REFERENCES admissions(id) ON DELETE CASCADE,
  from_bed_id     INTEGER REFERENCES beds(id) ON DELETE SET NULL,
  to_bed_id       INTEGER NOT NULL REFERENCES beds(id) ON DELETE RESTRICT,
  reason          TEXT,
  transferred_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  transferred_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- OPD / IPD clinical
-- ------------------------------------------------------------
CREATE TABLE opd_visits (
  id              SERIAL PRIMARY KEY,
  visit_no        VARCHAR(30) NOT NULL UNIQUE DEFAULT ('OPD-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_visit')::text, 5, '0')),
  patient_id      INTEGER NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  appointment_id  INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
  admission_id    INTEGER REFERENCES admissions(id) ON DELETE SET NULL,
  visit_date      DATE NOT NULL DEFAULT CURRENT_DATE,
  chief_complaint TEXT,
  diagnosis       TEXT,
  notes           TEXT,
  vitals          JSONB NOT NULL DEFAULT '{}'::jsonb,
  fee             NUMERIC(12,2) NOT NULL DEFAULT 0,
  status          VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('open','completed','referred')),
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_opd_visits_patient ON opd_visits(patient_id);
CREATE INDEX idx_opd_visits_date ON opd_visits(visit_date);

CREATE TABLE suppliers (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(160) NOT NULL,
  contact_person  VARCHAR(120),
  phone           VARCHAR(30),
  email           VARCHAR(160),
  address         TEXT,
  tax_number      VARCHAR(60),
  status          VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE medicines (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(160) NOT NULL,
  generic_name    VARCHAR(160),
  category        VARCHAR(80),
  manufacturer    VARCHAR(160),
  batch_no        VARCHAR(60),
  barcode         VARCHAR(80),
  unit            VARCHAR(30) NOT NULL DEFAULT 'tablet',
  purchase_price  NUMERIC(12,2) NOT NULL DEFAULT 0,
  selling_price   NUMERIC(12,2) NOT NULL DEFAULT 0,
  stock_quantity  INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  reorder_level   INTEGER NOT NULL DEFAULT 10,
  expiry_date     DATE,
  supplier_id     INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_medicines_name ON medicines(LOWER(name));
CREATE INDEX idx_medicines_expiry ON medicines(expiry_date);

CREATE TABLE purchases (
  id              SERIAL PRIMARY KEY,
  purchase_no     VARCHAR(30) NOT NULL UNIQUE DEFAULT ('PUR-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_purchase')::text, 5, '0')),
  supplier_id     INTEGER NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  purchase_date   DATE NOT NULL DEFAULT CURRENT_DATE,
  total_amount    NUMERIC(12,2) NOT NULL DEFAULT 0,
  status          VARCHAR(20) NOT NULL DEFAULT 'received' CHECK (status IN ('pending','received','cancelled')),
  notes           TEXT,
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE purchase_items (
  id              SERIAL PRIMARY KEY,
  purchase_id     INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  medicine_id     INTEGER NOT NULL REFERENCES medicines(id) ON DELETE RESTRICT,
  quantity        INTEGER NOT NULL CHECK (quantity > 0),
  unit_price      NUMERIC(12,2) NOT NULL DEFAULT 0,
  total           NUMERIC(12,2) NOT NULL DEFAULT 0,
  batch_no        VARCHAR(60),
  expiry_date     DATE
);

CREATE TABLE prescriptions (
  id              SERIAL PRIMARY KEY,
  prescription_no VARCHAR(30) NOT NULL UNIQUE DEFAULT ('RX-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_prescription')::text, 5, '0')),
  patient_id      INTEGER NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  visit_id        INTEGER REFERENCES opd_visits(id) ON DELETE SET NULL,
  admission_id    INTEGER REFERENCES admissions(id) ON DELETE SET NULL,
  notes           TEXT,
  status          VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','partially_dispensed','dispensed','cancelled')),
  dispensed_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  dispensed_at    TIMESTAMPTZ,
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_prescriptions_patient ON prescriptions(patient_id);
CREATE INDEX idx_prescriptions_status ON prescriptions(status);

CREATE TABLE prescription_items (
  id              SERIAL PRIMARY KEY,
  prescription_id INTEGER NOT NULL REFERENCES prescriptions(id) ON DELETE CASCADE,
  medicine_id     INTEGER NOT NULL REFERENCES medicines(id) ON DELETE RESTRICT,
  dosage          VARCHAR(100),
  frequency       VARCHAR(100),
  duration_days   INTEGER DEFAULT 1,
  quantity        INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  instructions    TEXT
);

CREATE TABLE medicine_stock_movements (
  id              SERIAL PRIMARY KEY,
  medicine_id     INTEGER NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
  movement_type   VARCHAR(20) NOT NULL CHECK (movement_type IN ('in','out','adjustment')),
  quantity        INTEGER NOT NULL,
  reason          VARCHAR(160),
  reference_type  VARCHAR(40),
  reference_id    INTEGER,
  performed_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- Laboratory
-- ------------------------------------------------------------
CREATE TABLE lab_tests (
  id                SERIAL PRIMARY KEY,
  code              VARCHAR(30) NOT NULL UNIQUE,
  name              VARCHAR(160) NOT NULL,
  category          VARCHAR(80),
  sample_type       VARCHAR(60),
  normal_range      VARCHAR(120),
  unit              VARCHAR(40),
  price             NUMERIC(12,2) NOT NULL DEFAULT 0,
  turnaround_hours  INTEGER DEFAULT 24,
  description       TEXT,
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE lab_requests (
  id              SERIAL PRIMARY KEY,
  request_no      VARCHAR(30) NOT NULL UNIQUE DEFAULT ('LAB-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_lab_request')::text, 5, '0')),
  patient_id      INTEGER NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  doctor_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  appointment_id  INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
  priority        VARCHAR(20) NOT NULL DEFAULT 'routine' CHECK (priority IN ('routine','urgent','stat')),
  status          VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','collected','processing','completed','cancelled')),
  notes           TEXT,
  total_amount    NUMERIC(12,2) NOT NULL DEFAULT 0,
  requested_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  collected_at    TIMESTAMPTZ,
  completed_at    TIMESTAMPTZ,
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_lab_requests_patient ON lab_requests(patient_id);
CREATE INDEX idx_lab_requests_status ON lab_requests(status);

CREATE TABLE lab_request_items (
  id              SERIAL PRIMARY KEY,
  lab_request_id  INTEGER NOT NULL REFERENCES lab_requests(id) ON DELETE CASCADE,
  test_id         INTEGER NOT NULL REFERENCES lab_tests(id) ON DELETE RESTRICT,
  price           NUMERIC(12,2) NOT NULL DEFAULT 0,
  status          VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','collected','processing','completed','cancelled')),
  result_value    TEXT,
  result_notes    TEXT,
  result_flag     VARCHAR(20) CHECK (result_flag IN ('normal','high','low','abnormal')),
  completed_at    TIMESTAMPTZ
);

-- ------------------------------------------------------------
-- Billing
-- ------------------------------------------------------------
CREATE TABLE invoices (
  id                  SERIAL PRIMARY KEY,
  invoice_no          VARCHAR(30) NOT NULL UNIQUE DEFAULT ('INV-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_invoice')::text, 5, '0')),
  patient_id          INTEGER NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  appointment_id      INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
  admission_id        INTEGER REFERENCES admissions(id) ON DELETE SET NULL,
  invoice_date        DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date            DATE,
  subtotal            NUMERIC(12,2) NOT NULL DEFAULT 0,
  discount            NUMERIC(12,2) NOT NULL DEFAULT 0,
  tax                 NUMERIC(12,2) NOT NULL DEFAULT 0,
  insurance_coverage  NUMERIC(12,2) NOT NULL DEFAULT 0,
  total               NUMERIC(12,2) NOT NULL DEFAULT 0,
  paid_amount         NUMERIC(12,2) NOT NULL DEFAULT 0,
  balance             NUMERIC(12,2) NOT NULL DEFAULT 0,
  status              VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partial','paid','cancelled','refunded')),
  notes               TEXT,
  created_by          INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_invoices_patient ON invoices(patient_id);
CREATE INDEX idx_invoices_date ON invoices(invoice_date);
CREATE INDEX idx_invoices_status ON invoices(status);

CREATE TABLE invoice_items (
  id              SERIAL PRIMARY KEY,
  invoice_id      INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  item_type       VARCHAR(30) NOT NULL DEFAULT 'other' CHECK (item_type IN ('consultation','procedure','room','pharmacy','laboratory','inventory','other')),
  description     VARCHAR(255) NOT NULL,
  quantity        NUMERIC(12,2) NOT NULL DEFAULT 1,
  unit_price      NUMERIC(12,2) NOT NULL DEFAULT 0,
  total           NUMERIC(12,2) NOT NULL DEFAULT 0
);

CREATE TABLE payments (
  id              SERIAL PRIMARY KEY,
  receipt_no      VARCHAR(30) NOT NULL UNIQUE DEFAULT ('PAY-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_payment')::text, 5, '0')),
  invoice_id      INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount          NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  method          VARCHAR(20) NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','card','online','cheque')),
  reference       VARCHAR(120),
  paid_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  received_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_payments_invoice ON payments(invoice_id);
CREATE INDEX idx_payments_paid_at ON payments(paid_at);

-- ------------------------------------------------------------
-- General inventory
-- ------------------------------------------------------------
CREATE TABLE inventory_vendors (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(160) NOT NULL,
  contact_person  VARCHAR(120),
  phone           VARCHAR(30),
  email           VARCHAR(160),
  address         TEXT,
  status          VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active','inactive')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE inventory_items (
  id              SERIAL PRIMARY KEY,
  name            VARCHAR(160) NOT NULL,
  category        VARCHAR(80) DEFAULT 'consumable',
  sku             VARCHAR(60) UNIQUE,
  unit            VARCHAR(30) NOT NULL DEFAULT 'piece',
  quantity        INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  reorder_level   INTEGER NOT NULL DEFAULT 5,
  unit_cost       NUMERIC(12,2) NOT NULL DEFAULT 0,
  location        VARCHAR(120),
  vendor_id       INTEGER REFERENCES inventory_vendors(id) ON DELETE SET NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE inventory_transactions (
  id              SERIAL PRIMARY KEY,
  transaction_no  VARCHAR(30) NOT NULL UNIQUE DEFAULT ('STK-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('seq_inventory_txn')::text, 5, '0')),
  item_id         INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  transaction_type VARCHAR(20) NOT NULL CHECK (transaction_type IN ('in','out','adjustment')),
  quantity        INTEGER NOT NULL,
  reason          VARCHAR(200),
  performed_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- Administration
-- ------------------------------------------------------------
CREATE TABLE audit_logs (
  id          BIGSERIAL PRIMARY KEY,
  user_id     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(40) NOT NULL,
  module      VARCHAR(40) NOT NULL,
  entity_id   VARCHAR(60),
  details     JSONB,
  ip_address  VARCHAR(60),
  user_agent  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);

CREATE TABLE hospital_settings (
  id                  INTEGER PRIMARY KEY CHECK (id = 1),
  name                VARCHAR(160) NOT NULL,
  legal_name          VARCHAR(160),
  address             TEXT,
  city                VARCHAR(80),
  country             VARCHAR(80),
  phone               VARCHAR(30),
  email               VARCHAR(160),
  website             VARCHAR(160),
  logo_url            TEXT,
  registration_no     VARCHAR(80),
  tax_number          VARCHAR(80),
  currency            VARCHAR(10) NOT NULL DEFAULT 'USD',
  timezone            VARCHAR(60) NOT NULL DEFAULT 'Asia/Karachi',
  opening_time        TIME DEFAULT '08:00',
  closing_time        TIME DEFAULT '20:00',
  invoice_footer      TEXT,
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ------------------------------------------------------------
-- Updated-at triggers
-- ------------------------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'departments','users','patients','doctor_schedules','appointments','shifts',
    'attendance','wards','rooms','beds','admissions','opd_visits','suppliers',
    'medicines','purchases','prescriptions','lab_tests','lab_requests','invoices',
    'inventory_vendors','inventory_items'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated ON %I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION set_updated_at()', t, t);
  END LOOP;
END;
$$;

COMMIT;
