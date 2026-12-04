import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle, ArrowLeft, CalendarPlus, FileText, FlaskConical, HeartPulse, Mail, MapPin,
  Pencil, Phone, Receipt, Stethoscope, Trash2, Upload, UserRound, BriefcaseMedical, ShieldAlert,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { calcAge, formatCurrency, formatDate, formatDateTime, fullName, titleCase } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Avatar, Badge, Button, ConfirmDialog, EmptyState, Field, InlineStat, Input, Modal,
  PageHeader, PageLoader, Select, Tabs,
} from '../components/ui';
import { DataTable } from '../components/DataTable';
import PatientFormModal from '../components/PatientFormModal';

const tabs = [
  { value: 'overview', label: 'Overview' },
  { value: 'appointments', label: 'Appointments' },
  { value: 'visits', label: 'OPD visits' },
  { value: 'admissions', label: 'Admissions' },
  { value: 'prescriptions', label: 'Prescriptions' },
  { value: 'invoices', label: 'Invoices' },
  { value: 'documents', label: 'Documents' },
];

export default function PatientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const [patient, setPatient] = useState(null);
  const [tab, setTab] = useState('overview');
  const [editOpen, setEditOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [upload, setUpload] = useState({ title: '', document_type: 'other', file: null });
  const [deletingDoc, setDeletingDoc] = useState(null);
  const [deleting, setDeleting] = useState(false);

  function load() {
    api.get(`/patients/${id}`)
      .then((response) => setPatient(response.data.data))
      .catch((error) => {
        toast.error(apiError(error, 'Unable to load patient'));
        navigate('/patients');
      });
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  if (!patient) return <PageLoader />;

  const activeAdmission = patient.admissions?.find((item) => item.status === 'admitted');

  async function uploadDocument(event) {
    event.preventDefault();
    if (!upload.file) { toast.error('Choose a file to upload'); return; }
    setUploading(true);
    const data = new FormData();
    data.append('file', upload.file);
    data.append('title', upload.title || upload.file.name);
    data.append('document_type', upload.document_type);
    try {
      await api.post(`/patients/${id}/documents`, data, { headers: { 'Content-Type': 'multipart/form-data' } });
      toast.success('Document uploaded');
      setUploadOpen(false);
      setUpload({ title: '', document_type: 'other', file: null });
      load();
    } catch (error) {
      toast.error(apiError(error, 'Unable to upload document'));
    } finally {
      setUploading(false);
    }
  }

  async function deleteDocument() {
    if (!deletingDoc) return;
    setDeleting(true);
    try {
      await api.delete(`/patients/documents/${deletingDoc.id}`);
      toast.success('Document removed');
      setDeletingDoc(null);
      load();
    } catch (error) {
      toast.error(apiError(error, 'Unable to remove document'));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <button type="button" onClick={() => navigate('/patients')} className="mb-4 inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 transition hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" /> Patient registry
      </button>

      <div className="panel relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-r from-[#0f1a2e] via-[#1a2f52] to-[#1e3a8a]" />
        <div className="relative px-5 pb-5 pt-14 sm:px-7">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
              <div className="rounded-[22px] bg-white p-1.5 shadow-soft">
                <Avatar first={patient.first_name} last={patient.last_name} size="lg" tone="brand" />
              </div>
              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-slate-900">{fullName(patient)}</h1>
                  <Badge status={patient.is_active ? 'active' : 'inactive'}>{patient.is_active ? 'Active' : 'Inactive'}</Badge>
                  {activeAdmission ? <Badge tone="blue" dot>Currently admitted</Badge> : null}
                </div>
                <p className="mono mt-1 text-[11px] font-semibold tracking-wide text-slate-400">{patient.patient_code}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-500">
                  <span>{calcAge(patient.date_of_birth)}</span>
                  <span className="text-slate-300">-</span>
                  <span>{titleCase(patient.gender) || 'Gender not set'}</span>
                  <span className="text-slate-300">-</span>
                  <span>{patient.blood_group || 'Blood group unknown'}</span>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {can('patients', 'edit') ? <Button variant="outline" icon={Pencil} onClick={() => setEditOpen(true)}>Edit record</Button> : null}
              {can('appointments', 'create') ? <Link to="/appointments"><Button variant="dark" icon={CalendarPlus}>Book appointment</Button></Link> : null}
              {can('opd_ipd', 'create') ? <Link to="/opd"><Button variant="soft" icon={Stethoscope}>New consultation</Button></Link> : null}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            {patient.phone ? <a href={`tel:${patient.phone}`} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600"><Phone className="h-3.5 w-3.5 text-slate-400" /> {patient.phone}</a> : null}
            {patient.email ? <a href={`mailto:${patient.email}`} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600"><Mail className="h-3.5 w-3.5 text-slate-400" /> {patient.email}</a> : null}
            {patient.address || patient.city ? <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600"><MapPin className="h-3.5 w-3.5 text-slate-400" /> {[patient.address, patient.city, patient.state].filter(Boolean).join(', ')}</span> : null}
          </div>
        </div>
      </div>

      {activeAdmission ? (
        <div className="mt-4 flex flex-col gap-2 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800 sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-2 font-semibold">
            <BriefcaseMedical className="h-4 w-4" /> Admitted on {formatDate(activeAdmission.admitted_at)} - {activeAdmission.ward_name || 'Ward'} - Bed {activeAdmission.bed_number || ' - '}
          </span>
          <Link to="/opd" className="text-xs font-extrabold uppercase tracking-wide text-sky-700 hover:underline">Manage admission →</Link>
        </div>
      ) : null}

      <div className="mt-5">
        <Tabs items={tabs.map((item) => ({ ...item, count: item.value === 'appointments' ? patient.appointments.length : item.value === 'visits' ? patient.visits.length : item.value === 'prescriptions' ? patient.prescriptions.length : item.value === 'invoices' ? patient.invoices.length : item.value === 'documents' ? patient.documents.length : undefined }))} value={tab} onChange={setTab} />
      </div>

      <div className="mt-4">
        {tab === 'overview' ? (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="panel p-5 lg:col-span-2">
              <SectionTitle icon={UserRound} title="Patient profile" />
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <InlineStat label="Date of birth" value={formatDate(patient.date_of_birth)} />
                <InlineStat label="Gender" value={titleCase(patient.gender) || ' - '} />
                <InlineStat label="Blood group" value={patient.blood_group || ' - '} />
                <InlineStat label="Marital status" value={titleCase(patient.marital_status) || ' - '} />
                <InlineStat label="Occupation" value={patient.occupation || ' - '} />
                <InlineStat label="National ID" value={patient.national_id || ' - '} />
                <InlineStat label="Registered" value={formatDate(patient.created_at)} />
                <InlineStat label="Last updated" value={formatDate(patient.updated_at)} />
              </div>
              <div className="mt-5">
                <SectionTitle icon={Phone} title="Contact & address" />
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <InlineStat label="Phone" value={patient.phone || ' - '} />
                  <InlineStat label="Email" value={patient.email || ' - '} />
                  <InlineStat label="Address" value={[patient.address, patient.city, patient.state, patient.postal_code].filter(Boolean).join(', ') || ' - '} />
                  <InlineStat label="Emergency contact" value={[patient.emergency_name, patient.emergency_relation, patient.emergency_phone].filter(Boolean).join(' - ') || ' - '} />
                </div>
              </div>
            </div>
            <div className="space-y-4">
              <div className="panel border-rose-100 p-5">
                <SectionTitle icon={ShieldAlert} title="Allergies" tone="rose" />
                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{patient.allergies || 'No known allergies recorded.'}</p>
              </div>
              <div className="panel p-5">
                <SectionTitle icon={HeartPulse} title="Medical history" tone="sky" />
                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{patient.medical_history || 'No medical history recorded.'}</p>
              </div>
              <div className="panel p-5">
                <SectionTitle icon={FileText} title="Internal notes" />
                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{patient.notes || 'No internal notes.'}</p>
              </div>
            </div>
          </div>
        ) : null}

        {tab === 'appointments' ? (
          <DataTable
            rows={patient.appointments}
            columns={[
              { key: 'appointment_no', label: 'Appointment', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.appointment_no}</span> },
              { key: 'date', label: 'Date & time', render: (row) => <div><p className="font-semibold text-slate-700">{formatDate(row.appointment_date)}</p><p className="text-[11px] text-slate-400">{String(row.start_time).slice(0, 5)}</p></div> },
              { key: 'doctor_name', label: 'Doctor', render: (row) => <div><p className="font-semibold text-slate-700">{row.doctor_name}</p><p className="text-[11px] text-slate-400">{row.department_name || 'General'}</p></div> },
              { key: 'type', label: 'Type', render: (row) => <Badge tone="slate">{titleCase(row.type)}</Badge> },
              { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
            ]}
            empty={{ title: 'No appointments yet', description: 'Book an appointment to start the patient journey.' }}
          />
        ) : null}

        {tab === 'visits' ? (
          <DataTable
            rows={patient.visits}
            columns={[
              { key: 'visit_no', label: 'Visit', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.visit_no}</span> },
              { key: 'visit_date', label: 'Date', render: (row) => <span className="font-semibold text-slate-700">{formatDate(row.visit_date)}</span> },
              { key: 'doctor_name', label: 'Doctor' },
              { key: 'diagnosis', label: 'Diagnosis', render: (row) => <span className="block max-w-[280px] truncate">{row.diagnosis || ' - '}</span> },
              { key: 'fee', label: 'Fee', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.fee)}</span> },
              { key: 'status', label: 'Status', render: (row) => <Badge status={row.status === 'completed' ? 'completed' : row.status} /> },
            ]}
            empty={{ title: 'No OPD visits recorded', description: 'Consultations will appear here once completed.' }}
          />
        ) : null}

        {tab === 'admissions' ? (
          <DataTable
            rows={patient.admissions}
            columns={[
              { key: 'admission_no', label: 'Admission', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.admission_no}</span> },
              { key: 'admitted_at', label: 'Admitted', render: (row) => <span className="font-semibold text-slate-700">{formatDate(row.admitted_at)}</span> },
              { key: 'location', label: 'Location', render: (row) => `${row.ward_name || ' - '}${row.room_number ? ` - Room ${row.room_number}` : ''}${row.bed_number ? ` - Bed ${row.bed_number}` : ''}` },
              { key: 'doctor_name', label: 'Doctor' },
              { key: 'diagnosis', label: 'Diagnosis', render: (row) => <span className="block max-w-[240px] truncate">{row.diagnosis || ' - '}</span> },
              { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
            ]}
            empty={{ title: 'No admissions on file', description: 'Inpatient stays will be listed here.' }}
          />
        ) : null}

        {tab === 'prescriptions' ? (
          <DataTable
            rows={patient.prescriptions}
            columns={[
              { key: 'prescription_no', label: 'Prescription', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.prescription_no}</span> },
              { key: 'created_at', label: 'Issued', render: (row) => <span className="font-semibold text-slate-700">{formatDate(row.created_at)}</span> },
              { key: 'doctor_name', label: 'Prescriber' },
              { key: 'item_count', label: 'Medicines', render: (row) => <Badge tone="slate">{row.item_count} item(s)</Badge> },
              { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
            ]}
            empty={{ title: 'No prescriptions issued', description: 'Prescriptions from consultations will appear here.' }}
          />
        ) : null}

        {tab === 'invoices' ? (
          <DataTable
            rows={patient.invoices}
            columns={[
              { key: 'invoice_no', label: 'Invoice', render: (row) => <span className="mono text-[11px] font-semibold text-slate-500">{row.invoice_no}</span> },
              { key: 'invoice_date', label: 'Date', render: (row) => <span className="font-semibold text-slate-700">{formatDate(row.invoice_date)}</span> },
              { key: 'total', label: 'Total', align: 'right', render: (row) => formatCurrency(row.total) },
              { key: 'paid_amount', label: 'Paid', align: 'right', render: (row) => formatCurrency(row.paid_amount) },
              { key: 'balance', label: 'Balance', align: 'right', render: (row) => <span className={Number(row.balance) > 0 ? 'font-bold text-rose-600' : 'font-bold text-emerald-600'}>{formatCurrency(row.balance)}</span> },
              { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} /> },
            ]}
            empty={{ title: 'No invoices yet', description: 'Billing activity will appear here.' }}
          />
        ) : null}

        {tab === 'documents' ? (
          <div>
            <div className="mb-3 flex justify-end">
              {can('patients', 'edit') ? <Button variant="outline" size="sm" icon={Upload} onClick={() => setUploadOpen(true)}>Upload document</Button> : null}
            </div>
            {patient.documents.length === 0 ? (
              <div className="panel"><EmptyState icon={FileText} title="No documents uploaded" description="Store consent forms, referrals, scans and other patient files here." action={can('patients', 'edit') ? <Button size="sm" variant="dark" icon={Upload} onClick={() => setUploadOpen(true)}>Upload document</Button> : null} /></div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {patient.documents.map((document) => (
                  <div key={document.id} className="panel flex items-start gap-3 p-4">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><FileText className="h-5 w-5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-800">{document.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">{titleCase(document.document_type)} - {formatDate(document.created_at)}</p>
                      <div className="mt-2 flex gap-3">
                        <a href={document.file_url} target="_blank" rel="noreferrer" className="link-quiet text-[11px]">Open file</a>
                        {can('patients', 'edit') ? <button type="button" onClick={() => setDeletingDoc(document)} className="text-[11px] font-bold text-rose-500 hover:text-rose-700">Remove</button> : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </div>

      <PatientFormModal open={editOpen} patient={patient} onClose={() => setEditOpen(false)} onSaved={load} />

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload patient document"
        description="Files are stored securely and linked to this patient file only."
        size="sm"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setUploadOpen(false)}>Cancel</Button><Button variant="dark" loading={uploading} onClick={uploadDocument}>Upload</Button></div>}
      >
        <form onSubmit={uploadDocument} className="space-y-4">
          <Field label="Document title">
            <Input value={upload.title} onChange={(event) => setUpload((current) => ({ ...current, title: event.target.value }))} placeholder="e.g. MRI scan report" />
          </Field>
          <Field label="Document type">
            <Select value={upload.document_type} onChange={(event) => setUpload((current) => ({ ...current, document_type: event.target.value }))}>
              {['consent', 'referral', 'scan', 'lab_report', 'insurance', 'other'].map((type) => <option key={type} value={type}>{titleCase(type)}</option>)}
            </Select>
          </Field>
          <Field label="File" hint="PDF, image or document up to 10 MB">
            <input type="file" onChange={(event) => setUpload((current) => ({ ...current, file: event.target.files?.[0] || null }))} className="block w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-6 text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0f1a2e] file:px-3 file:py-2 file:text-xs file:font-bold file:text-white" />
          </Field>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingDoc)}
        onClose={() => setDeletingDoc(null)}
        onConfirm={deleteDocument}
        loading={deleting}
        title="Remove this document?"
        description={deletingDoc?.title}
        confirmLabel="Remove document"
      />
    </div>
  );
}

function SectionTitle({ icon: Icon, title, tone = 'slate' }) {
  const tones = { slate: 'bg-slate-100 text-slate-500', rose: 'bg-rose-50 text-rose-500', sky: 'bg-sky-50 text-sky-600' };
  return (
    <div className="flex items-center gap-2">
      <span className={`grid h-7 w-7 place-items-center rounded-lg ${tones[tone]}`}><Icon className="h-3.5 w-3.5" /></span>
      <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700">{title}</h3>
    </div>
  );
}
