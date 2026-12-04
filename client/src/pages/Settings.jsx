import { useEffect, useMemo, useState } from 'react';
import {
  Activity, BadgeCheck, Building2, Check, Clock3, DatabaseBackup, Download, Eye,
  FileJson, Globe2, HardDriveDownload, KeyRound, Lock, Mail, MapPin, Pencil, Phone,
  Plus, RefreshCw, Save, Search, ShieldCheck, ShieldEllipsis, Trash2, Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { MODULES, PERMISSION_ACTIONS, ROLES } from '../lib/constants';
import { downloadBlob, formatDateTime, roleLabel, titleCase } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Avatar, Badge, Button, Field, Input, Modal, PageHeader, SearchInput, Select, Tabs,
  Textarea,
} from '../components/ui';
import { DataTable, Pagination } from '../components/DataTable';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'PKR', 'INR', 'AED', 'SAR', 'CAD', 'AUD', 'JPY', 'CNY', 'NGN', 'KES', 'ZAR', 'BDT'];
const TIMEZONES = [
  'UTC', 'Asia/Karachi', 'Asia/Dubai', 'Asia/Riyadh', 'Asia/Kolkata', 'Asia/Dhaka',
  'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago',
  'America/Los_Angeles', 'Africa/Lagos', 'Africa/Nairobi', 'Australia/Sydney',
];

const emptyHospital = {
  name: '', legal_name: '', address: '', city: '', country: '', phone: '', email: '',
  website: '', logo_url: '', registration_no: '', tax_number: '', currency: 'USD',
  timezone: 'Asia/Karachi', opening_time: '08:00', closing_time: '20:00', invoice_footer: '',
};

const BACKUP_GROUPS = [
  { label: 'People & access', tables: ['users', 'role_permissions', 'departments', 'attendance', 'shifts'] },
  { label: 'Patient records', tables: ['patients', 'patient_documents', 'appointments', 'doctor_schedules'] },
  { label: 'Clinical activity', tables: ['opd_visits', 'admissions', 'bed_transfers', 'prescriptions', 'prescription_items'] },
  { label: 'Diagnostics & pharmacy', tables: ['lab_tests', 'lab_requests', 'lab_request_items', 'medicines', 'suppliers', 'purchases'] },
  { label: 'Finance & supply', tables: ['invoices', 'invoice_items', 'payments', 'inventory_vendors', 'inventory_items', 'inventory_transactions'] },
  { label: 'Facility', tables: ['wards', 'rooms', 'beds', 'hospital_settings'] },
];

const ACTION_TONES = {
  login: 'green', create: 'lime', update: 'blue', delete: 'rose', payment: 'green',
  dispense: 'violet', export: 'violet', backup: 'amber', logout: 'slate',
};

function ToggleCell({ checked, onClick, disabled }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={checked}
      className={`mx-auto grid h-7 w-7 place-items-center rounded-lg border transition ${
        checked
          ? 'border-brand-600 bg-brand-600 text-white shadow-sm'
          : 'border-slate-200 bg-white text-transparent hover:border-slate-300'
      } ${disabled ? 'cursor-not-allowed opacity-70' : ''}`}
    >
      <Check className="h-3.5 w-3.5" />
    </button>
  );
}

