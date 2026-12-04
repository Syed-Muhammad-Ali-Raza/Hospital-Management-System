export const cx = (...classes) => classes.filter(Boolean).join(' ');

export function formatCurrency(value, currency) {
  const resolved = currency || localStorage.getItem('hms_currency') || 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: resolved,
      maximumFractionDigits: 2,
    }).format(Number(value || 0));
  } catch {
    return `$${Number(value || 0).toFixed(2)}`;
  }
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(Number(value || 0));
}

export function formatDate(value, fallback = ' - ') {
  if (!value) return fallback;
  const date = new Date(String(value).length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateShort(value, fallback = ' - ') {
  if (!value) return fallback;
  const date = new Date(String(value).length === 10 ? `${value}T12:00:00` : value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatTime(value, fallback = ' - ') {
  if (!value) return fallback;
  const [hours, minutes] = String(value).slice(0, 5).split(':').map(Number);
  if (Number.isNaN(hours)) return fallback;
  const date = new Date();
  date.setHours(hours, minutes || 0, 0, 0);
  return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

export function formatDateTime(value, fallback = ' - ') {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function todayInput() {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

export function dateInputDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

export function initials(first, last) {
  return `${String(first || '').charAt(0)}${String(last || '').charAt(0)}`.toUpperCase() || ' - ';
}

export function fullName(person) {
  if (!person) return ' - ';
  return `${person.first_name || ''} ${person.last_name || ''}`.trim() || person.name || ' - ';
}

export function calcAge(dateOfBirth) {
  if (!dateOfBirth) return ' - ';
  const dob = new Date(String(dateOfBirth).slice(0, 10));
  if (Number.isNaN(dob.getTime())) return ' - ';
  const diff = Date.now() - dob.getTime();
  return `${Math.max(0, Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000)))} yrs`;
}

export function roleLabel(role) {
  const labels = {
    admin: 'Administrator',
    doctor: 'Doctor',
    nurse: 'Nurse',
    receptionist: 'Receptionist',
    pharmacist: 'Pharmacist',
    lab_technician: 'Lab Technician',
    accountant: 'Accountant',
  };
  return labels[role] || role || ' - ';
}

export function titleCase(value) {
  return String(value || '')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function downloadBlob(response, fallbackName) {
  const disposition = response.headers?.['content-disposition'] || '';
  const match = disposition.match(/filename="?([^"]+)"?/);
  const filename = match?.[1] || fallbackName;
  const url = URL.createObjectURL(new Blob([response.data], { type: response.headers['content-type'] }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
