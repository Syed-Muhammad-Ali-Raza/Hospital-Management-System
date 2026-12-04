import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarCheck2, CalendarDays, CalendarPlus, Check, Clock3, RotateCcw, Search, UserRound,
  X, Stethoscope, ChevronRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { APPOINTMENT_TYPES, APPOINTMENT_STATUSES } from '../lib/constants';
import { formatDate, formatTime, fullName, titleCase, todayInput } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Avatar, Badge, Button, Field, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs, Textarea,
} from '../components/ui';
import { DataTable, Pagination } from '../components/DataTable';

const emptyForm = {
  patient_id: '', doctor_id: '', department_id: '', appointment_date: todayInput(), start_time: '',
  end_time: '', type: 'consultation', reason: '', notes: '',
};

export default function Appointments() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('all');
  const [scope, setScope] = useState('upcoming');
  const [doctorId, setDoctorId] = useState('');
  const [loading, setLoading] = useState(true);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => { setPage(1); }, [debounced, status, scope, doctorId]);

  useEffect(() => {
    Promise.all([
      api.get('/patients', { params: { limit: 500, status: 'active' } }),
      api.get('/staff/doctors'),
      api.get('/departments'),
    ]).then(([patientResponse, doctorResponse, departmentResponse]) => {
      setPatients(patientResponse.data.data);
      setDoctors(doctorResponse.data.data);
      setDepartments(departmentResponse.data.data);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const q = searchParams.get('search');
    const shouldNew = searchParams.get('new') === '1';
    if (q) { setSearch(q); setDebounced(q); }
    if (shouldNew) openCreate();
    if (q || shouldNew) {
      const next = new URLSearchParams(searchParams);
      next.delete('new'); next.delete('search');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function load() {
    setLoading(true);
    const params = { page, limit: 12, search: debounced, status, doctorId: doctorId || undefined };
    if (scope === 'today') params.date = todayInput();
    if (scope === 'upcoming') params.from = todayInput();
    api.get('/appointments', { params })
      .then((response) => { setRows(response.data.data); setPagination(response.data.pagination); })
      .catch((error) => toast.error(apiError(error, 'Unable to load appointments')))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [page, debounced, status, scope, doctorId]);

  useEffect(() => {
    if (!modalOpen || !form.doctor_id || !form.appointment_date) { setSlots([]); return; }
    let active = true;
    setSlotsLoading(true);
    api.get('/appointments/slots', { params: { doctorId: form.doctor_id, date: form.appointment_date } })
      .then((response) => { if (active) setSlots(response.data.data.slots || []); })
      .catch(() => { if (active) setSlots([]); })
      .finally(() => { if (active) setSlotsLoading(false); });
    return () => { active = false; };
  }, [modalOpen, form.doctor_id, form.appointment_date]);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, appointment_date: todayInput() });
    setErrors({});
    setModalOpen(true);
  }

  function openEdit(row) {
    setEditing(row);
    setForm({
      patient_id: String(row.patient_id),
      doctor_id: String(row.doctor_id),
      department_id: row.department_id ? String(row.department_id) : '',
      appointment_date: row.appointment_date?.slice(0, 10) || todayInput(),
      start_time: String(row.start_time || '').slice(0, 5),
      end_time: String(row.end_time || '').slice(0, 5),
      type: row.type || 'consultation',
      reason: row.reason || '',
      notes: row.notes || '',
    });
    setErrors({});
    setModalOpen(true);
  }

  function update(field, value) {
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === 'doctor_id') {
        const doctor = doctors.find((item) => String(item.id) === String(value));
        next.department_id = doctor?.department_id ? String(doctor.department_id) : current.department_id;
      }
      if (field === 'start_time') {
        const [hours, minutes] = value.split(':').map(Number);
        next.end_time = `${String((hours + Math.floor((minutes + 30) / 60)) % 24).padStart(2, '0')}:${String((minutes + 30) % 60).padStart(2, '0')}`;
      }
      return next;
    });
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!form.patient_id) nextErrors.patient_id = 'Select a patient';
    if (!form.doctor_id) nextErrors.doctor_id = 'Select a doctor';
    if (!form.appointment_date) nextErrors.appointment_date = 'Choose a date';
    if (!form.start_time) nextErrors.start_time = 'Choose a time slot';
    if (Object.keys(nextErrors).length) { setErrors(nextErrors); return; }
    setSaving(true);
    try {
      const payload = {
        ...form,
        patient_id: Number(form.patient_id),
        doctor_id: Number(form.doctor_id),
        department_id: form.department_id ? Number(form.department_id) : null,
        end_time: form.end_time || null,
        reason: form.reason || null,
        notes: form.notes || null,
      };
      if (editing) await api.put(`/appointments/${editing.id}`, payload);
      else await api.post('/appointments', payload);
      toast.success(editing ? 'Appointment updated' : 'Appointment booked');
      setModalOpen(false);
      load();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save appointment'));
      const details = error.response?.data?.details;
      if (Array.isArray(details)) setErrors(Object.fromEntries(details.map((detail) => [detail.field, detail.message])));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(row, nextStatus) {
    try {
      await api.patch(`/appointments/${row.id}/status`, { status: nextStatus });
      toast.success(`Appointment marked ${nextStatus.replace('_', ' ')}`);
      setRows((current) => current.map((item) => item.id === row.id ? { ...item, status: nextStatus } : item));
    } catch (error) {
      toast.error(apiError(error, 'Unable to update appointment'));
    }
  }

  const stats = useMemo(() => ({
    scheduled: rows.filter((row) => row.status === 'scheduled').length,
    completed: rows.filter((row) => row.status === 'completed').length,
    cancelled: rows.filter((row) => row.status === 'cancelled' || row.status === 'no_show').length,
  }), [rows]);

  const columns = [
    {
      key: 'patient', label: 'Patient',
      render: (row) => (
        <div className="flex items-center gap-3">
          <Avatar first={row.patient_name?.split(' ')[0]} last={row.patient_name?.split(' ')[1]} size="sm" tone="sky" />
          <div>
            <p className="font-bold text-slate-800">{row.patient_name}</p>
            <p className="mono mt-0.5 text-[10px] text-slate-400">{row.patient_code} - {row.patient_phone || 'No phone'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'schedule', label: 'Schedule',
      render: (row) => (
        <div>
          <p className="text-sm font-bold text-slate-700">{formatDate(row.appointment_date)}</p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400"><Clock3 className="h-3 w-3" /> {formatTime(row.start_time)}  -  {formatTime(row.end_time)}</p>
        </div>
      ),
    },
    {
      key: 'doctor', label: 'Doctor',
      render: (row) => (
        <div>
          <p className="text-sm font-semibold text-slate-700">{row.doctor_name}</p>
          <p className="text-[11px] text-slate-400">{row.department_name || 'General medicine'}</p>
        </div>
      ),
    },
    { key: 'type', label: 'Type', render: (row) => <Badge tone={row.type === 'emergency' ? 'rose' : row.type === 'follow_up' ? 'violet' : 'slate'}>{titleCase(row.type)}</Badge> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} dot /> },
    {
      key: 'actions', label: '', align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1">
          {can('appointments', 'edit') && row.status === 'scheduled' ? (
            <>
              <button type="button" title="Mark completed" onClick={() => changeStatus(row, 'completed')} className="rounded-lg p-2 text-slate-400 transition hover:bg-emerald-50 hover:text-emerald-600"><Check className="h-4 w-4" /></button>
              <button type="button" title="Cancel" onClick={() => changeStatus(row, 'cancelled')} className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"><X className="h-4 w-4" /></button>
            </>
          ) : null}
          <button type="button" title="Open appointment" onClick={() => openEdit(row)} className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"><ChevronRight className="h-4 w-4" /></button>
        </div>
      ),
    },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Scheduling"
        title="Appointments"
        description="Coordinate the clinic day with doctor availability, live slot checking and appointment status tracking."
        actions={can('appointments', 'create') ? <Button variant="dark" icon={CalendarPlus} onClick={openCreate}>Book appointment</Button> : null}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="In this view" value={pagination?.total ?? ' - '} icon={CalendarDays} tone="teal" footer={<span className="text-slate-400">{scope === 'today' ? 'scheduled today' : scope === 'upcoming' ? 'from today onward' : 'all appointments'}</span>} />
        <StatCard label="Awaiting care" value={stats.scheduled} icon={Clock3} tone="amber" footer={<span className="text-slate-400">on the current page</span>} />
        <StatCard label="Completed" value={stats.completed} icon={CalendarCheck2} tone="teal" footer={<span className="text-slate-400">on the current page</span>} />
      </div>

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            items={[{ value: 'today', label: 'Today' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'all', label: 'All time' }]}
            value={scope}
            onChange={setScope}
          />
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Search patient, doctor or appointment no…" className="w-full sm:w-72" />
            <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 w-[140px] text-xs">
              <option value="all">All statuses</option>
              {APPOINTMENT_STATUSES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </Select>
            <Select value={doctorId} onChange={(event) => setDoctorId(event.target.value)} className="h-10 w-[170px] text-xs">
              <option value="">All doctors</option>
              {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {fullName(doctor)}</option>)}
            </Select>
          </div>
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        footer={<Pagination pagination={pagination} page={page} onPage={setPage} />}
        empty={{
          title: 'No appointments in this view',
          description: 'Adjust the filters or book a new appointment.',
          action: can('appointments', 'create') ? <Button size="sm" variant="dark" icon={CalendarPlus} onClick={openCreate}>Book appointment</Button> : null,
        }}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Appointment details' : 'Book an appointment'}
        description={editing ? `${editing.appointment_no} - ${editing.patient_name}` : 'Select a patient, doctor, date and an available slot.'}
        size="lg"
        footer={(
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
            <div className="flex gap-2">
              {editing && editing.status === 'scheduled' && can('appointments', 'edit') ? (
                <>
                  <Button variant="outline" size="sm" onClick={() => { changeStatus(editing, 'completed'); setModalOpen(false); }}>Mark completed</Button>
                  <Button variant="ghost" size="sm" onClick={() => { changeStatus(editing, 'cancelled'); setModalOpen(false); }}>Cancel appointment</Button>
                </>
              ) : null}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>Close</Button>
              {!editing || editing.status === 'scheduled' ? (
                <Button variant="dark" loading={saving} onClick={handleSubmit} icon={editing ? Check : CalendarPlus}>{editing ? 'Save changes' : 'Book appointment'}</Button>
              ) : null}
            </div>
          </div>
        )}
      >
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Patient" required error={errors.patient_id} className="sm:col-span-2">
              <Select value={form.patient_id} onChange={(event) => update('patient_id', event.target.value)} error={errors.patient_id}>
                <option value="">Select a patient…</option>
                {patients.map((patient) => <option key={patient.id} value={patient.id}>{fullName(patient)} - {patient.patient_code}{patient.phone ? ` - ${patient.phone}` : ''}</option>)}
              </Select>
            </Field>
            <Field label="Doctor" required error={errors.doctor_id}>
              <Select value={form.doctor_id} onChange={(event) => update('doctor_id', event.target.value)} error={errors.doctor_id}>
                <option value="">Select a doctor…</option>
                {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {fullName(doctor)}{doctor.specialization ? ` - ${doctor.specialization}` : ''}</option>)}
              </Select>
            </Field>
            <Field label="Department">
              <Select value={form.department_id} onChange={(event) => update('department_id', event.target.value)}>
                <option value="">General / unassigned</option>
                {departments.filter((department) => department.is_active !== false).map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </Select>
            </Field>
            <Field label="Appointment date" required error={errors.appointment_date}>
              <Input type="date" value={form.appointment_date} min={todayInput()} onChange={(event) => update('appointment_date', event.target.value)} error={errors.appointment_date} />
            </Field>
            <Field label="Type">
              <Select value={form.type} onChange={(event) => update('type', event.target.value)}>
                {APPOINTMENT_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </Select>
            </Field>
          </div>

          <Field label="Available time slots" required error={errors.start_time}>
            {!form.doctor_id || !form.appointment_date ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-5 text-center text-xs text-slate-400">
                Select a doctor and date to load the schedule.
              </div>
            ) : slotsLoading ? (
              <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-5 text-center text-xs text-slate-400">Loading availability…</div>
            ) : slots.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-xs text-amber-700">
                No published schedule for this doctor on {formatDate(form.appointment_date)}. Enter a time manually below.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {slots.map((slot) => {
                  const selected = form.start_time === slot.startTime;
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => update('start_time', slot.startTime)}
                      className={`rounded-xl border px-2 py-2.5 text-center text-[11px] font-extrabold transition ${
                        selected ? 'border-[#0f1a2e] bg-[#0f1a2e] text-white' : slot.available ? 'border-slate-200 bg-white text-slate-600 hover:border-brand-300 hover:bg-brand-50' : 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 line-through'
                      }`}
                    >
                      {formatTime(slot.startTime)}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Input type="time" value={form.start_time} onChange={(event) => update('start_time', event.target.value)} error={errors.start_time} />
              <Input type="time" value={form.end_time} onChange={(event) => update('end_time', event.target.value)} />
            </div>
          </Field>

          <Field label="Reason for visit">
            <Textarea rows={2} value={form.reason} onChange={(event) => update('reason', event.target.value)} placeholder="Brief reason or presenting complaint…" />
          </Field>
          <Field label="Scheduling notes">
            <Textarea rows={2} value={form.notes} onChange={(event) => update('notes', event.target.value)} placeholder="Any preparation instructions or internal notes…" />
          </Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>
    </div>
  );
}
