import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowUpRight, BarChart3, CalendarRange, CircleDollarSign, Download,
  FileSpreadsheet, FileText, FlaskConical, Pill, Receipt, Sparkles, Stethoscope,
  TrendingUp, UserPlus, Users,
} from 'lucide-react';
import {
  Area, AreaChart, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { downloadBlob, formatCurrency, formatDate, formatDateShort, formatNumber, todayInput } from '../lib/format';
import { useAuth } from '../context/AuthContext';
import {
  Avatar, Badge, Button, Field, Input, Modal, PageHeader, Select, StatCard, Tabs,
} from '../components/ui';
import { DataTable } from '../components/DataTable';

const tooltipStyle = {
  borderRadius: 14,
  border: '1px solid #e2e8f0',
  boxShadow: '0 14px 38px rgba(15,23,42,0.14)',
  fontSize: 12,
  fontWeight: 600,
  padding: '10px 12px',
};

const EXPORT_TYPES = [
  { value: 'patients', label: 'Patient registrations', description: 'New registrations per period', icon: UserPlus },
  { value: 'revenue', label: 'Revenue & billing', description: 'Collections vs. invoiced amounts', icon: CircleDollarSign },
  { value: 'departments', label: 'Department performance', description: 'Volume, completion and revenue', icon: BarChart3 },
  { value: 'doctors', label: 'Doctor performance', description: 'Clinical output per physician', icon: Stethoscope },
];

function monthStart() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

function shiftDays(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function lastMonthRange() {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const end = new Date(now.getFullYear(), now.getMonth(), 0);
  const iso = (value) => {
    const offset = value.getTimezoneOffset();
    return new Date(value.getTime() - offset * 60000).toISOString().slice(0, 10);
  };
  return { from: iso(start), to: iso(end) };
}

export default function Reports() {
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(todayInput);
  const [groupBy, setGroupBy] = useState('day');
  const [summary, setSummary] = useState(null);
  const [patientsTrend, setPatientsTrend] = useState([]);
  const [revenueTrend, setRevenueTrend] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [patientsLoading, setPatientsLoading] = useState(true);
  const [revenueLoading, setRevenueLoading] = useState(true);
  const [departmentLoading, setDepartmentLoading] = useState(true);
  const [doctorLoading, setDoctorLoading] = useState(true);
  const [exportModal, setExportModal] = useState(false);
  const [exportType, setExportType] = useState('revenue');
  const [exportFormat, setExportFormat] = useState('pdf');
  const [exporting, setExporting] = useState(false);
  const { can } = useAuth();

  function loadSummary() {
    setLoading(true);
    api.get('/reports/summary', { params: { from, to } })
      .then((response) => setSummary(response.data.data))
      .catch((error) => toast.error(apiError(error, 'Unable to load report summary')))
      .finally(() => setLoading(false));
  }

  function loadPatients() {
    setPatientsLoading(true);
    api.get('/reports/patients-trend', { params: { from, to, groupBy } })
      .then((response) => setPatientsTrend(response.data.data.rows))
      .catch(() => setPatientsTrend([]))
      .finally(() => setPatientsLoading(false));
  }

  function loadRevenue() {
    setRevenueLoading(true);
    api.get('/reports/revenue-trend', { params: { from, to, groupBy } })
      .then((response) => setRevenueTrend(response.data.data.rows))
      .catch(() => setRevenueTrend([]))
      .finally(() => setRevenueLoading(false));
  }

  function loadDepartments() {
    setDepartmentLoading(true);
    api.get('/reports/departments', { params: { from, to } })
      .then((response) => setDepartments(response.data.data.rows))
      .catch(() => setDepartments([]))
      .finally(() => setDepartmentLoading(false));
  }

  function loadDoctors() {
    setDoctorLoading(true);
    api.get('/reports/doctors', { params: { from, to } })
      .then((response) => setDoctors(response.data.data.rows))
      .catch(() => setDoctors([]))
      .finally(() => setDoctorLoading(false));
  }

  useEffect(() => { loadSummary(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [from, to]);
  useEffect(() => { loadPatients(); loadRevenue(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [from, to, groupBy]);
  useEffect(() => { loadDepartments(); loadDoctors(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [from, to]);

  const revenueChart = useMemo(() => revenueTrend.map((row) => ({
    label: formatDateShort(row.period),
    revenue: Number(row.revenue || 0),
    billed: Number(row.billed || 0),
  })), [revenueTrend]);

  const patientChart = useMemo(() => patientsTrend.map((row) => ({
    label: formatDateShort(row.period),
    patients: Number(row.patients || 0),
  })), [patientsTrend]);

  const maxDepartmentRevenue = useMemo(
    () => Math.max(1, ...departments.map((row) => Number(row.revenue || 0))),
    [departments],
  );

  const completionRate = summary?.appointments
    ? Math.round((Number(summary.completed_appointments) / Number(summary.appointments)) * 100)
    : 0;

  const rangePresets = [
    { label: 'Today', apply: () => { setFrom(todayInput()); setTo(todayInput()); } },
    { label: 'Last 7 days', apply: () => { setFrom(shiftDays(-6)); setTo(todayInput()); } },
    { label: 'This month', apply: () => { setFrom(monthStart()); setTo(todayInput()); } },
    { label: 'Last month', apply: () => { const range = lastMonthRange(); setFrom(range.from); setTo(range.to); } },
    { label: 'This year', apply: () => { setFrom(`${new Date().getFullYear()}-01-01`); setTo(todayInput()); } },
  ];

  async function runExport() {
    setExporting(true);
    try {
      const response = await api.get('/reports/export', {
        params: { type: exportType, format: exportFormat, from, to, groupBy },
        responseType: 'blob',
      });
      downloadBlob(response, `${exportType}-report-${from}-${to}.${exportFormat === 'excel' ? 'xlsx' : 'pdf'}`);
      toast.success(`${exportFormat === 'excel' ? 'Excel' : 'PDF'} report downloaded`);
      setExportModal(false);
    } catch (error) {
      toast.error(apiError(error, 'Unable to export report'));
    } finally {
      setExporting(false);
    }
  }

  const secondary = [
    { label: 'Appointments', value: summary?.appointments, icon: CalendarRange },
    { label: 'Completed', value: summary?.completed_appointments, icon: Activity, hint: `${completionRate}% completion` },
    { label: 'Admissions', value: summary?.admissions, icon: Users },
    { label: 'Lab requests', value: summary?.lab_requests, icon: FlaskConical },
    { label: 'Prescriptions', value: summary?.prescriptions, icon: Pill },
    { label: 'Low stock', value: summary?.low_stock, icon: TrendingUp, alert: Number(summary?.low_stock || 0) > 0 },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Insights & analytics"
        title="Reports"
        description="A board-ready view of registrations, clinical throughput and revenue  -  with exportable PDF and Excel packs for any period."
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={FileSpreadsheet} onClick={() => { setExportType('revenue'); setExportFormat('excel'); setExportModal(true); }}>Excel pack</Button>
            <Button variant="dark" icon={Download} onClick={() => { setExportType('revenue'); setExportFormat('pdf'); setExportModal(true); }}>Export report</Button>
          </div>
        )}
      />

      <section className="relative mb-5 overflow-hidden rounded-[24px] bg-[#0f1a2e] p-5 text-white sm:p-6">
        <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.13]" />
        <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-teal-400/15 blur-3xl" />
        <div className="relative flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-blue-200/80">Reporting period</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {rangePresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={preset.apply}
                  className={`rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                    preset.label === 'Today' && from === to && from === todayInput()
                      ? 'border-blue-400/40 bg-blue-500/15 text-blue-100'
                      : 'border-white/10 bg-white/[0.04] text-white/60 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-wider text-white/40">From</span>
              <input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="h-10 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-bold text-white outline-none [color-scheme:dark] focus:border-blue-400/50" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-wider text-white/40">To</span>
              <input type="date" value={to} min={from} max={todayInput()} onChange={(event) => setTo(event.target.value)} className="h-10 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-bold text-white outline-none [color-scheme:dark] focus:border-blue-400/50" />
            </label>
            <label className="block">
              <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-wider text-white/40">Group by</span>
              <select value={groupBy} onChange={(event) => setGroupBy(event.target.value)} className="h-10 rounded-xl border border-white/15 bg-white/[0.06] px-3 text-xs font-bold text-white outline-none focus:border-blue-400/50">
                <option value="day" className="text-slate-900">Daily</option>
                <option value="month" className="text-slate-900">Monthly</option>
                <option value="year" className="text-slate-900">Yearly</option>
              </select>
            </label>
          </div>
        </div>
        <div className="relative mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 pt-3 text-[11px] font-semibold text-white/40">
          <span>Showing {formatDate(from)}  -  {formatDate(to)}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> Live data warehouse</span>
          <span className="inline-flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" /> Figures refresh on every filter change</span>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Revenue collected"
          value={loading ? ' - ' : formatCurrency(summary?.revenue)}
          icon={CircleDollarSign}
          tone="teal"
          footer={<><span className="inline-flex items-center gap-1 font-bold text-emerald-600"><ArrowUpRight className="h-3.5 w-3.5" /> Payments</span><span className="text-slate-400">received in period</span></>}
        />
        <StatCard
          label="Total billed"
          value={loading ? ' - ' : formatCurrency(summary?.billed)}
          icon={Receipt}
          tone="teal"
          footer={<span className="text-slate-400">active invoices in period</span>}
        />
        <StatCard
          label="Outstanding"
          value={loading ? ' - ' : formatCurrency(summary?.outstanding)}
          icon={TrendingUp}
          tone="rose"
          footer={<span className="text-slate-400">unpaid + partial balances</span>}
        />
        <StatCard
          label="New patients"
          value={loading ? ' - ' : formatNumber(summary?.new_patients)}
          icon={UserPlus}
          tone="sky"
          footer={<><span className="font-bold text-slate-700">{formatNumber(summary?.total_patients)} total</span><span className="text-slate-400">active registry</span></>}
        />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {secondary.map((item) => (
          <div key={item.label} className="panel flex items-center gap-3 px-4 py-3.5">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${item.alert ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-500'}`}>
              <item.icon className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-extrabold leading-none tracking-tight text-slate-900">{loading ? ' - ' : formatNumber(item.value)}</p>
              <p className="mt-1 truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">{item.label}</p>
              {item.hint ? <p className="text-[10px] text-slate-400">{item.hint}</p> : null}
            </div>
          </div>
        ))}
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="panel p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="eyebrow">Financial pulse</p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Revenue against billing</h2>
              <p className="mt-1 text-xs text-slate-500">Payments collected compared with invoiced value for each period.</p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-brand-600" /> Revenue</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-lime-400" /> Billed</span>
            </div>
          </div>
          <div className="mt-5 h-[280px] w-full">
            {revenueLoading ? (
              <div className="grid h-full place-items-center text-sm text-slate-400">Loading revenue trend…</div>
            ) : revenueChart.length === 0 ? (
              <div className="grid h-full place-items-center text-sm text-slate-400">No payments recorded in this period.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={revenueChart} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="reportRevenueGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#047764" stopOpacity={0.26} />
                      <stop offset="100%" stopColor="#047764" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 6" stroke="#eef2ee" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }} interval="preserveStartEnd" />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(value) => (value >= 1000 ? `${Math.round(value / 100) / 10}k` : value)} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value, name) => [formatCurrency(value), name === 'revenue' ? 'Revenue' : 'Billed']} />
                  <Bar dataKey="billed" fill="#d9f99d" radius={[5, 5, 0, 0]} maxBarSize={26} />
                  <Line type="monotone" dataKey="revenue" stroke="#047764" strokeWidth={2.6} dot={false} activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff' }} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="panel p-5 sm:p-6">
          <div>
            <p className="eyebrow">Registry growth</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">New patient registrations</h2>
            <p className="mt-1 text-xs text-slate-500">Patients added to the registry each period.</p>
          </div>
          <div className="mt-5 h-[190px] w-full">
            {patientsLoading ? (
              <div className="grid h-full place-items-center text-sm text-slate-400">Loading registrations…</div>
            ) : patientChart.length === 0 ? (
              <div className="grid h-full place-items-center text-sm text-slate-400">No registrations in this period.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={patientChart} margin={{ top: 8, right: 8, left: -26, bottom: 0 }}>
                  <defs>
                    <linearGradient id="patientGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 6" stroke="#eef2ee" vertical={false} />
                  <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }} interval="preserveStartEnd" />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} allowDecimals={false} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value) => [value, 'New patients']} />
                  <Area type="monotone" dataKey="patients" stroke="#0ea5e9" strokeWidth={2.4} fill="url(#patientGradient)" activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff' }} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-3 rounded-2xl bg-slate-50 px-3.5 py-3">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Net registry change</p>
            <p className="mt-0.5 text-sm font-extrabold text-slate-800">
              {formatNumber(summary?.new_patients)} new {summary?.new_patients === 1 ? 'patient' : 'patients'} in {formatDate(from)}  -  {formatDate(to)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-5">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Department economics</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Department performance</h2>
          </div>
          <Badge tone="slate">{departments.length} departments</Badge>
        </div>
        <DataTable
          rows={departments}
          loading={departmentLoading}
          columns={[
            {
              key: 'department', label: 'Department',
              render: (row) => (
                <div className="flex items-center gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><Stethoscope className="h-4 w-4" /></span>
                  <div>
                    <p className="font-bold text-slate-800">{row.department}</p>
                    <p className="text-[10px] text-slate-400">{row.patients} unique patients</p>
                  </div>
                </div>
              ),
            },
            { key: 'appointments', label: 'Appointments', align: 'right', render: (row) => <span className="font-extrabold text-slate-700">{formatNumber(row.appointments)}</span> },
            { key: 'completed', label: 'Completed', align: 'right', render: (row) => <span className="font-semibold text-slate-600">{formatNumber(row.completed)}</span> },
            {
              key: 'rate', label: 'Completion', render: (row) => {
                const rate = Number(row.appointments) ? Math.round((Number(row.completed) / Number(row.appointments)) * 100) : 0;
                return (
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, rate)}%` }} />
                    </div>
                    <span className="text-[11px] font-bold text-slate-500">{rate}%</span>
                  </div>
                );
              },
            },
            {
              key: 'revenue', label: 'Revenue', align: 'right', render: (row) => (
                <div className="flex items-center justify-end gap-2.5">
                  <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-slate-100 sm:block">
                    <div className="h-full rounded-full bg-lime-400" style={{ width: `${Math.round((Number(row.revenue) / maxDepartmentRevenue) * 100)}%` }} />
                  </div>
                  <span className="font-extrabold text-slate-800">{formatCurrency(row.revenue)}</span>
                </div>
              ),
            },
          ]}
          empty={{ title: 'No department activity', description: 'Departments will appear once appointments are booked in this period.' }}
        />
      </div>

      <div className="mt-5">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Clinician league</p>
            <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Doctor performance</h2>
          </div>
          <Badge tone="slate">{doctors.length} active doctors</Badge>
        </div>
        <DataTable
          rows={doctors}
          loading={doctorLoading}
          columns={[
            {
              key: 'doctor', label: 'Doctor',
              render: (row) => (
                <div className="flex items-center gap-2.5">
                  <Avatar first={row.doctor?.split(' ')[0]} last={row.doctor?.split(' ')[1]} size="sm" tone="sky" />
                  <div>
                    <p className="font-bold text-slate-800">Dr. {row.doctor}</p>
                    <p className="text-[10px] text-slate-400">{row.department || 'General'}{row.specialization ? ` - ${row.specialization}` : ''}</p>
                  </div>
                </div>
              ),
            },
            { key: 'appointments', label: 'Appointments', align: 'right', render: (row) => <span className="font-extrabold text-slate-700">{formatNumber(row.appointments)}</span> },
            { key: 'completed', label: 'Completed', align: 'right', render: (row) => <span className="font-semibold text-slate-600">{formatNumber(row.completed)}</span> },
            { key: 'visits', label: 'OPD visits', align: 'right', render: (row) => <span className="font-semibold text-slate-600">{formatNumber(row.visits)}</span> },
            { key: 'prescriptions', label: 'Rx issued', align: 'right', render: (row) => <span className="font-semibold text-slate-600">{formatNumber(row.prescriptions)}</span> },
            { key: 'revenue', label: 'Revenue', align: 'right', render: (row) => <span className="font-extrabold text-emerald-700">{formatCurrency(row.revenue)}</span> },
          ]}
          empty={{ title: 'No doctor activity', description: 'Consultations and revenue will appear here once recorded.' }}
        />
      </div>

      <Modal
        open={exportModal}
        onClose={() => setExportModal(false)}
        title="Export report pack"
        description={`Reporting period ${formatDate(from)}  -  ${formatDate(to)}`}
        size="lg"
        footer={(
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] font-semibold text-slate-400">Exports are recorded in the audit trail.</p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setExportModal(false)}>Cancel</Button>
              <Button variant="dark" loading={exporting} icon={Download} onClick={runExport}>Download {exportFormat === 'excel' ? 'Excel' : 'PDF'}</Button>
            </div>
          </div>
        )}
      >
        <div className="space-y-5">
          <div className="grid gap-2 sm:grid-cols-2">
            {EXPORT_TYPES.map((item) => {
              const active = exportType === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setExportType(item.value)}
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${active ? 'border-brand-500 bg-brand-50/50' : 'border-slate-200 bg-white hover:border-slate-300'}`}
                >
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
                    <item.icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-800">{item.label}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{item.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
          <div>
            <p className="label">Format</p>
            <Tabs
              items={[
                { value: 'pdf', label: 'PDF document' },
                { value: 'excel', label: 'Excel workbook' },
              ]}
              value={exportFormat}
              onChange={setExportFormat}
            />
          </div>
          <div className="rounded-2xl bg-slate-50 p-4 text-[11px] leading-5 text-slate-500">
            {exportType === 'revenue'
              ? 'Includes a period-by-period breakdown of payments collected and invoice value raised.'
              : exportType === 'patients'
                ? 'Includes new patient registrations grouped by day, month or year.'
                : exportType === 'departments'
                  ? 'Includes appointments, completions, unique patients and attributed revenue per department.'
                  : 'Includes appointment, visit, prescription and revenue totals for every active doctor.'}
          </div>
        </div>
      </Modal>
    </div>
  );
}