export default function Settings() {
  const [tab, setTab] = useState('profile');
  const [hospital, setHospital] = useState(emptyHospital);
  const [loadingHospital, setLoadingHospital] = useState(true);
  const [savingHospital, setSavingHospital] = useState(false);
  const [permissions, setPermissions] = useState([]);
  const [roles, setRoles] = useState([]);
  const [permRole, setPermRole] = useState('doctor');
  const [permissionsLoading, setPermissionsLoading] = useState(false);
  const [permissionsDirty, setPermissionsDirty] = useState(false);
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditPagination, setAuditPagination] = useState(null);
  const [auditPage, setAuditPage] = useState(1);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditFilters, setAuditFilters] = useState({ modules: [], actions: [], users: [] });
  const [auditModule, setAuditModule] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditUser, setAuditUser] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditDebounced, setAuditDebounced] = useState('');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');
  const [auditDetail, setAuditDetail] = useState(null);
  const [backupLoading, setBackupLoading] = useState(false);
  const { user, can, refresh } = useAuth();
  const canEdit = can('settings', 'edit');

  useEffect(() => {
    api.get('/settings/hospital')
      .then((response) => setHospital({
        ...emptyHospital,
        ...Object.fromEntries(Object.keys(emptyHospital).map((key) => [key, response.data.data?.[key] ?? emptyHospital[key]])),
        opening_time: response.data.data?.opening_time ? String(response.data.data.opening_time).slice(0, 5) : '',
        closing_time: response.data.data?.closing_time ? String(response.data.data.closing_time).slice(0, 5) : '',
      }))
      .catch((error) => toast.error(apiError(error, 'Unable to load hospital profile')))
      .finally(() => setLoadingHospital(false));
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setAuditDebounced(auditSearch), 300);
    return () => clearTimeout(timer);
  }, [auditSearch]);

  useEffect(() => { setAuditPage(1); }, [auditModule, auditAction, auditUser, auditDebounced, auditFrom, auditTo]);

  function loadPermissions() {
    setPermissionsLoading(true);
    Promise.all([api.get('/settings/permissions'), api.get('/settings/roles')])
      .then(([permissionResponse, roleResponse]) => {
        setPermissions(permissionResponse.data.data);
        setRoles(roleResponse.data.data);
        setPermissionsDirty(false);
      })
      .catch((error) => toast.error(apiError(error, 'Unable to load access control')))
      .finally(() => setPermissionsLoading(false));
  }

  function loadAudit() {
    setAuditLoading(true);
    api.get('/settings/audit-logs', {
      params: {
        page: auditPage, limit: 15, module: auditModule || undefined, action: auditAction || undefined,
        userId: auditUser || undefined, search: auditDebounced || undefined,
        from: auditFrom || undefined, to: auditTo || undefined,
      },
    })
      .then((response) => { setAuditLogs(response.data.data); setAuditPagination(response.data.pagination); })
      .catch((error) => toast.error(apiError(error, 'Unable to load audit trail')))
      .finally(() => setAuditLoading(false));
  }

  function loadAuditFilters() {
    api.get('/settings/audit-logs/filters')
      .then((response) => setAuditFilters(response.data.data))
      .catch(() => {});
  }

  useEffect(() => {
    if (tab === 'access') loadPermissions();
    if (tab === 'audit') loadAuditFilters();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (tab === 'audit') loadAudit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, auditPage, auditModule, auditAction, auditUser, auditDebounced, auditFrom, auditTo]);

  function updateHospital(field, value) {
    setHospital((current) => ({ ...current, [field]: value }));
  }

  async function saveHospital(event) {
    event.preventDefault();
    if (!hospital.name.trim()) { toast.error('Hospital name is required'); return; }
    setSavingHospital(true);
    try {
      const response = await api.put('/settings/hospital', {
        ...hospital,
        legal_name: hospital.legal_name || null,
        address: hospital.address || null,
        city: hospital.city || null,
        country: hospital.country || null,
        phone: hospital.phone || null,
        email: hospital.email || null,
        website: hospital.website || null,
        logo_url: hospital.logo_url || null,
        registration_no: hospital.registration_no || null,
        tax_number: hospital.tax_number || null,
        opening_time: hospital.opening_time || null,
        closing_time: hospital.closing_time || null,
        invoice_footer: hospital.invoice_footer || null,
      });
      setHospital((current) => ({ ...current, ...response.data.data }));
      localStorage.setItem('hms_currency', response.data.data.currency || 'USD');
      toast.success('Hospital profile updated');
      if (user) refresh().catch(() => {});
    } catch (error) {
      toast.error(apiError(error, 'Unable to save hospital profile'));
      const details = error.response?.data?.details;
      if (Array.isArray(details)) toast.error(details.map((item) => item.message).join(', '));
    } finally {
      setSavingHospital(false);
    }
  }

  function permissionFor(role, module) {
    if (role === 'admin') {
      return { role, module, can_view: true, can_create: true, can_edit: true, can_delete: true };
    }
    return permissions.find((entry) => entry.role === role && entry.module === module) || {
      role, module, can_view: false, can_create: false, can_edit: false, can_delete: false,
    };
  }

  function togglePermission(module, action) {
    if (!canEdit || permRole === 'admin') return;
    setPermissions((current) => {
      const existing = current.find((entry) => entry.role === permRole && entry.module === module);
      const base = existing || permissionFor(permRole, module);
      const next = { ...base, [action]: !base[action] };
      if (action !== 'can_view' && next[action]) next.can_view = true;
      if (action === 'can_view' && !next.can_view) {
        next.can_create = false;
        next.can_edit = false;
        next.can_delete = false;
      }
      if (existing) {
        return current.map((entry) => (entry.role === permRole && entry.module === module ? next : entry));
      }
      return [...current, next];
    });
    setPermissionsDirty(true);
  }

  async function savePermissions() {
    setSavingPermissions(true);
    try {
      const payload = [];
      for (const role of ROLES) {
        for (const [module] of MODULES) {
          const entry = permissionFor(role.value, module);
          payload.push({
            role: role.value,
            module,
            can_view: Boolean(entry.can_view),
            can_create: Boolean(entry.can_create),
            can_edit: Boolean(entry.can_edit),
            can_delete: Boolean(entry.can_delete),
          });
        }
      }
      await api.put('/settings/permissions', { permissions: payload });
      toast.success('Permissions updated');
      setPermissionsDirty(false);
      if (user?.role !== 'admin') refresh().catch(() => {});
      loadPermissions();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save permissions'));
    } finally {
      setSavingPermissions(false);
    }
  }

  async function downloadBackup() {
    setBackupLoading(true);
    try {
      const response = await api.get('/settings/backup', { responseType: 'blob' });
      downloadBlob(response, 'smc-backup.json');
      toast.success('Database backup downloaded');
    } catch (error) {
      toast.error(apiError(error, 'Unable to download backup'));
    } finally {
      setBackupLoading(false);
    }
  }

  const roleStats = useMemo(() => Object.fromEntries(roles.map((entry) => [entry.role, entry])), [roles]);

  const viewCounts = useMemo(() => Object.fromEntries(ROLES.map((role) => [
    role.value,
    MODULES.filter(([module]) => permissionFor(role.value, module).can_view).length,
  ])), [permissions]);

  const adminOverview = useMemo(() => ({
    users: roles.reduce((sum, entry) => sum + Number(entry.user_count || 0), 0),
    active: roles.reduce((sum, entry) => sum + Number(entry.active_count || 0), 0),
    modules: MODULES.length,
  }), [roles]);

  const auditDetailsText = auditDetail?.details
    ? JSON.stringify(auditDetail.details, null, 2)
    : 'No structured details were recorded for this event.';

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Administration"
        title="Settings"
        description="Shape the hospital identity, fine-tune role permissions, review every audit event and take a portable backup of the application data."
        actions={(
          <div className="flex flex-wrap gap-2">
            {canEdit ? <Button variant="outline" icon={HardDriveDownload} loading={backupLoading} onClick={downloadBackup}>Backup</Button> : null}
            {tab === 'profile' && canEdit ? <Button variant="dark" icon={Save} loading={savingHospital} onClick={saveHospital}>Save profile</Button> : null}
          </div>
        )}
      />

      <div className="mb-5 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <Tabs
          items={[
            { value: 'profile', label: 'Hospital profile' },
            { value: 'access', label: 'Access control' },
            { value: 'audit', label: 'Audit trail', count: auditPagination?.total },
            { value: 'backup', label: 'Backup' },
          ]}
          value={tab}
          onChange={setTab}
        />
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-400">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-brand-500" /> Signed in as {user?.first_name} {user?.last_name}</span>
          <span className="hidden h-1 w-1 rounded-full bg-slate-300 sm:block" />
          <span>{roleLabel(user?.role)}</span>
        </div>
      </div>

      {tab === 'profile' ? (
        <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
          <form onSubmit={saveHospital} className="panel p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <p className="eyebrow">Facility identity</p>
                <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Hospital profile</h2>
                <p className="mt-1 text-xs text-slate-500">These details appear on invoices, lab reports and the printed letterhead.</p>
              </div>
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><Building2 className="h-5 w-5" /></div>
            </div>

            {loadingHospital ? <p className="py-10 text-center text-sm text-slate-400">Loading hospital profile…</p> : (
              <div className="space-y-6 pt-5">
                <section>
                  <h3 className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Identity</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Hospital name" required className="sm:col-span-2"><Input value={hospital.name} onChange={(event) => updateHospital('name', event.target.value)} disabled={!canEdit} required /></Field>
                    <Field label="Legal entity name"><Input value={hospital.legal_name || ''} onChange={(event) => updateHospital('legal_name', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Registration number"><Input value={hospital.registration_no || ''} onChange={(event) => updateHospital('registration_no', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Tax / VAT number"><Input value={hospital.tax_number || ''} onChange={(event) => updateHospital('tax_number', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Logo URL" hint="Square images work best."><Input value={hospital.logo_url || ''} onChange={(event) => updateHospital('logo_url', event.target.value)} disabled={!canEdit} placeholder="https://…" /></Field>
                  </div>
                </section>

                <section>
                  <h3 className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Contact</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Street address" className="sm:col-span-2"><Textarea rows={2} value={hospital.address || ''} onChange={(event) => updateHospital('address', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="City"><Input value={hospital.city || ''} onChange={(event) => updateHospital('city', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Country"><Input value={hospital.country || ''} onChange={(event) => updateHospital('country', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Phone"><Input value={hospital.phone || ''} onChange={(event) => updateHospital('phone', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Email"><Input type="email" value={hospital.email || ''} onChange={(event) => updateHospital('email', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Website" className="sm:col-span-2"><Input value={hospital.website || ''} onChange={(event) => updateHospital('website', event.target.value)} disabled={!canEdit} placeholder="https://…" /></Field>
                  </div>
                </section>

                <section>
                  <h3 className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">Operations & billing</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Billing currency">
                      <Select value={hospital.currency} onChange={(event) => updateHospital('currency', event.target.value)} disabled={!canEdit}>
                        {CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                      </Select>
                    </Field>
                    <Field label="Timezone">
                      <Select value={TIMEZONES.includes(hospital.timezone) ? hospital.timezone : ''} onChange={(event) => updateHospital('timezone', event.target.value)} disabled={!canEdit}>
                        {!TIMEZONES.includes(hospital.timezone) ? <option value="">{hospital.timezone || 'Custom'}</option> : null}
                        {TIMEZONES.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                      </Select>
                    </Field>
                    <Field label="Opening time"><Input type="time" value={hospital.opening_time || ''} onChange={(event) => updateHospital('opening_time', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Closing time"><Input type="time" value={hospital.closing_time || ''} onChange={(event) => updateHospital('closing_time', event.target.value)} disabled={!canEdit} /></Field>
                    <Field label="Invoice footer" className="sm:col-span-2">
                      <Textarea rows={2} value={hospital.invoice_footer || ''} onChange={(event) => updateHospital('invoice_footer', event.target.value)} disabled={!canEdit} placeholder="Payment terms, thank-you note or bank details…" />
                    </Field>
                  </div>
                </section>

                {canEdit ? <div className="flex items-center justify-between border-t border-slate-100 pt-4"><p className="text-[11px] font-semibold text-slate-400">Changes are recorded in the audit trail.</p><Button type="submit" variant="dark" icon={Save} loading={savingHospital}>Save profile</Button></div> : <p className="rounded-xl bg-slate-50 p-3 text-xs font-semibold text-slate-500">You have read-only access to hospital settings.</p>}
              </div>
            )}
          </form>

          <div className="space-y-5">
            <div className="relative overflow-hidden rounded-[24px] bg-[#0f1a2e] p-6 text-white">
              <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.13]" />
              <div className="pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full bg-blue-500/10 blur-3xl" />
              <div className="relative">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-blue-200/80">Live letterhead</p>
                <div className="mt-4 flex items-center gap-3">
                  <span className="grid h-12 w-12 place-items-center overflow-hidden rounded-2xl bg-white/10 text-blue-100 ring-1 ring-white/15">
                    {hospital.logo_url ? <img src={hospital.logo_url} alt="Hospital logo" className="h-full w-full object-cover" /> : <Building2 className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-extrabold tracking-tight">{hospital.name || 'Hospital name'}</p>
                    <p className="truncate text-[11px] text-white/45">{hospital.legal_name || 'Legal entity name'}</p>
                  </div>
                </div>
                <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-[11px] text-white/55">
                  <p className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 text-blue-200/70" /> {[hospital.address, hospital.city, hospital.country].filter(Boolean).join(', ') || 'Address not set'}</p>
                  <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-blue-200/70" /> {hospital.phone || 'Phone not set'}</p>
                  <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-blue-200/70" /> {hospital.email || 'Email not set'}</p>
                  <p className="flex items-center gap-2"><Clock3 className="h-3.5 w-3.5 text-blue-200/70" /> {hospital.opening_time || ' - '}  -  {hospital.closing_time || ' - '} - {hospital.timezone || 'Timezone not set'}</p>
                </div>
                <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-[10px] font-bold uppercase tracking-wider text-white/35">
                  <span>Reg {hospital.registration_no || ' - '}</span>
                  <span>{hospital.currency || 'USD'} billing</span>
                </div>
              </div>
            </div>

            <div className="panel p-5">
              <p className="eyebrow">Identity checklist</p>
              <div className="mt-3 space-y-2.5">
                {[
                  { label: 'Hospital name', done: Boolean(hospital.name) },
                  { label: 'Contact phone & email', done: Boolean(hospital.phone && hospital.email) },
                  { label: 'Registration number', done: Boolean(hospital.registration_no) },
                  { label: 'Billing currency', done: Boolean(hospital.currency) },
                  { label: 'Invoice footer', done: Boolean(hospital.invoice_footer) },
                ].map((item) => (
                  <div key={item.label} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2.5">
                    <span className="text-xs font-semibold text-slate-600">{item.label}</span>
                    <Badge tone={item.done ? 'green' : 'slate'}>{item.done ? 'Ready' : 'Pending'}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'access' ? (
        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-[24px] bg-[#0f1a2e] p-5 text-white sm:p-6">
            <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.13]" />
            <div className="relative flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-blue-200/80">Role-based access control</p>
                <h2 className="mt-1.5 text-xl font-extrabold tracking-tight">Permissions matrix</h2>
                <p className="mt-1.5 max-w-2xl text-xs leading-5 text-white/50">Choose a role, then grant view, create, edit or delete access per module. Granting any action automatically enables view. Administrators always retain full access.</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" icon={RefreshCw} className="border-white/15 bg-white/[0.06] text-white hover:bg-white/10" onClick={loadPermissions} loading={permissionsLoading}>Reset</Button>
                {canEdit ? <Button variant="accent" icon={Save} loading={savingPermissions} onClick={savePermissions} disabled={!permissionsDirty}>{permissionsDirty ? 'Save permissions' : 'Saved'}</Button> : null}
              </div>
            </div>
            <div className="relative mt-4 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:grid-cols-4">
              {[
                { label: 'Team members', value: adminOverview.users || ' - ' },
                { label: 'Active accounts', value: adminOverview.active || ' - ' },
                { label: 'Modules', value: adminOverview.modules },
                { label: 'Roles', value: ROLES.length },
              ].map((item) => (
                <div key={item.label}>
                  <p className="text-lg font-extrabold leading-none">{item.value}</p>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-white/35">{item.label}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {ROLES.map((role) => {
              const stats = roleStats[role.value];
              return (
                <button
                  key={role.value}
                  type="button"
                  onClick={() => setPermRole(role.value)}
                  className={`panel flex items-center gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-soft ${permRole === role.value ? 'ring-2 ring-brand-500/40' : ''}`}
                >
                  <Avatar name={role.label} size="sm" tone={role.value === 'admin' ? 'rose' : role.value === 'doctor' ? 'sky' : role.value === 'nurse' ? 'lime' : 'brand'} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-extrabold text-slate-800">{role.label}</p>
                    <p className="text-[10px] text-slate-400">{stats?.active_count ?? 0} active - {viewCounts[role.value]}/{MODULES.length} modules</p>
                  </div>
                  {role.value === 'admin' ? <Lock className="h-3.5 w-3.5 text-slate-300" /> : null}
                </button>
              );
            })}
          </div>

          <div className="panel overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div>
                <p className="eyebrow">Editing role</p>
                <h3 className="mt-1 text-base font-extrabold text-slate-900">{roleLabel(permRole)}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {permRole === 'admin' ? <Badge tone="rose"><Lock className="h-3 w-3" /> Full access - locked</Badge> : <Badge tone="slate">{viewCounts[permRole]}/{MODULES.length} modules visible</Badge>}
                {permissionsDirty ? <Badge tone="amber">Unsaved changes</Badge> : <Badge tone="green">All changes saved</Badge>}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px]">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60">
                    <th className="table-head">Module</th>
                    {PERMISSION_ACTIONS.map(([action, label]) => <th key={action} className="table-head text-center">{label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {MODULES.map(([module, label]) => {
                    const entry = permissionFor(permRole, module);
                    return (
                      <tr key={module} className="border-b border-slate-50 last:border-0 hover:bg-slate-50/40">
                        <td className="table-cell">
                          <div className="flex items-center gap-2.5">
                            <span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-50 text-slate-400"><KeyRound className="h-3.5 w-3.5" /></span>
                            <div>
                              <p className="text-sm font-bold text-slate-800">{label}</p>
                              <p className="mono text-[10px] text-slate-400">{module}</p>
                            </div>
                          </div>
                        </td>
                        {PERMISSION_ACTIONS.map(([action]) => (
                          <td key={action} className="table-cell text-center">
                            <ToggleCell
                              checked={Boolean(entry[action])}
                              disabled={!canEdit || permRole === 'admin'}
                              onClick={() => togglePermission(module, action)}
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3.5 text-[11px] font-semibold text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <span className="inline-flex items-center gap-1.5"><ShieldEllipsis className="h-3.5 w-3.5" /> Delete access also controls deactivation actions where supported.</span>
              {canEdit && permissionsDirty ? <button type="button" onClick={savePermissions} className="font-bold text-brand-700 hover:underline">Save {roleLabel(permRole)} changes</button> : null}
            </div>
          </div>
        </div>
      ) : null}

      {tab === 'audit' ? (
        <div className="space-y-4">
          <div className="panel p-4 sm:p-5">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
              <div className="flex flex-1 flex-wrap items-end gap-2">
                <div className="w-full sm:w-64">
                  <p className="label">Search</p>
                  <SearchInput value={auditSearch} onChange={setAuditSearch} placeholder="User, module or action…" className="w-full" />
                </div>
                <label className="block">
                  <span className="label">Module</span>
                  <Select value={auditModule} onChange={(event) => setAuditModule(event.target.value)} className="h-10 w-[155px] text-xs">
                    <option value="">All modules</option>
                    {auditFilters.modules.map((module) => <option key={module} value={module}>{titleCase(module)}</option>)}
                  </Select>
                </label>
                <label className="block">
                  <span className="label">Action</span>
                  <Select value={auditAction} onChange={(event) => setAuditAction(event.target.value)} className="h-10 w-[135px] text-xs">
                    <option value="">All actions</option>
                    {auditFilters.actions.map((action) => <option key={action} value={action}>{titleCase(action)}</option>)}
                  </Select>
                </label>
                <label className="block">
                  <span className="label">User</span>
                  <Select value={auditUser} onChange={(event) => setAuditUser(event.target.value)} className="h-10 w-[170px] text-xs">
                    <option value="">All users</option>
                    {auditFilters.users.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
                  </Select>
                </label>
                <label className="block">
                  <span className="label">From</span>
                  <Input type="date" value={auditFrom} onChange={(event) => setAuditFrom(event.target.value)} className="h-10 w-[145px]" />
                </label>
                <label className="block">
                  <span className="label">To</span>
                  <Input type="date" value={auditTo} onChange={(event) => setAuditTo(event.target.value)} className="h-10 w-[145px]" />
                </label>
              </div>
              <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadAudit} loading={auditLoading}>Refresh</Button>
            </div>
          </div>

          <DataTable
            rows={auditLogs}
            loading={auditLoading}
            footer={<Pagination pagination={auditPagination} page={auditPage} onPage={setAuditPage} />}
            onRowClick={(row) => setAuditDetail(row)}
            columns={[
              { key: 'created_at', label: 'Timestamp', render: (row) => <div><p className="text-xs font-bold text-slate-700">{formatDateTime(row.created_at)}</p><p className="text-[10px] text-slate-400">{row.ip_address || 'IP unavailable'}</p></div> },
              {
                key: 'user_name', label: 'Actor',
                render: (row) => (
                  <div className="flex items-center gap-2.5">
                    <Avatar first={row.user_name?.split(' ')[0]} last={row.user_name?.split(' ')[1]} size="xs" tone={row.role === 'admin' ? 'rose' : 'brand'} />
                    <div>
                      <p className="font-bold text-slate-800">{row.user_name || 'System'}</p>
                      <p className="text-[10px] text-slate-400">{roleLabel(row.role)}</p>
                    </div>
                  </div>
                ),
              },
              { key: 'action', label: 'Action', render: (row) => <Badge tone={ACTION_TONES[row.action] || 'slate'}>{titleCase(row.action)}</Badge> },
              { key: 'module', label: 'Module', render: (row) => <span className="text-xs font-semibold text-slate-600">{titleCase(row.module)}</span> },
              { key: 'entity_id', label: 'Entity', render: (row) => <span className="mono text-[11px] text-slate-400">{row.entity_id ? `#${row.entity_id}` : ' - '}</span> },
              {
                key: 'details', label: 'Details',
                render: (row) => <span className="block max-w-[280px] truncate text-xs text-slate-500">{row.details?.message || (row.details ? JSON.stringify(row.details) : ' - ')}</span>,
              },
              { key: 'open', label: '', align: 'right', render: () => <Eye className="ml-auto h-4 w-4 text-slate-300" /> },
            ]}
            empty={{ title: 'No audit events match', description: 'Adjust the filters or clear the search to review earlier activity.' }}
          />
        </div>
      ) : null}

      {tab === 'backup' ? (
        <div className="grid gap-5 xl:grid-cols-[1.3fr_1fr]">
          <div className="relative overflow-hidden rounded-[24px] bg-[#0f1a2e] p-6 text-white sm:p-7">
            <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.13]" />
            <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />
            <div className="relative">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10 text-blue-100 ring-1 ring-white/15"><DatabaseBackup className="h-5 w-5" /></span>
              <p className="mt-5 text-[10px] font-extrabold uppercase tracking-[0.22em] text-blue-200/80">Portable data export</p>
              <h2 className="mt-1.5 text-2xl font-extrabold tracking-tight">Application backup</h2>
              <p className="mt-2 max-w-lg text-sm leading-6 text-white/50">
                Download every application table as a single JSON file. This backup is independent of the database engine and can be archived, inspected or used to migrate environments.
              </p>
              <div className="mt-6 flex flex-wrap gap-2">
                {canEdit ? <Button variant="accent" icon={Download} loading={backupLoading} onClick={downloadBackup}>Download JSON backup</Button> : null}
                <Button variant="outline" icon={RefreshCw} className="border-white/15 bg-white/[0.06] text-white hover:bg-white/10" onClick={() => setTab('audit')}>View audit trail</Button>
              </div>
              <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-4 sm:grid-cols-4">
                {[
                  { label: 'Table groups', value: BACKUP_GROUPS.length },
                  { label: 'Tables', value: BACKUP_GROUPS.reduce((sum, group) => sum + group.tables.length, 0) },
                  { label: 'Format', value: 'JSON' },
                  { label: 'Scope', value: 'Full' },
                ].map((item) => (
                  <div key={item.label}>
                    <p className="text-base font-extrabold leading-none">{item.value}</p>
                    <p className="mt-1 text-[9px] font-bold uppercase tracking-wider text-white/35">{item.label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="panel p-5 sm:p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="eyebrow">Backup manifest</p>
                <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">What is included</h2>
              </div>
              <FileJson className="h-5 w-5 text-slate-300" />
            </div>
            <div className="mt-4 space-y-2.5">
              {BACKUP_GROUPS.map((group) => (
                <div key={group.label} className="rounded-xl border border-slate-100 px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-slate-700">{group.label}</p>
                    <Badge tone="slate">{group.tables.length}</Badge>
                  </div>
                  <p className="mt-1 text-[10px] leading-4 text-slate-400">{group.tables.join(' - ')}</p>
                </div>
              ))}
            </div>
            <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2.5 text-[11px] font-semibold leading-4 text-amber-700">
              Backups contain account and clinical records. Store the file in an encrypted location and restrict access.
            </p>
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(auditDetail)}
        onClose={() => setAuditDetail(null)}
        title="Audit event"
        description={auditDetail ? `${titleCase(auditDetail.action)} - ${titleCase(auditDetail.module)} - ${formatDateTime(auditDetail.created_at)}` : ''}
        size="lg"
        footer={<Button variant="outline" onClick={() => setAuditDetail(null)}>Close</Button>}
      >
        {auditDetail ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Actor</p>
                <p className="mt-0.5 text-sm font-bold text-slate-800">{auditDetail.user_name || 'System'} - {roleLabel(auditDetail.role)}</p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">Entity</p>
                <p className="mt-0.5 text-sm font-bold text-slate-800">{auditDetail.entity_id ? `#${auditDetail.entity_id}` : 'Not linked'}</p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">IP address</p>
                <p className="mt-0.5 text-sm font-bold text-slate-800">{auditDetail.ip_address || ' - '}</p>
              </div>
              <div className="rounded-xl bg-slate-50 px-3.5 py-3">
                <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">User agent</p>
                <p className="mt-0.5 truncate text-xs font-semibold text-slate-600">{auditDetail.user_agent || ' - '}</p>
              </div>
            </div>
            <div>
              <p className="mb-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Structured payload</p>
              <pre className="max-h-72 overflow-auto rounded-2xl bg-[#0f1a2e] p-4 text-[11px] leading-5 text-lime-100/90">{auditDetailsText}</pre>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
