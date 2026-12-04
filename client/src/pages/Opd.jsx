import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity, ArrowRightLeft, BedDouble, ClipboardPlus, DoorOpen, FileText, HeartPulse,
  Pill, Plus, Stethoscope, Thermometer, Trash2, UserRound,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { formatCurrency, formatDate, formatDateTime, fullName, titleCase, todayInput } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Avatar, Badge, Button, Field, InlineStat, Input, Modal, PageHeader, SearchInput,
  Select, StatCard, Tabs, Textarea,
} from '../components/ui';
import { DataTable } from '../components/DataTable';

const emptyVisit = {
  patient_id: '', doctor_id: '', visit_date: todayInput(), chief_complaint: '', diagnosis: '',
  notes: '', fee: '', status: 'completed', systolic: '', diastolic: '', temperature: '', pulse: '', weight: '', spo2: '',
  prescription_notes: '', items: [],
};

const emptyAdmission = {
  patient_id: '', doctor_id: '', bed_id: '', admitted_at: '', reason: '', diagnosis: '', notes: '',
};

export default function Opd() {
  const [tab, setTab] = useState('visits');
  const [visits, setVisits] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [admissionStatus, setAdmissionStatus] = useState('admitted');
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [beds, setBeds] = useState([]);
  const [visitModal, setVisitModal] = useState(false);
  const [visitForm, setVisitForm] = useState(emptyVisit);
  const [visitErrors, setVisitErrors] = useState({});
  const [savingVisit, setSavingVisit] = useState(false);
  const [detail, setDetail] = useState(null);
  const [admissionModal, setAdmissionModal] = useState(false);
  const [admissionForm, setAdmissionForm] = useState(emptyAdmission);
  const [admissionErrors, setAdmissionErrors] = useState({});
  const [savingAdmission, setSavingAdmission] = useState(false);
  const [transfer, setTransfer] = useState(null);
  const [transferForm, setTransferForm] = useState({ bed_id: '', reason: '' });
  const [discharge, setDischarge] = useState(null);
  const [dischargeForm, setDischargeForm] = useState({ discharge_summary: '', diagnosis: '' });
  const [actionSaving, setActionSaving] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    Promise.all([
      api.get('/patients', { params: { limit: 500, status: 'active' } }),
      api.get('/staff/doctors'),
      api.get('/beds'),
    ]).then(([patientResponse, doctorResponse, bedResponse]) => {
      setPatients(patientResponse.data.data);
      setDoctors(doctorResponse.data.data);
      setBeds(bedResponse.data.data);
    }).catch(() => {});
    if (can('pharmacy', 'view')) {
      api.get('/pharmacy/medicines', { params: { limit: 500 } }).then((response) => setMedicines(response.data.data)).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      openVisit();
      searchParams.delete('new');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    setLoading(true);
    const request = tab === 'visits'
      ? api.get('/opd/visits', { params: { search: debounced } })
      : api.get('/admissions', { params: { status: admissionStatus, search: debounced } });
    request.then((response) => {
      if (tab === 'visits') setVisits(response.data.data);
      else setAdmissions(response.data.data);
    }).catch((error) => toast.error(apiError(error, 'Unable to load records')))
      .finally(() => setLoading(false));
  }, [tab, debounced, admissionStatus]);

  function refresh() {
    if (tab === 'visits') {
      api.get('/opd/visits', { params: { search: debounced } }).then((response) => setVisits(response.data.data));
    } else {
      api.get('/admissions', { params: { status: admissionStatus, search: debounced } }).then((response) => setAdmissions(response.data.data));
      api.get('/beds').then((response) => setBeds(response.data.data));
    }
  }

  function openVisit() {
    setVisitForm({ ...emptyVisit, visit_date: todayInput() });
    setVisitErrors({});
    setVisitModal(true);
  }

  function openAdmission() {
    setAdmissionForm(emptyAdmission);
    setAdmissionErrors({});
    setAdmissionModal(true);
  }

  async function submitVisit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!visitForm.patient_id) nextErrors.patient_id = 'Select a patient';
    if (!visitForm.doctor_id) nextErrors.doctor_id = 'Select a doctor';
    if (!visitForm.visit_date) nextErrors.visit_date = 'Choose a date';
    if (Object.keys(nextErrors).length) { setVisitErrors(nextErrors); return; }
    setSavingVisit(true);
    try {
      const vitals = {};
      ['systolic', 'diastolic', 'temperature', 'pulse', 'weight', 'spo2'].forEach((key) => {
        if (visitForm[key] !== '' && visitForm[key] !== null) vitals[key] = visitForm[key];
      });
      const payload = {
        patient_id: Number(visitForm.patient_id),
        doctor_id: Number(visitForm.doctor_id),
        visit_date: visitForm.visit_date,
        chief_complaint: visitForm.chief_complaint || null,
        diagnosis: visitForm.diagnosis || null,
        notes: visitForm.notes || null,
        fee: visitForm.fee === '' ? 0 : Number(visitForm.fee),
        status: visitForm.status,
        vitals,
        prescription_notes: visitForm.prescription_notes || null,
        prescription_items: visitForm.items.filter((item) => item.medicine_id).map((item) => ({
          medicine_id: Number(item.medicine_id),
          dosage: item.dosage || null,
          frequency: item.frequency || null,
          duration_days: Number(item.duration_days) || 1,
          quantity: Number(item.quantity) || 1,
          instructions: item.instructions || null,
        })),
      };
      await api.post('/opd/visits', payload);
      toast.success('Consultation saved');
      setVisitModal(false);
      setTab('visits');
      refresh();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save consultation'));
      const details = error.response?.data?.details;
      if (Array.isArray(details)) setVisitErrors(Object.fromEntries(details.map((item) => [item.field, item.message])));
    } finally {
      setSavingVisit(false);
    }
  }

  async function submitAdmission(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!admissionForm.patient_id) nextErrors.patient_id = 'Select a patient';
    if (!admissionForm.doctor_id) nextErrors.doctor_id = 'Select a doctor';
    if (!admissionForm.bed_id) nextErrors.bed_id = 'Select an available bed';
    if (Object.keys(nextErrors).length) { setAdmissionErrors(nextErrors); return; }
    setSavingAdmission(true);
    try {
      await api.post('/admissions', {
        ...admissionForm,
        patient_id: Number(admissionForm.patient_id),
        doctor_id: Number(admissionForm.doctor_id),
        bed_id: Number(admissionForm.bed_id),
        admitted_at: admissionForm.admitted_at || null,
        reason: admissionForm.reason || null,
        diagnosis: admissionForm.diagnosis || null,
        notes: admissionForm.notes || null,
      });
      toast.success('Patient admitted');
      setAdmissionModal(false);
      setTab('admissions');
      refresh();
    } catch (error) {
      toast.error(apiError(error, 'Unable to admit patient'));
    } finally {
      setSavingAdmission(false);
    }
  }

  async function submitTransfer(event) {
    event.preventDefault();
    if (!transferForm.bed_id) { toast.error('Select a destination bed'); return; }
    setActionSaving(true);
    try {
      await api.post(`/admissions/${transfer.id}/transfer`, { bed_id: Number(transferForm.bed_id), reason: transferForm.reason || null });
      toast.success('Patient transferred');
      setTransfer(null);
      setTransferForm({ bed_id: '', reason: '' });
      refresh();
    } catch (error) {
      toast.error(apiError(error, 'Unable to transfer patient'));
    } finally {
      setActionSaving(false);
    }
  }

  async function submitDischarge(event) {
    event.preventDefault();
    if (!dischargeForm.discharge_summary.trim()) { toast.error('Enter a discharge summary'); return; }
    setActionSaving(true);
    try {
      const response = await api.post(`/admissions/${discharge.id}/discharge`, {
        discharge_summary: dischargeForm.discharge_summary,
        diagnosis: dischargeForm.diagnosis || null,
      });
      toast.success(response.data.message);
      setDischarge(null);
      setDischargeForm({ discharge_summary: '', diagnosis: '' });
      refresh();
    } catch (error) {
      toast.error(apiError(error, 'Unable to discharge patient'));
    } finally {
      setActionSaving(false);
    }
  }

  async function openVisitDetail(row) {
    try {
      const response = await api.get(`/opd/visits/${row.id}`);
      setDetail(response.data.data);
    } catch (error) {
      toast.error(apiError(error, 'Unable to open consultation'));
    }
  }

  const availableBeds = useMemo(() => beds.filter((bed) => bed.status === 'available'), [beds]);
  const activeAdmissions = admissions.filter((row) => row.status === 'admitted').length;

  const visitColumns = [
    { key: 'visit_no', label: 'Visit', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.visit_no}</span> },
    { key: 'patient', label: 'Patient', render: (row) => <div className="flex items-center gap-2.5"><Avatar first={row.patient_name?.split(' ')[0]} last={row.patient_name?.split(' ')[1]} size="xs" tone="sky" /><div><p className="font-bold text-slate-800">{row.patient_name}</p><p className="mono text-[10px] text-slate-400">{row.patient_code}</p></div></div> },
    { key: 'visit_date', label: 'Date', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDate(row.visit_date)}</span> },
    { key: 'doctor_name', label: 'Doctor' },
    { key: 'diagnosis', label: 'Diagnosis', render: (row) => <span className="block max-w-[220px] truncate text-slate-600">{row.diagnosis || 'No diagnosis recorded'}</span> },
    { key: 'prescription_count', label: 'Rx', render: (row) => <Badge tone={row.prescription_count ? 'green' : 'slate'}>{row.prescription_count} Rx</Badge> },
    { key: 'fee', label: 'Fee', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.fee)}</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
    { key: 'open', label: '', align: 'right', render: (row) => <button type="button" onClick={() => openVisitDetail(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Open"><FileText className="h-4 w-4" /></button> },
  ];

  const admissionColumns = [
    { key: 'admission_no', label: 'Admission', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.admission_no}</span> },
    { key: 'patient', label: 'Patient', render: (row) => <div className="flex items-center gap-2.5"><Avatar first={row.patient_name?.split(' ')[0]} last={row.patient_name?.split(' ')[1]} size="xs" tone="rose" /><div><p className="font-bold text-slate-800">{row.patient_name}</p><p className="mono text-[10px] text-slate-400">{row.patient_code}</p></div></div> },
    { key: 'location', label: 'Location', render: (row) => <div><p className="font-semibold text-slate-700">{row.ward_name || ' - '}</p><p className="text-[11px] text-slate-400">Room {row.room_number || ' - '} - Bed {row.bed_number || ' - '}</p></div> },
    { key: 'doctor_name', label: 'Doctor' },
    { key: 'admitted_at', label: 'Admitted', render: (row) => <span className="text-xs font-semibold text-slate-600">{formatDateTime(row.admitted_at)}</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} dot /> },
    {
      key: 'actions', label: '', align: 'right',
      render: (row) => row.status === 'admitted' && can('beds', 'edit') ? (
        <div className="flex items-center justify-end gap-1">
          <button type="button" title="Transfer bed" onClick={() => { setTransfer(row); setTransferForm({ bed_id: '', reason: '' }); }} className="rounded-lg p-2 text-slate-400 hover:bg-sky-50 hover:text-sky-600"><ArrowRightLeft className="h-4 w-4" /></button>
          <button type="button" title="Discharge" onClick={() => { setDischarge(row); setDischargeForm({ discharge_summary: '', diagnosis: row.diagnosis || '' }); }} className="rounded-lg p-2 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600"><DoorOpen className="h-4 w-4" /></button>
        </div>
      ) : <span className="text-[11px] text-slate-400">{row.status === 'discharged' ? formatDate(row.discharged_at) : ' - '}</span>,
    },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Clinical operations"
        title="OPD / IPD"
        description="Run outpatient consultations with e-prescribing, and manage inpatient admissions, bed transfers and discharge."
        actions={(
          <div className="flex flex-wrap gap-2">
            {can('beds', 'create') ? <Button variant="outline" icon={BedDouble} onClick={openAdmission}>Admit patient</Button> : null}
            {can('opd_ipd', 'create') ? <Button variant="dark" icon={ClipboardPlus} onClick={openVisit}>New consultation</Button> : null}
          </div>
        )}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Consultations" value={visits.length} icon={Stethoscope} tone="teal" footer={<span className="text-slate-400">in the loaded visit log</span>} />
        <StatCard label="Inpatients" value={activeAdmissions} icon={BedDouble} tone="sky" footer={<span className="text-slate-400">currently admitted</span>} />
        <StatCard label="Beds ready" value={availableBeds.length} icon={HeartPulse} tone="teal" footer={<span className="text-slate-400">available across wards</span>} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs items={[{ value: 'visits', label: 'Consultations', count: visits.length }, { value: 'admissions', label: 'Inpatient admissions', count: admissions.length }]} value={tab} onChange={setTab} />
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder={tab === 'visits' ? 'Search visits or patients…' : 'Search admissions…'} className="w-full sm:w-72" />
          {tab === 'admissions' ? (
            <Select value={admissionStatus} onChange={(event) => setAdmissionStatus(event.target.value)} className="h-10 w-[150px] text-xs">
              <option value="admitted">Currently admitted</option>
              <option value="discharged">Discharged</option>
              <option value="all">All admissions</option>
            </Select>
          ) : null}
        </div>
      </div>

      <DataTable
        columns={tab === 'visits' ? visitColumns : admissionColumns}
        rows={tab === 'visits' ? visits : admissions}
        loading={loading}
        empty={{
          title: tab === 'visits' ? 'No consultations found' : 'No admissions found',
          description: tab === 'visits' ? 'Start a consultation to document the encounter and prescribe medicines.' : 'Admit a patient to manage their inpatient stay.',
          action: tab === 'visits' && can('opd_ipd', 'create') ? <Button size="sm" variant="dark" icon={ClipboardPlus} onClick={openVisit}>New consultation</Button> : tab === 'admissions' && can('beds', 'create') ? <Button size="sm" variant="dark" icon={BedDouble} onClick={openAdmission}>Admit patient</Button> : null,
        }}
      />

      <Modal
        open={visitModal}
        onClose={() => setVisitModal(false)}
        title="New outpatient consultation"
        description="Document the encounter, capture vitals and issue an electronic prescription."
        size="xl"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setVisitModal(false)}>Cancel</Button><Button variant="dark" loading={savingVisit} onClick={submitVisit}>Save consultation</Button></div>}
      >
        <form onSubmit={submitVisit} className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Patient" required error={visitErrors.patient_id} className="sm:col-span-2">
              <Select value={visitForm.patient_id} onChange={(event) => setVisitForm((current) => ({ ...current, patient_id: event.target.value }))}>
                <option value="">Select an active patient…</option>
                {patients.map((patient) => <option key={patient.id} value={patient.id}>{fullName(patient)} - {patient.patient_code}</option>)}
              </Select>
            </Field>
            <Field label="Visit date" required error={visitErrors.visit_date}>
              <Input type="date" value={visitForm.visit_date} onChange={(event) => setVisitForm((current) => ({ ...current, visit_date: event.target.value }))} />
            </Field>
            <Field label="Attending doctor" required className="sm:col-span-2">
              <Select value={visitForm.doctor_id} onChange={(event) => setVisitForm((current) => ({ ...current, doctor_id: event.target.value }))}>
                <option value="">Select a doctor…</option>
                {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {fullName(doctor)}</option>)}
              </Select>
            </Field>
            <Field label="Consultation fee">
              <Input type="number" min="0" step="0.01" value={visitForm.fee} onChange={(event) => setVisitForm((current) => ({ ...current, fee: event.target.value }))} placeholder="0.00" />
            </Field>
            <Field label="Chief complaint" className="sm:col-span-3">
              <Input value={visitForm.chief_complaint} onChange={(event) => setVisitForm((current) => ({ ...current, chief_complaint: event.target.value }))} placeholder="Presenting complaint in the patient's words…" />
            </Field>
          </div>

          <section>
            <SectionHeading icon={Thermometer} title="Vital signs" description="Optional  -  recorded at triage." />
            <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <Field label="BP systolic"><Input type="number" value={visitForm.systolic} onChange={(event) => setVisitForm((current) => ({ ...current, systolic: event.target.value }))} placeholder="120" /></Field>
              <Field label="BP diastolic"><Input type="number" value={visitForm.diastolic} onChange={(event) => setVisitForm((current) => ({ ...current, diastolic: event.target.value }))} placeholder="80" /></Field>
              <Field label="Temp °C"><Input type="number" step="0.1" value={visitForm.temperature} onChange={(event) => setVisitForm((current) => ({ ...current, temperature: event.target.value }))} placeholder="36.8" /></Field>
              <Field label="Pulse bpm"><Input type="number" value={visitForm.pulse} onChange={(event) => setVisitForm((current) => ({ ...current, pulse: event.target.value }))} placeholder="72" /></Field>
              <Field label="Weight kg"><Input type="number" step="0.1" value={visitForm.weight} onChange={(event) => setVisitForm((current) => ({ ...current, weight: event.target.value }))} placeholder="68" /></Field>
              <Field label="SpO₂ %"><Input type="number" value={visitForm.spo2} onChange={(event) => setVisitForm((current) => ({ ...current, spo2: event.target.value }))} placeholder="98" /></Field>
            </div>
          </section>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Diagnosis">
              <Textarea rows={3} value={visitForm.diagnosis} onChange={(event) => setVisitForm((current) => ({ ...current, diagnosis: event.target.value }))} placeholder="Working or confirmed diagnosis…" />
            </Field>
            <Field label="Clinical notes">
              <Textarea rows={3} value={visitForm.notes} onChange={(event) => setVisitForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Examination findings, plan, follow-up…" />
            </Field>
          </div>

          {can('pharmacy', 'view') ? (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <SectionHeading icon={Pill} title="Prescription" description="Medicines will be sent to the pharmacy queue." />
                <Button size="xs" variant="outline" icon={Plus} onClick={() => setVisitForm((current) => ({ ...current, items: [...current.items, { medicine_id: '', dosage: '', frequency: '', duration_days: 5, quantity: 10, instructions: '' }] }))}>Add medicine</Button>
              </div>
              {visitForm.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-6 text-center text-xs text-slate-400">No medicines added. You can save the consultation without a prescription.</div>
              ) : (
                <div className="space-y-3">
                  {visitForm.items.map((item, index) => (
                    <div key={index} className="rounded-2xl border border-slate-200 bg-slate-50/40 p-3">
                      <div className="grid gap-2 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                          <Select value={item.medicine_id} onChange={(event) => setVisitForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, medicine_id: event.target.value } : entry) }))}>
                            <option value="">Select medicine…</option>
                            {medicines.map((medicine) => <option key={medicine.id} value={medicine.id}>{medicine.name}{medicine.strength ? ` ${medicine.strength}` : ''} - {medicine.stock_quantity} in stock</option>)}
                          </Select>
                        </div>
                        <Input className="sm:col-span-2" placeholder="Dosage" value={item.dosage} onChange={(event) => setVisitForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, dosage: event.target.value } : entry) }))} />
                        <Input className="sm:col-span-2" placeholder="Frequency" value={item.frequency} onChange={(event) => setVisitForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, frequency: event.target.value } : entry) }))} />
                        <Input className="sm:col-span-1" type="number" min="1" placeholder="Days" value={item.duration_days} onChange={(event) => setVisitForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, duration_days: event.target.value } : entry) }))} />
                        <Input className="sm:col-span-1" type="number" min="1" placeholder="Qty" value={item.quantity} onChange={(event) => setVisitForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, quantity: event.target.value } : entry) }))} />
                        <button type="button" onClick={() => setVisitForm((current) => ({ ...current, items: current.items.filter((_, entryIndex) => entryIndex !== index) }))} className="grid h-10 place-items-center rounded-xl text-slate-400 hover:bg-rose-50 hover:text-rose-600 sm:col-span-1"><Trash2 className="h-4 w-4" /></button>
                      </div>
                      <Input className="mt-2" placeholder="Instructions for the patient (optional)" value={item.instructions} onChange={(event) => setVisitForm((current) => ({ ...current, items: current.items.map((entry, entryIndex) => entryIndex === index ? { ...entry, instructions: event.target.value } : entry) }))} />
                    </div>
                  ))}
                </div>
              )}
              <Field label="Prescription notes" className="mt-3">
                <Input value={visitForm.prescription_notes} onChange={(event) => setVisitForm((current) => ({ ...current, prescription_notes: event.target.value }))} placeholder="Advice, follow-up, dispensing notes…" />
              </Field>
            </section>
          ) : null}
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Consultation ${detail.visit_no}` : ''}
        description={detail ? `${detail.patient_name} - ${formatDate(detail.visit_date)} - ${detail.doctor_name}` : ''}
        size="lg"
        footer={<div className="flex justify-end"><Button variant="outline" onClick={() => setDetail(null)}>Close</Button></div>}
      >
        {detail ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <InlineStat label="Chief complaint" value={detail.chief_complaint || ' - '} />
              <InlineStat label="Diagnosis" value={detail.diagnosis || ' - '} />
              <InlineStat label="Fee" value={formatCurrency(detail.fee)} />
              <InlineStat label="Status" value={titleCase(detail.status)} />
            </div>
            {detail.vitals && Object.keys(detail.vitals).length ? (
              <div>
                <SectionHeading icon={Activity} title="Vitals" />
                <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {Object.entries(detail.vitals).map(([key, value]) => (
                    <div key={key} className="rounded-xl border border-slate-100 bg-slate-50 px-2 py-2.5 text-center">
                      <p className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">{key}</p>
                      <p className="mt-0.5 text-sm font-extrabold text-slate-800">{value}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <div>
              <SectionHeading icon={FileText} title="Clinical notes" />
              <p className="mt-2 whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm leading-6 text-slate-600">{detail.notes || 'No clinical notes.'}</p>
            </div>
            <div>
              <SectionHeading icon={Pill} title={`Prescriptions (${detail.prescriptions?.length || 0})`} />
              {detail.prescriptions?.length ? detail.prescriptions.map((prescription) => (
                <div key={prescription.id} className="mt-2 rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <p className="mono text-[11px] font-bold text-slate-500">{prescription.prescription_no}</p>
                    <Badge status={prescription.status} />
                  </div>
                  <div className="mt-2 space-y-1">
                    {(prescription.items || []).map((item) => (
                      <p key={item.id} className="text-xs text-slate-600">
                        <span className="font-bold text-slate-800">{item.medicine_name}</span> - {item.dosage || ' - '} - {item.frequency || ' - '} - {item.duration_days} days - Qty {item.quantity}
                      </p>
                    ))}
                  </div>
                </div>
              )) : <p className="mt-2 text-sm text-slate-400">No prescriptions on this visit.</p>}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={admissionModal}
        onClose={() => setAdmissionModal(false)}
        title="Admit a patient"
        description="Assign an available bed and the responsible doctor."
        size="lg"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setAdmissionModal(false)}>Cancel</Button><Button variant="dark" loading={savingAdmission} onClick={submitAdmission}>Admit patient</Button></div>}
      >
        <form onSubmit={submitAdmission} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Patient" required error={admissionErrors.patient_id} className="sm:col-span-2">
              <Select value={admissionForm.patient_id} onChange={(event) => setAdmissionForm((current) => ({ ...current, patient_id: event.target.value }))}>
                <option value="">Select an active patient…</option>
                {patients.map((patient) => <option key={patient.id} value={patient.id}>{fullName(patient)} - {patient.patient_code}</option>)}
              </Select>
            </Field>
            <Field label="Responsible doctor" required error={admissionErrors.doctor_id}>
              <Select value={admissionForm.doctor_id} onChange={(event) => setAdmissionForm((current) => ({ ...current, doctor_id: event.target.value }))}>
                <option value="">Select a doctor…</option>
                {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {fullName(doctor)}</option>)}
              </Select>
            </Field>
            <Field label="Available bed" required error={admissionErrors.bed_id}>
              <Select value={admissionForm.bed_id} onChange={(event) => setAdmissionForm((current) => ({ ...current, bed_id: event.target.value }))}>
                <option value="">Select a bed…</option>
                {availableBeds.map((bed) => <option key={bed.id} value={bed.id}>{bed.ward_name} - Room {bed.room_number} - Bed {bed.bed_number} ({bed.bed_type})</option>)}
              </Select>
            </Field>
            <Field label="Admission time">
              <Input type="datetime-local" value={admissionForm.admitted_at} onChange={(event) => setAdmissionForm((current) => ({ ...current, admitted_at: event.target.value }))} />
            </Field>
            <Field label="Reason for admission">
              <Input value={admissionForm.reason} onChange={(event) => setAdmissionForm((current) => ({ ...current, reason: event.target.value }))} placeholder="e.g. Observation after surgery" />
            </Field>
            <Field label="Initial diagnosis" className="sm:col-span-2">
              <Textarea rows={2} value={admissionForm.diagnosis} onChange={(event) => setAdmissionForm((current) => ({ ...current, diagnosis: event.target.value }))} />
            </Field>
            <Field label="Notes" className="sm:col-span-2">
              <Textarea rows={2} value={admissionForm.notes} onChange={(event) => setAdmissionForm((current) => ({ ...current, notes: event.target.value }))} />
            </Field>
          </div>
          <p className="rounded-xl bg-sky-50 px-3 py-2.5 text-[11px] font-semibold text-sky-700">{availableBeds.length} beds are currently available. Selecting a bed reserves it immediately.</p>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={Boolean(transfer)}
        onClose={() => setTransfer(null)}
        title="Transfer patient"
        description={transfer ? `${transfer.patient_name} - currently in ${transfer.ward_name} / Bed ${transfer.bed_number}` : ''}
        size="sm"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setTransfer(null)}>Cancel</Button><Button variant="dark" loading={actionSaving} onClick={submitTransfer}>Confirm transfer</Button></div>}
      >
        <form onSubmit={submitTransfer} className="space-y-4">
          <Field label="Destination bed" required>
            <Select value={transferForm.bed_id} onChange={(event) => setTransferForm((current) => ({ ...current, bed_id: event.target.value }))}>
              <option value="">Select an available bed…</option>
              {availableBeds.map((bed) => <option key={bed.id} value={bed.id}>{bed.ward_name} - Room {bed.room_number} - Bed {bed.bed_number}</option>)}
            </Select>
          </Field>
          <Field label="Reason for transfer">
            <Textarea rows={2} value={transferForm.reason} onChange={(event) => setTransferForm((current) => ({ ...current, reason: event.target.value }))} />
          </Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={Boolean(discharge)}
        onClose={() => setDischarge(null)}
        title="Discharge patient"
        description={discharge ? `${discharge.patient_name} - ${discharge.admission_no}` : ''}
        size="md"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setDischarge(null)}>Cancel</Button><Button variant="dark" loading={actionSaving} onClick={submitDischarge} icon={DoorOpen}>Discharge</Button></div>}
      >
        <form onSubmit={submitDischarge} className="space-y-4">
          <Field label="Discharge summary" required>
            <Textarea rows={4} value={dischargeForm.discharge_summary} onChange={(event) => setDischargeForm((current) => ({ ...current, discharge_summary: event.target.value }))} placeholder="Condition on discharge, treatment given, follow-up plan…" />
          </Field>
          <Field label="Final diagnosis">
            <Textarea rows={2} value={dischargeForm.diagnosis} onChange={(event) => setDischargeForm((current) => ({ ...current, diagnosis: event.target.value }))} />
          </Field>
          <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-[11px] font-semibold text-emerald-700">The bed will be released and a room-charge invoice generated automatically.</p>
          <button type="submit" className="hidden" />
        </form>
      </Modal>
    </div>
  );
}

function SectionHeading({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-2">
      <span className="mt-0.5 grid h-6 w-6 place-items-center rounded-md bg-slate-100 text-slate-500"><Icon className="h-3.5 w-3.5" /></span>
      <div>
        <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700">{title}</h3>
        {description ? <p className="text-[10px] text-slate-400">{description}</p> : null}
      </div>
    </div>
  );
}
