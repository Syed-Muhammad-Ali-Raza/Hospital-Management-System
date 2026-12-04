import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown, Eye, Pencil, Plus, UserPlus, UserX, Users, ShieldCheck, Activity,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { calcAge, formatDate, fullName, titleCase } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import { Avatar, Badge, Button, ConfirmDialog, PageHeader, SearchInput, Select, StatCard } from '../components/ui';
import { DataTable, Pagination } from '../components/DataTable';
import PatientFormModal from '../components/PatientFormModal';

export default function Patients() {
  const [rows, setRows] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [status, setStatus] = useState('active');
  const [sortBy, setSortBy] = useState('created_at');
  const [sortDir, setSortDir] = useState('desc');
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deactivating, setDeactivating] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { can } = useAuth();

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const searchQuery = searchParams.get('search');
    const shouldOpenNew = searchParams.get('new') === '1';
    if (searchQuery) {
      setSearch(searchQuery);
      setDebounced(searchQuery);
    }
    if (shouldOpenNew) {
      setEditing(null);
      setFormOpen(true);
    }
    if (searchQuery || shouldOpenNew) {
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      next.delete('search');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => { setPage(1); }, [debounced, status, sortBy, sortDir]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get('/patients', { params: { page, limit: 12, search: debounced, status, sortBy, sortDir } })
      .then((response) => {
        if (!active) return;
        setRows(response.data.data);
        setPagination(response.data.pagination);
      })
      .catch((error) => toast.error(apiError(error, 'Unable to load patients')))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, debounced, status, sortBy, sortDir]);

  function toggleSort(key) {
    if (sortBy === key) setSortDir((direction) => direction === 'asc' ? 'desc' : 'asc');
    else { setSortBy(key); setSortDir('asc'); }
  }

  async function deactivate() {
    if (!deactivating) return;
    setDeleting(true);
    try {
      await api.delete(`/patients/${deactivating.id}`);
      toast.success('Patient record deactivated');
      setDeactivating(null);
      setRows((current) => current.filter((row) => row.id !== deactivating.id));
    } catch (error) {
      toast.error(apiError(error, 'Unable to deactivate patient'));
    } finally {
      setDeleting(false);
    }
  }

  const activeCount = useMemo(() => rows.filter((row) => row.is_active).length, [rows]);

  const columns = [
    {
      key: 'patient',
      label: 'Patient',
      render: (row) => (
        <div className="flex items-center gap-3">
          <Avatar first={row.first_name} last={row.last_name} name={fullName(row)} tone={row.gender === 'female' ? 'rose' : 'brand'} />
          <div>
            <p className="font-bold text-slate-800">{fullName(row)}</p>
            <p className="mono mt-0.5 text-[10px] font-medium text-slate-400">{row.patient_code}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'contact',
      label: 'Contact',
      render: (row) => (
        <div>
          <p className="text-sm font-semibold text-slate-700">{row.phone || ' - '}</p>
          <p className="mt-0.5 max-w-[190px] truncate text-[11px] text-slate-400">{row.email || 'No email on file'}</p>
        </div>
      ),
    },
    {
      key: 'demographics',
      label: 'Demographics',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <Badge tone="slate">{titleCase(row.gender) || 'Unspecified'}</Badge>
          <span className="text-xs font-semibold text-slate-500">{calcAge(row.date_of_birth)}</span>
          {row.blood_group ? <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-extrabold text-rose-600">{row.blood_group}</span> : null}
        </div>
      ),
    },
    {
      key: 'appointment_count',
      label: 'Visits',
      render: (row) => (
        <div>
          <p className="text-sm font-bold text-slate-700">{row.appointment_count}</p>
          <p className="text-[10px] text-slate-400">appointments</p>
        </div>
      ),
    },
    {
      key: 'created_at',
      label: 'Registered',
      render: (row) => <span className="text-xs font-semibold text-slate-500">{formatDate(row.created_at)}</span>,
    },
    {
      key: 'is_active',
      label: 'Status',
      render: (row) => <Badge status={row.is_active ? 'active' : 'inactive'} dot>{row.is_active ? 'Active' : 'Inactive'}</Badge>,
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      render: (row) => (
        <div className="flex items-center justify-end gap-1" onClick={(event) => event.stopPropagation()}>
          <button type="button" title="Open patient file" onClick={() => navigate(`/patients/${row.id}`)} className="rounded-lg p-2 text-slate-400 transition hover:bg-brand-50 hover:text-brand-700">
            <Eye className="h-4 w-4" />
          </button>
          {can('patients', 'edit') ? (
            <button type="button" title="Edit patient" onClick={() => { setEditing(row); setFormOpen(true); }} className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
              <Pencil className="h-4 w-4" />
            </button>
          ) : null}
          {can('patients', 'delete') && row.is_active ? (
            <button type="button" title="Deactivate patient" onClick={() => setDeactivating(row)} className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600">
              <UserX className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Patient registry"
        title="Patients"
        description="A single longitudinal file for every person in your care  -  demographics, encounters, diagnostics and billing."
        actions={can('patients', 'create') ? (
          <Button variant="dark" icon={UserPlus} onClick={() => { setEditing(null); setFormOpen(true); }}>Register patient</Button>
        ) : null}
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard label="Registry size" value={pagination?.total ?? ' - '} icon={Users} tone="teal" footer={<span className="text-slate-400">matching current filters</span>} />
        <StatCard label="Active on this page" value={activeCount} icon={ShieldCheck} tone="teal" footer={<span className="text-slate-400">with full clinical access</span>} />
        <StatCard label="Records loaded" value={rows.length} icon={Activity} tone="sky" footer={<span className="text-slate-400">page {page} of {pagination?.totalPages || 1}</span>} />
      </div>

      <div className="mb-4 flex flex-col gap-3 rounded-[20px] border border-slate-200/80 bg-white p-3 shadow-card sm:flex-row sm:items-center">
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, code, phone or email…" className="flex-1" />
        <div className="flex items-center gap-2">
          <Select value={status} onChange={(event) => setStatus(event.target.value)} className="h-10 w-[145px] py-0 text-xs">
            <option value="active">Active patients</option>
            <option value="inactive">Inactive records</option>
            <option value="all">All patients</option>
          </Select>
          {can('patients', 'create') ? (
            <Button variant="outline" size="sm" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true); }}>New</Button>
          ) : null}
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        onRowClick={(row) => navigate(`/patients/${row.id}`)}
        footer={<Pagination pagination={pagination} page={page} onPage={setPage} />}
        empty={{
          title: debounced ? 'No patients match your search' : 'Your patient registry is empty',
          description: debounced ? 'Try a different name, code or phone number.' : 'Register the first patient to begin building the registry.',
          action: can('patients', 'create') ? <Button size="sm" variant="dark" icon={UserPlus} onClick={() => { setEditing(null); setFormOpen(true); }}>Register patient</Button> : null,
        }}
      />

      <PatientFormModal
        open={formOpen}
        patient={editing}
        onClose={() => { setFormOpen(false); setEditing(null); }}
        onSaved={() => {
          setPage(1);
          api.get('/patients', { params: { page: 1, limit: 12, search: debounced, status, sortBy, sortDir } }).then((response) => {
            setRows(response.data.data);
            setPagination(response.data.pagination);
          });
        }}
      />

      <ConfirmDialog
        open={Boolean(deactivating)}
        onClose={() => setDeactivating(null)}
        onConfirm={deactivate}
        loading={deleting}
        title="Deactivate patient record?"
        description={deactivating ? `${fullName(deactivating)} - ${deactivating.patient_code} will remain in history but leave the active registry.` : ''}
        confirmLabel="Deactivate record"
      />
    </div>
  );
}
