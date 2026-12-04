import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity, ArrowRight, ArrowUpRight, BedDouble, CalendarCheck2, CircleDollarSign,
  Clock3, FlaskConical, Pill, Plus, Receipt, Stethoscope, Users, Wallet, AlertTriangle,
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { formatCurrency, formatDate, formatNumber, formatTime, fullName, todayInput } from '../lib/format';
import { Badge, Button, PageLoader, StatCard } from '../components/ui';

const tooltipStyle = {
  borderRadius: 14,
  border: '1px solid #e2e8f0',
  boxShadow: '0 10px 30px rgba(15,23,42,0.10)',
  fontSize: 12,
  fontWeight: 600,
  padding: '10px 12px',
};

const pieColors = ['#047764', '#84cc16', '#0ea5e9', '#f59e0b'];

export default function Dashboard() {
  const { user, can } = useAuth();
  const [stats, setStats] = useState(null);
  const [charts, setCharts] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [alerts, setAlerts] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const [statsResponse, chartsResponse, appointmentsResponse, alertsResponse] = await Promise.all([
        api.get('/dashboard/stats'),
        api.get('/dashboard/charts'),
        api.get('/dashboard/today-appointments'),
        api.get('/dashboard/alerts'),
      ]);
      if (!active) return;
      setStats(statsResponse.data.data);
      setCharts(chartsResponse.data.data);
      setAppointments(appointmentsResponse.data.data);
      setAlerts(alertsResponse.data.data);
    }
    load().catch(() => {});
    return () => { active = false; };
  }, []);

  if (!stats) return <PageLoader />;

  const chartData = (charts?.labels || []).map((label, index) => ({
    label,
    patients: Number(charts.patients[index] || 0),
    revenue: Number(charts.revenue[index] || 0),
    appointments: Number(charts.appointments[index] || 0),
  }));

  const occupancy = stats.total_beds ? Math.round(((Number(stats.total_beds) - Number(stats.available_beds)) / Number(stats.total_beds)) * 100) : 0;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const alertItems = [
    ...(alerts?.lowStock || []).slice(0, 2).map((item) => ({ key: `s${item.id}`, icon: Pill, title: `${item.name} low on stock`, meta: `${item.stock_quantity} left · reorder at ${item.reorder_level}`, tone: 'amber', to: '/pharmacy' })),
    ...(alerts?.pendingLabs || []).slice(0, 2).map((item) => ({ key: `l${item.id}`, icon: FlaskConical, title: `${item.request_no} awaiting result`, meta: `${item.patient_name} · ${item.priority} priority`, tone: 'sky', to: '/laboratory' })),
    ...(alerts?.unpaidInvoices || []).slice(0, 2).map((item) => ({ key: `i${item.id}`, icon: Receipt, title: `${item.invoice_no} outstanding`, meta: `${item.patient_name} · ${formatCurrency(item.balance)}`, tone: 'rose', to: '/billing' })),
  ];

  return (
    <div className="animate-fade-up">
      <div className="relative mb-6 overflow-hidden rounded-[26px] bg-[#0f1a2e] px-6 py-7 text-white sm:px-8">
        <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.12]" />
        <div className="pointer-events-none absolute -right-20 -top-28 h-72 w-72 rounded-full bg-teal-400/15 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-24 h-40 w-40 rounded-full bg-blue-500/10 blur-2xl" />
        <div className="relative flex flex-col gap-6 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-blue-200/80">
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </p>
            <h1 className="mt-2 text-[28px] font-extrabold leading-tight tracking-[-0.035em] sm:text-[34px]">
              {greeting}, {user?.first_name}.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-white/55">
              Here is the pulse of Syed Medical Core today  -  {formatNumber(stats.today_appointments)} appointments, {formatNumber(stats.active_admissions)} inpatients and {formatNumber(stats.pending_lab_reports)} diagnostics in progress.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {can('patients', 'create') ? (
              <Link to="/patients?new=1"><Button variant="accent" icon={Plus}>New patient</Button></Link>
            ) : null}
            {can('appointments', 'create') ? (
              <Link to="/appointments?new=1"><Button variant="outline" icon={CalendarCheck2} className="border-white/15 bg-white/[0.06] text-white hover:bg-white/10">Book appointment</Button></Link>
            ) : null}
            {can('opd_ipd', 'create') ? (
              <Link to="/opd?new=1"><Button variant="outline" icon={Stethoscope} className="border-white/15 bg-white/[0.06] text-white hover:bg-white/10">Start consult</Button></Link>
            ) : null}
          </div>
        </div>
        <div className="relative mt-6 flex flex-wrap items-center gap-x-7 gap-y-2 border-t border-white/10 pt-4 text-[11px] font-semibold text-white/45">
          <span className="inline-flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-blue-500" /> All clinical services operational</span>
          <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" /> Last sync {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="inline-flex items-center gap-1.5"><BedDouble className="h-3.5 w-3.5" /> Bed occupancy {occupancy}%</span>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active patients" value={formatNumber(stats.total_patients)} icon={Users} tone="teal" footer={<><span className="inline-flex items-center gap-1 font-bold text-emerald-600"><ArrowUpRight className="h-3.5 w-3.5" /> Live registry</span><span className="text-slate-400">across all departments</span></>} />
        <StatCard label="Today’s appointments" value={formatNumber(stats.today_appointments)} icon={CalendarCheck2} tone="sky" footer={<><span className="font-bold text-slate-700">{appointments.filter((item) => item.status === 'completed').length} completed</span><span className="text-slate-400">of today’s schedule</span></>} />
        <StatCard label="Revenue today" value={formatCurrency(stats.revenue_today)} icon={Wallet} tone="teal" footer={<><span className="font-bold text-slate-700">{formatNumber(stats.outstanding_invoices)} open invoices</span><span className="text-slate-400">· {formatCurrency(stats.outstanding_amount)} due</span></>} />
        <StatCard label="Beds available" value={`${stats.available_beds}/${stats.total_beds}`} icon={BedDouble} tone="amber" footer={<><span className="font-bold text-slate-700">{stats.active_admissions} admitted</span><span className="text-slate-400">· {occupancy}% occupancy</span></>} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="panel p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="eyebrow">Revenue pulse</p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Collections over six months</h2>
              <p className="mt-1 text-xs text-slate-500">Payments received against invoices, month by month.</p>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-[11px] font-bold text-slate-500">
              <span className="h-2 w-2 rounded-full bg-brand-600" /> Revenue
            </div>
          </div>
          <div className="mt-5 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#047764" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="#047764" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 6" stroke="#eef2ee" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#94a3b8', fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(value) => `${value >= 1000 ? `${Math.round(value / 100) / 10}k` : value}`} />
                <Tooltip contentStyle={tooltipStyle} formatter={(value) => [formatCurrency(value), 'Revenue']} />
                <Area type="monotone" dataKey="revenue" stroke="#047764" strokeWidth={2.5} fill="url(#revenueGradient)" activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="panel p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Care volume</p>
              <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Appointments vs. new patients</h2>
            </div>
          </div>
          <div className="mt-5 h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 0, left: -28, bottom: 0 }} barGap={3}>
                <CartesianGrid strokeDasharray="3 6" stroke="#eef2ee" vertical={false} />
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#94a3b8' }} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="appointments" fill="#0ea5e9" radius={[4, 4, 0, 0]} maxBarSize={14} />
                <Bar dataKey="patients" fill="#84cc16" radius={[4, 4, 0, 0]} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex items-center gap-4 text-[11px] font-semibold text-slate-500">
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sky-500" /> Appointments</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-teal-400" /> New patients</span>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <div className="panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <p className="eyebrow">Today’s clinic</p>
              <h2 className="mt-1 text-base font-extrabold text-slate-900">Appointment queue</h2>
            </div>
            <Link to="/appointments" className="link-quiet inline-flex items-center gap-1">View all <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          <div className="divide-y divide-slate-50">
            {appointments.length === 0 ? (
              <p className="px-6 py-10 text-center text-sm text-slate-400">No appointments scheduled for today.</p>
            ) : appointments.slice(0, 6).map((item) => (
              <div key={item.id} className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-slate-50/50 sm:px-6">
                <div className="w-[54px] shrink-0 rounded-xl bg-slate-50 px-2 py-1.5 text-center">
                  <p className="text-[11px] font-extrabold text-slate-700">{formatTime(item.start_time)}</p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-slate-800">{item.patient_name}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">{item.doctor_name} · {item.department_name || 'General'}</p>
                </div>
                <Badge status={item.status} />
              </div>
            ))}
          </div>
        </div>

        <div className="panel p-5 sm:p-6">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Needs attention</p>
              <h2 className="mt-1 text-base font-extrabold text-slate-900">Operational alerts</h2>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-extrabold text-amber-700">
              <AlertTriangle className="h-3 w-3" /> {alertItems.length} open
            </span>
          </div>
          <div className="mt-3 space-y-1">
            {alertItems.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">No alerts. Everything is in order.</p> : alertItems.map((item) => (
              <Link key={item.key} to={item.to} className="group flex items-start gap-3 rounded-xl px-2 py-2.5 transition hover:bg-slate-50">
                <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${item.tone === 'amber' ? 'bg-amber-50 text-amber-600' : item.tone === 'sky' ? 'bg-sky-50 text-sky-600' : 'bg-rose-50 text-rose-600'}`}>
                  <item.icon className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-bold text-slate-800">{item.title}</p>
                  <p className="mt-0.5 truncate text-[11px] text-slate-500">{item.meta}</p>
                </div>
                <ArrowUpRight className="mt-1 h-3.5 w-3.5 text-slate-300 transition group-hover:text-slate-500" />
              </Link>
            ))}
          </div>
          <Link to="/reports" className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-200 py-2.5 text-[11px] font-bold text-slate-500 transition hover:border-brand-300 hover:text-brand-700">
            Open analytics workspace <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <QuickCard icon={Users} label="Patient registry" value={`${formatNumber(stats.total_patients)} active`} to="/patients" module="patients" can={can} />
        <QuickCard icon={Stethoscope} label="Clinical staff" value={`${formatNumber(stats.doctors)} doctors on duty`} to="/staff" module="staff" can={can} />
        <QuickCard icon={CircleDollarSign} label="Outstanding" value={`${formatCurrency(stats.outstanding_amount)} due`} to="/billing" module="billing" can={can} />
      </div>
    </div>
  );
}

function QuickCard({ icon: Icon, label, value, to, module, can }) {
  if (!can(module, 'view')) return null;
  return (
    <Link to={to} className="panel group flex items-center gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-soft">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#0f1a2e] text-blue-300">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-400">{label}</p>
        <p className="mt-1 truncate text-sm font-extrabold text-slate-800">{value}</p>
      </div>
      <ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
    </Link>
  );
}
