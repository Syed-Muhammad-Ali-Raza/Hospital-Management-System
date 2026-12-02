export const ROLES = [
  { value: 'admin', label: 'Administrator' },
  { value: 'doctor', label: 'Doctor' },
  { value: 'nurse', label: 'Nurse' },
  { value: 'receptionist', label: 'Receptionist' },
  { value: 'pharmacist', label: 'Pharmacist' },
  { value: 'lab_technician', label: 'Lab Technician' },
  { value: 'accountant', label: 'Accountant' },
];

export const MODULES = [
  ['dashboard', 'Dashboard'],
  ['patients', 'Patients'],
  ['appointments', 'Appointments'],
  ['staff', 'Doctors & staff'],
  ['opd_ipd', 'OPD / IPD'],
  ['beds', 'Beds & wards'],
  ['pharmacy', 'Pharmacy'],
  ['laboratory', 'Laboratory'],
  ['billing', 'Billing'],
  ['inventory', 'Inventory'],
  ['reports', 'Reports'],
  ['settings', 'Settings'],
];

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

export const APPOINTMENT_TYPES = [
  { value: 'consultation', label: 'Consultation' },
  { value: 'follow_up', label: 'Follow-up' },
  { value: 'procedure', label: 'Procedure' },
  { value: 'emergency', label: 'Emergency' },
];

export const APPOINTMENT_STATUSES = ['scheduled', 'completed', 'cancelled', 'no_show'];

export const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'card', label: 'Card' },
  { value: 'online', label: 'Online' },
  { value: 'cheque', label: 'Cheque' },
];

export const INVOICE_ITEM_TYPES = [
  { value: 'consultation', label: 'Consultation' },
  { value: 'procedure', label: 'Procedure' },
  { value: 'room', label: 'Room / bed' },
  { value: 'pharmacy', label: 'Pharmacy' },
  { value: 'laboratory', label: 'Laboratory' },
  { value: 'inventory', label: 'Inventory' },
  { value: 'other', label: 'Other' },
];

export const WARD_TYPES = ['general', 'icu', 'private', 'maternity', 'pediatric', 'surgical', 'emergency'];

export const SHIFT_TYPES = [
  { value: 'morning', label: 'Morning', start: '08:00', end: '16:00' },
  { value: 'evening', label: 'Evening', start: '16:00', end: '00:00' },
  { value: 'night', label: 'Night', start: '00:00', end: '08:00' },
];

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const LAB_STATUSES = ['pending', 'collected', 'processing', 'completed', 'cancelled'];

export const PERMISSION_ACTIONS = [
  ['can_view', 'View'],
  ['can_create', 'Create'],
  ['can_edit', 'Edit'],
  ['can_delete', 'Delete'],
];
