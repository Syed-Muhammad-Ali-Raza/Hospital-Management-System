import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Activity, Beaker, Check, ClipboardList, Download, FlaskConical, Pencil, Plus, Search,
  TestTube2, Trash2, TriangleAlert, UserRound,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { LAB_STATUSES } from '../lib/constants';
import { calcAge, downloadBlob, formatCurrency, formatDate, formatDateTime, fullName, titleCase } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Avatar, Badge, Button, ConfirmDialog, Field, InlineStat, Input, Modal, PageHeader,
  SearchInput, Select, StatCard, Tabs, Textarea,
} from '../components/ui';
import { DataTable } from '../components/DataTable';

const emptyTest = {
  code: '', name: '', category: '', sample_type: '', normal_range: '', unit: '',
  price: 0, turnaround_hours: 24, description: '', is_active: true,
};
const emptyRequest = { patient_id: '', doctor_id: '', priority: 'routine', notes: '', test_ids: [] };

export default function Laboratory() {
  const [tab, setTab] = useState('requests');
  const [requests, setRequests] = useState([]);
  const [tests, setTests] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('pending');
  const [priority, setPriority] = useState('all');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [testSearch, setTestSearch] = useState('');
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [results, setResults] = useState({});
  const [savingItem, setSavingItem] = useState(null);
  const [requestModal, setRequestModal] = useState(false);
  const [requestForm, setRequestForm] = useState(emptyRequest);
  const [requestErrors, setRequestErrors] = useState({});
  const [testQuery, setTestQuery] = useState('');
  const [testModal, setTestModal] = useState(null);
  const [testForm, setTestForm] = useState(emptyTest);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const { can } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const q = searchParams.get('search');
    if (q) {
      setSearch(q); setDebounced(q);
      const next = new URLSearchParams(searchParams); next.delete('search'); setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    Promise.all([
      api.get('/patients', { params: { limit: 500, status: 'active' } }),
      api.get('/staff/doctors'),
      api.get('/lab/tests'),
    ]).then(([patientResponse, doctorResponse, testResponse]) => {
      setPatients(patientResponse.data.data);
      setDoctors(doctorResponse.data.data);
      setTests(testResponse.data.data);
    }).catch(() => {});
  }, []);

  function loadRequests() {
    setLoading(true);
    api.get('/lab/requests', { params: { status, priority, search: debounced } })
      .then((response) => setRequests(response.data.data))
      .catch((error) => toast.error(apiError(error, 'Unable to load lab requests')))
      .finally(() => setLoading(false));
  }

  function loadTests() {
    api.get('/lab/tests').then((response) => setTests(response.data.data));
  }

  useEffect(() => { loadRequests(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [status, priority, debounced]);

  async function openDetail(row) {
    setDetail(row);
    setDetailLoading(true);
    try {
      const response = await api.get(`/lab/requests/${row.id}`);
      setDetail(response.data.data);
      setResults(Object.fromEntries((response.data.data.items || []).map((item) => [item.id, {
        result_value: item.result_value || '',
        result_notes: item.result_notes || '',
        result_flag: item.result_flag || '',
      }])));
    } catch (error) {
      toast.error(apiError(error, 'Unable to open lab request'));
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function refreshDetail(id) {
    try {
      const response = await api.get(`/lab/requests/${id}`);
      setDetail(response.data.data);
      setResults(Object.fromEntries((response.data.data.items || []).map((item) => [item.id, {
        result_value: item.result_value || '',
        result_notes: item.result_notes || '',
        result_flag: item.result_flag || '',
      }])));
    } catch {
      // Keep the current view if refresh fails.
    }
  }

  async function changeStatus(value) {
    if (!detail) return;
    try {
      await api.patch(`/lab/requests/${detail.id}/status`, { status: value });
      toast.success(`Request marked ${value}`);
      refreshDetail(detail.id);
      loadRequests();
    } catch (error) {
      toast.error(apiError(error, 'Unable to update request'));
    }
  }

  async function saveResult(item, completeAll) {
    const entry = results[item.id] || {};
    if (!entry.result_value?.trim()) { toast.error('Enter a result value first'); return; }
    setSavingItem(item.id);
    try {
      await api.put(`/lab/requests/${detail.id}/items/${item.id}/result`, {
        result_value: entry.result_value,
        result_notes: entry.result_notes || null,
        result_flag: entry.result_flag || null,
      });
      toast.success(`${item.test_name} result saved`);
      await refreshDetail(detail.id);
      loadRequests();
      if (completeAll) setDetail(null);
    } catch (error) {
      toast.error(apiError(error, 'Unable to save result'));
    } finally {
      setSavingItem(null);
    }
  }

  async function downloadReport(row) {
    try {
      const response = await api.get(`/lab/requests/${row.id}/report`, { responseType: 'blob' });
      downloadBlob(response, `${row.request_no || 'lab-report'}.pdf`);
    } catch (error) {
      toast.error(apiError(error, 'Unable to download report'));
    }
  }

  function openRequest() {
    setRequestForm({ ...emptyRequest });
    setRequestErrors({});
    setTestQuery('');
    setRequestModal(true);
  }

  function toggleTest(id) {
    setRequestForm((current) => ({
      ...current,
      test_ids: current.test_ids.includes(id)
        ? current.test_ids.filter((entry) => entry !== id)
        : [...current.test_ids, id],
    }));
  }

  async function submitRequest(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!requestForm.patient_id) nextErrors.patient_id = 'Select a patient';
    if (!requestForm.doctor_id) nextErrors.doctor_id = 'Select the ordering doctor';
    if (requestForm.test_ids.length === 0) nextErrors.test_ids = 'Select at least one test';
    if (Object.keys(nextErrors).length) { setRequestErrors(nextErrors); return; }
    setSaving(true);
    try {
      await api.post('/lab/requests', {
        patient_id: Number(requestForm.patient_id),
        doctor_id: Number(requestForm.doctor_id),
        priority: requestForm.priority,
        notes: requestForm.notes || null,
        test_ids: requestForm.test_ids,
      });
      toast.success('Lab request created');
      setRequestModal(false);
      setTab('requests');
      setStatus('pending');
      loadRequests();
    } catch (error) {
      toast.error(apiError(error, 'Unable to create lab request'));
      const details = error.response?.data?.details;
      if (Array.isArray(details)) setRequestErrors(Object.fromEntries(details.map((item) => [item.field, item.message])));
    } finally {
      setSaving(false);
    }
  }

  function openTest(test) {
    setTestModal({ mode: test ? 'edit' : 'create', id: test?.id });
    setTestForm(test ? {
      ...emptyTest,
      ...Object.fromEntries(Object.keys(emptyTest).map((key) => [key, test[key] ?? emptyTest[key]])),
    } : emptyTest);
  }

  async function saveTest(event) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...testForm,
        price: Number(testForm.price) || 0,
        turnaround_hours: Number(testForm.turnaround_hours) || 24,
        category: testForm.category || null,
        sample_type: testForm.sample_type || null,
        normal_range: testForm.normal_range || null,
        unit: testForm.unit || null,
        description: testForm.description || null,
      };
      if (testModal.mode === 'edit') await api.put(`/lab/tests/${testModal.id}`, payload);
      else await api.post('/lab/tests', payload);
      toast.success(testModal.mode === 'edit' ? 'Test updated' : 'Test added to catalog');
      setTestModal(null);
      loadTests();
    } catch (error) {
      toast.error(apiError(error, 'Unable to save test'));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api.delete(`/lab/tests/${confirm.id}`);
      toast.success('Test deactivated');
      setConfirm(null);
      loadTests();
    } catch (error) {
      toast.error(apiError(error, 'Unable to deactivate test'));
    } finally {
      setDeleting(false);
    }
  }

  const stats = useMemo(() => ({
    pending: requests.filter((row) => row.status === 'pending').length,
    active: requests.filter((row) => ['collected', 'processing'].includes(row.status)).length,
    completed: requests.filter((row) => row.status === 'completed').length,
  }), [requests]);

  const filteredTests = useMemo(() => tests.filter((test) => {
    if (!testQuery.trim()) return true;
    const needle = testQuery.toLowerCase();
    return [test.name, test.code, test.category].filter(Boolean).some((value) => String(value).toLowerCase().includes(needle));
  }), [tests, testQuery]);

  const catalogTests = useMemo(() => tests.filter((test) => {
    if (!testSearch.trim()) return true;
    const needle = testSearch.toLowerCase();
    return [test.name, test.code, test.category].filter(Boolean).some((value) => String(value).toLowerCase().includes(needle));
  }), [tests, testSearch]);

  const requestColumns = [
    { key: 'request_no', label: 'Request', render: (row) => <div><p className="mono text-[11px] font-bold text-slate-600">{row.request_no}</p><p className="mt-0.5 text-[10px] text-slate-400">{formatDate(row.requested_at)}</p></div> },
    { key: 'patient', label: 'Patient', render: (row) => <div className="flex items-center gap-2.5"><Avatar first={row.patient_name?.split(' ')[0]} last={row.patient_name?.split(' ')[1]} size="xs" tone="sky" /><div><p className="font-bold text-slate-800">{row.patient_name}</p><p className="mono text-[10px] text-slate-400">{row.patient_code}</p></div></div> },
    { key: 'doctor_name', label: 'Ordered by' },
    { key: 'priority', label: 'Priority', render: (row) => <Badge status={row.priority}>{titleCase(row.priority)}</Badge> },
    { key: 'progress', label: 'Tests', render: (row) => <div><p className="text-sm font-bold text-slate-700">{row.completed_count}/{row.test_count}</p><p className="text-[10px] text-slate-400">completed</p></div> },
    { key: 'total_amount', label: 'Value', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.total_amount)}</span> },
    { key: 'status', label: 'Status', render: (row) => <Badge status={row.status} dot /> },
    { key: 'open', label: '', align: 'right', render: (row) => <Button size="xs" variant="ghost" onClick={() => openDetail(row)} icon={Search}>Open</Button> },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Diagnostics"
        title="Laboratory"
        description="Order investigations, track sample collection and enter results with clinical flags  -  all linked to the patient file."
        actions={(
          <div className="flex flex-wrap gap-2">
            {can('laboratory', 'create') ? <Button variant="outline" icon={Plus} onClick={() => openTest(null)}>Add test</Button> : null}
            {can('laboratory', 'create') ? <Button variant="dark" icon={TestTube2} onClick={openRequest}>New lab request</Button> : null}
          </div>
        )}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Awaiting sample" value={stats.pending} icon={ClipboardList} tone="amber" footer={<span className="text-slate-400">requests in the current view</span>} />
        <StatCard label="In process" value={stats.active} icon={Beaker} tone="sky" footer={<span className="text-slate-400">collected or processing</span>} />
        <StatCard label="Completed" value={stats.completed} icon={Check} tone="teal" footer={<span className="text-slate-400">results released</span>} />
        <StatCard label="Test catalog" value={tests.length} icon={FlaskConical} tone="teal" footer={<span className="text-slate-400">available investigations</span>} />
      </div>

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={[{ value: 'requests', label: 'Lab requests', count: requests.length }, { value: 'tests', label: 'Test catalog', count: tests.length }]}
          value={tab}
          onChange={setTab}
        />
        {tab === 'requests' ? (
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={search} onChange={setSearch} placeholder="Search patient, code or request no…" className="w-full sm:w-72" />
            <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 w-[150px] text-xs">
              <option value="all">All statuses</option>
              {LAB_STATUSES.map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
            </Select>
            <Select value={priority} onChange={(event) => setPriority(event.target.value)} className="h-10 w-[130px] text-xs">
              <option value="all">All priorities</option>
              <option value="routine">Routine</option>
              <option value="urgent">Urgent</option>
              <option value="stat">STAT</option>
            </Select>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <SearchInput value={testSearch} onChange={setTestSearch} placeholder="Search test catalog…" className="w-full sm:w-72" />
            {can('laboratory', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openTest(null)}>Add test</Button> : null}
          </div>
        )}
      </div>

      {tab === 'requests' ? (
        <DataTable
          columns={requestColumns}
          rows={requests}
          loading={loading}
          empty={{
            title: 'No lab requests in this view',
            description: 'Create a request or adjust the filters to see other investigations.',
            action: can('laboratory', 'create') ? <Button size="sm" variant="dark" icon={TestTube2} onClick={openRequest}>New lab request</Button> : null,
          }}
        />
      ) : (
        <DataTable
          rows={catalogTests}
          columns={[
            { key: 'name', label: 'Investigation', render: (row) => <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700"><FlaskConical className="h-4 w-4" /></span><div><p className="font-bold text-slate-800">{row.name}</p><p className="mono text-[10px] text-slate-400">{row.code}{row.category ? ` - ${row.category}` : ''}</p></div></div> },
            { key: 'sample_type', label: 'Sample', render: (row) => <span className="text-xs font-semibold text-slate-600">{row.sample_type || ' - '}</span> },
            { key: 'normal_range', label: 'Reference', render: (row) => <span className="text-xs text-slate-500">{row.normal_range || ' - '}{row.unit ? ` ${row.unit}` : ''}</span> },
            { key: 'turnaround_hours', label: 'TAT', render: (row) => <span className="text-xs font-semibold text-slate-600">{row.turnaround_hours}h</span> },
            { key: 'price', label: 'Price', align: 'right', render: (row) => <span className="font-semibold">{formatCurrency(row.price)}</span> },
            { key: 'is_active', label: 'Status', render: (row) => <Badge status={row.is_active ? 'active' : 'inactive'} /> },
            {
              key: 'actions', label: '', align: 'right', render: (row) => can('laboratory', 'edit') ? (
                <div className="flex justify-end gap-1">
                  <button type="button" onClick={() => openTest(row)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="h-4 w-4" /></button>
                  {can('laboratory', 'delete') && row.is_active ? <button type="button" onClick={() => setConfirm(row)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button> : null}
                </div>
              ) : null,
            },
          ]}
          empty={{ title: 'No tests in catalog', description: 'Add an investigation so clinicians can order it.', action: can('laboratory', 'create') ? <Button size="sm" variant="dark" icon={Plus} onClick={() => openTest(null)}>Add test</Button> : null }}
        />
      )}

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Lab request ${detail.request_no}` : 'Lab request'}
        description={detail ? `${detail.patient_name} - ${detail.patient_code} - ordered by ${detail.doctor_name}` : ''}
        size="xl"
        footer={(
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {detail && ['collected', 'processing'].includes(detail.status) && can('laboratory', 'edit') ? (
                <Button variant="outline" size="sm" onClick={() => changeStatus('processing')}>Mark processing</Button>
              ) : null}
              {detail && detail.status === 'pending' && can('laboratory', 'edit') ? (
                <Button variant="outline" size="sm" onClick={() => changeStatus('collected')}>Sample collected</Button>
              ) : null}
              {detail ? <Button variant="ghost" size="sm" icon={Download} onClick={() => downloadReport(detail)}>Report PDF</Button> : null}
            </div>
            <Button variant="outline" onClick={() => setDetail(null)}>Close</Button>
          </div>
        )}
      >
        {detailLoading ? <p className="py-10 text-center text-sm text-slate-400">Loading request…</p> : detail ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <InlineStat label="Status" value={titleCase(detail.status)} />
              <InlineStat label="Priority" value={titleCase(detail.priority)} />
              <InlineStat label="Age / gender" value={`${calcAge(detail.patient_dob)} - ${titleCase(detail.patient_gender)}`} />
              <InlineStat label="Requested" value={formatDateTime(detail.requested_at)} />
            </div>
            {detail.notes ? <p className="rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">{detail.notes}</p> : null}

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700">Results ({detail.items?.filter((item) => item.status === 'completed').length}/{detail.items?.length})</h3>
                {detail.status === 'completed' ? <Badge status="completed">All results released</Badge> : null}
              </div>
              <div className="space-y-3">
                {(detail.items || []).map((item) => {
                  const entry = results[item.id] || {};
                  const editable = !['cancelled', 'completed'].includes(detail.status) && can('laboratory', 'edit');
                  return (
                    <div key={item.id} className={`rounded-2xl border p-3.5 ${item.status === 'completed' ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-slate-50/40'}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-extrabold text-slate-800">{item.test_name}</p>
                          <p className="mono text-[10px] text-slate-400">{item.test_code} - {item.sample_type || 'Sample'} - Ref {item.normal_range || ' - '} {item.unit || ''}</p>
                        </div>
                        <Badge status={item.status} />
                      </div>
                      <div className="mt-3 grid gap-2 sm:grid-cols-12">
                        <Input className="sm:col-span-4" placeholder="Result value" value={entry.result_value || ''} disabled={!editable} onChange={(event) => setResults((current) => ({ ...current, [item.id]: { ...current[item.id], result_value: event.target.value } }))} />
                        <Select className="sm:col-span-3" value={entry.result_flag || ''} disabled={!editable} onChange={(event) => setResults((current) => ({ ...current, [item.id]: { ...current[item.id], result_flag: event.target.value } }))}>
                          <option value="">No flag</option>
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                          <option value="low">Low</option>
                          <option value="abnormal">Abnormal</option>
                        </Select>
                        <Input className="sm:col-span-3" placeholder="Notes (optional)" value={entry.result_notes || ''} disabled={!editable} onChange={(event) => setResults((current) => ({ ...current, [item.id]: { ...current[item.id], result_notes: event.target.value } }))} />
                        {editable ? <Button size="sm" variant="dark" className="sm:col-span-2" loading={savingItem === item.id} onClick={() => saveResult(item)}>Save</Button> : null}
                      </div>
                      {item.result_value ? (
                        <p className="mt-2 text-[11px] font-semibold text-slate-500">
                          Released: <span className="text-slate-800">{item.result_value}</span>
                          {item.result_flag ? <> - <Badge status={item.result_flag === 'low' ? 'low_result' : item.result_flag}>{titleCase(item.result_flag)}</Badge></> : null}
                          {item.completed_at ? <span className="text-slate-400"> - {formatDateTime(item.completed_at)}</span> : null}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
            {detail.status !== 'completed' && detail.status !== 'cancelled' && can('laboratory', 'edit') ? (
              <p className="rounded-xl bg-sky-50 px-3 py-2.5 text-[11px] font-semibold text-sky-700">Saving the final pending result automatically completes the request. The report PDF becomes available once all results are released.</p>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={requestModal}
        onClose={() => setRequestModal(false)}
        title="New laboratory request"
        description="Select the ordering doctor and the investigations to run."
        size="lg"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setRequestModal(false)}>Cancel</Button><Button variant="dark" loading={saving} onClick={submitRequest} icon={TestTube2}>Create request</Button></div>}
      >
        <form onSubmit={submitRequest} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Patient" required error={requestErrors.patient_id} className="sm:col-span-2">
              <Select value={requestForm.patient_id} onChange={(event) => setRequestForm((current) => ({ ...current, patient_id: event.target.value }))}>
                <option value="">Select an active patient…</option>
                {patients.map((patient) => <option key={patient.id} value={patient.id}>{fullName(patient)} - {patient.patient_code}</option>)}
              </Select>
            </Field>
            <Field label="Ordering doctor" required error={requestErrors.doctor_id}>
              <Select value={requestForm.doctor_id} onChange={(event) => setRequestForm((current) => ({ ...current, doctor_id: event.target.value }))}>
                <option value="">Select a doctor…</option>
                {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>Dr. {fullName(doctor)}</option>)}
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={requestForm.priority} onChange={(event) => setRequestForm((current) => ({ ...current, priority: event.target.value }))}>
                <option value="routine">Routine</option>
                <option value="urgent">Urgent</option>
                <option value="stat">STAT</option>
              </Select>
            </Field>
          </div>

          <Field label="Investigations" required error={requestErrors.test_ids} hint="Tap tests to add or remove them from this request.">
            <div className="mb-2 mt-1">
              <SearchInput value={testQuery} onChange={setTestQuery} placeholder="Filter tests…" />
            </div>
            <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-2">
              {filteredTests.length === 0 ? <p className="py-6 text-center text-xs text-slate-400">No tests match your filter.</p> : filteredTests.map((test) => {
                const selected = requestForm.test_ids.includes(test.id);
                return (
                  <button
                    key={test.id}
                    type="button"
                    onClick={() => toggleTest(test.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition ${selected ? 'border-brand-500 bg-brand-50/60' : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50'}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${selected ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white'}`}>{selected ? <Check className="h-3.5 w-3.5" /> : null}</span>
                      <div>
                        <p className="text-xs font-bold text-slate-800">{test.name}</p>
                        <p className="mono text-[10px] text-slate-400">{test.code} - {test.sample_type || 'Sample'} - {test.turnaround_hours}h</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-slate-600">{formatCurrency(test.price)}</span>
                  </button>
                );
              })}
            </div>
          </Field>

          <Field label="Clinical notes">
            <Textarea rows={2} value={requestForm.notes} onChange={(event) => setRequestForm((current) => ({ ...current, notes: event.target.value }))} placeholder="Relevant symptoms, suspected diagnosis or special instructions…" />
          </Field>
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] font-semibold text-slate-500">{requestForm.test_ids.length} test(s) selected{requestForm.test_ids.length ? ` - ${formatCurrency(requestForm.test_ids.reduce((sum, id) => sum + Number(tests.find((test) => test.id === id)?.price || 0), 0))} estimated` : ''}</p>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <Modal
        open={Boolean(testModal)}
        onClose={() => setTestModal(null)}
        title={testModal?.mode === 'edit' ? 'Edit lab test' : 'Add lab test'}
        description="Reference ranges and units appear on the printed report."
        size="lg"
        footer={<div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setTestModal(null)}>Cancel</Button><Button variant="dark" loading={saving} onClick={saveTest}>{testModal?.mode === 'edit' ? 'Save changes' : 'Add test'}</Button></div>}
      >
        <form onSubmit={saveTest} className="grid gap-4 sm:grid-cols-2">
          <Field label="Test code" required><Input value={testForm.code} onChange={(event) => setTestForm((current) => ({ ...current, code: event.target.value }))} placeholder="e.g. CBC" required /></Field>
          <Field label="Test name" required><Input value={testForm.name} onChange={(event) => setTestForm((current) => ({ ...current, name: event.target.value }))} placeholder="e.g. Complete blood count" required /></Field>
          <Field label="Category"><Input value={testForm.category} onChange={(event) => setTestForm((current) => ({ ...current, category: event.target.value }))} placeholder="Haematology, biochemistry…" /></Field>
          <Field label="Sample type"><Input value={testForm.sample_type} onChange={(event) => setTestForm((current) => ({ ...current, sample_type: event.target.value }))} placeholder="Blood, urine, swab…" /></Field>
          <Field label="Normal range"><Input value={testForm.normal_range} onChange={(event) => setTestForm((current) => ({ ...current, normal_range: event.target.value }))} placeholder="e.g. 4.5  -  11.0" /></Field>
          <Field label="Unit"><Input value={testForm.unit} onChange={(event) => setTestForm((current) => ({ ...current, unit: event.target.value }))} placeholder="e.g. x10⁹/L" /></Field>
          <Field label="Price"><Input type="number" min="0" step="0.01" value={testForm.price} onChange={(event) => setTestForm((current) => ({ ...current, price: event.target.value }))} /></Field>
          <Field label="Turnaround (hours)"><Input type="number" min="1" max="720" value={testForm.turnaround_hours} onChange={(event) => setTestForm((current) => ({ ...current, turnaround_hours: event.target.value }))} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea rows={2} value={testForm.description} onChange={(event) => setTestForm((current) => ({ ...current, description: event.target.value }))} /></Field>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-600 sm:col-span-2"><input type="checkbox" checked={testForm.is_active} onChange={(event) => setTestForm((current) => ({ ...current, is_active: event.target.checked }))} className="h-4 w-4 rounded border-slate-300 text-brand-600" /> Active and available for ordering</label>
          <button type="submit" className="hidden" />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        title="Deactivate this test?"
        description={confirm ? `${confirm.name} will no longer be available for new lab requests.` : ''}
        confirmLabel="Deactivate test"
      />
    </div>
  );
}
