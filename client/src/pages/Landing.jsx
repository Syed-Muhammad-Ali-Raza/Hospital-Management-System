import { Link } from 'react-router-dom';
import {
  Activity, ArrowRight, BadgeCheck, BedDouble, CalendarDays, CheckCircle2,
  FlaskConical, HeartPulse, Lock, Menu, Receipt, ShieldCheck,
  Stethoscope, Users, X,
} from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

const modules = [
  { icon: Users, title: 'Patient registry', text: 'Complete patient records, documents, history, and one longitudinal file for every person in care.', color: 'bg-blue-50 text-blue-600' },
  { icon: CalendarDays, title: 'Appointments', text: 'Doctor schedules, slot availability, booking flow, and clear status tracking.', color: 'bg-indigo-50 text-indigo-600' },
  { icon: Stethoscope, title: 'OPD / IPD care', text: 'Consultations, vitals, admissions, transfers, and discharge summaries in one flow.', color: 'bg-cyan-50 text-cyan-700' },
  { icon: FlaskConical, title: 'Laboratory', text: 'Test catalogue, sample workflow, results, and printable lab reports.', color: 'bg-sky-50 text-sky-700' },
  { icon: BedDouble, title: 'Pharmacy and beds', text: 'Stock, dispensing, wards, bed occupancy, and admissions in one view.', color: 'bg-teal-50 text-teal-700' },
  { icon: Receipt, title: 'Billing and reports', text: 'Invoices, payments, exports, analytics, and operational visibility.', color: 'bg-violet-50 text-violet-700' },
];

const roles = ['Administrator', 'Doctor', 'Nurse', 'Receptionist', 'Pharmacist', 'Lab Technician', 'Accountant'];

const stats = [
  { value: '12', label: 'Integrated modules' },
  { value: '7', label: 'Role-based workspaces' },
  { value: '1', label: 'Unified patient record' },
  { value: '24/7', label: 'Operational visibility' },
];

export default function Landing() {
  const { token } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-slate-900">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-[#0b1220]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-blue-500 text-white shadow-glow">
              <HeartPulse className="h-5 w-5" strokeWidth={2.4} />
            </span>
            <div>
              <p className="text-[15px] font-extrabold tracking-[-0.02em] text-white">Syed Medical Core</p>
              <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-blue-200/60">Hospital Management</p>
            </div>
          </Link>
          <nav className="hidden items-center gap-7 md:flex">
            <a href="#features" className="text-sm font-semibold text-white/65 transition hover:text-white">Features</a>
            <a href="#workflow" className="text-sm font-semibold text-white/65 transition hover:text-white">Workflow</a>
            <a href="#security" className="text-sm font-semibold text-white/65 transition hover:text-white">Security</a>
          </nav>
          <div className="hidden items-center gap-3 md:flex">
            <Link to="/login" className="rounded-xl px-4 py-2.5 text-sm font-bold text-white/80 transition hover:bg-white/5 hover:text-white">Sign in</Link>
            <Link to={token ? '/app' : '/login'} className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-bold text-white shadow-glow transition hover:bg-blue-400">
              {token ? 'Open workspace' : 'Get started'} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <button type="button" onClick={() => setMobileOpen((v) => !v)} className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 text-white md:hidden">
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {mobileOpen ? (
          <div className="border-t border-white/10 px-5 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              <a href="#features" onClick={() => setMobileOpen(false)} className="text-sm font-semibold text-white/75">Features</a>
              <a href="#workflow" onClick={() => setMobileOpen(false)} className="text-sm font-semibold text-white/75">Workflow</a>
              <a href="#security" onClick={() => setMobileOpen(false)} className="text-sm font-semibold text-white/75">Security</a>
              <Link to={token ? '/app' : '/login'} className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-500 px-4 py-3 text-sm font-bold text-white">
                {token ? 'Open workspace' : 'Sign in'} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        ) : null}
      </header>

      <section className="hero-mesh relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 grid-paper opacity-70" />
        <div className="pointer-events-none absolute left-[10%] top-[18%] h-64 w-64 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="pointer-events-none absolute right-[8%] top-[30%] h-72 w-72 rounded-full bg-teal-400/10 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-5 pb-16 pt-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:pb-24 lg:pt-20">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-blue-200">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-300" />
              Modern hospital operations, simplified
            </div>
            <h1 className="mt-6 max-w-2xl text-[40px] font-extrabold leading-[1.05] tracking-[-0.04em] text-white sm:text-[54px] xl:text-[62px]">
              The calm control center for
              <span className="bg-gradient-to-r from-blue-300 via-cyan-200 to-teal-300 bg-clip-text text-transparent"> better care.</span>
            </h1>
            <p className="mt-6 max-w-xl text-[16px] leading-8 text-slate-300/85">
              Syed Medical Core brings patients, appointments, clinical workflows, diagnostics, pharmacy, billing, and reporting into one secure workspace your whole team can trust.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={token ? '/app' : '/login'} className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-6 py-3.5 text-sm font-bold text-white shadow-glow transition hover:-translate-y-0.5 hover:bg-blue-400">
                {token ? 'Open dashboard' : 'Sign in to workspace'} <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#features" className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/[0.08]">Explore features</a>
            </div>
            <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-slate-300/75">
              <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-300" /> Role-based access</span>
              <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-300" /> Clinical to billing flow</span>
              <span className="inline-flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-teal-300" /> Audit-ready</span>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-4 rounded-[32px] bg-gradient-to-tr from-blue-500/20 via-transparent to-teal-400/20 blur-2xl" />
            <div className="relative overflow-hidden rounded-[28px] border border-white/10 bg-white/[0.07] p-3 shadow-2xl backdrop-blur-sm">
              <div className="overflow-hidden rounded-[20px] border border-white/10 bg-[#f6f8fc]">
                <div className="flex items-center justify-between border-b border-slate-200/80 bg-white px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-300" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-300" />
                    <span className="ml-3 text-[11px] font-bold text-slate-400">Syed Medical Core - Dashboard</span>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">Live</span>
                </div>
                <div className="grid gap-3 p-4 sm:p-5">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: 'Patients', value: '1,284', icon: Users, c: 'text-blue-600 bg-blue-50' },
                      { label: 'Appointments', value: '32', icon: CalendarDays, c: 'text-indigo-600 bg-indigo-50' },
                      { label: 'Revenue', value: '$8.4k', icon: Activity, c: 'text-teal-700 bg-teal-50' },
                      { label: 'Beds free', value: '18/42', icon: BedDouble, c: 'text-cyan-700 bg-cyan-50' },
                    ].map((card) => (
                      <div key={card.label} className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card">
                        <div className={`mb-3 grid h-8 w-8 place-items-center rounded-xl ${card.c}`}><card.icon className="h-4 w-4" /></div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{card.label}</p>
                        <p className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">{card.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1.2fr_0.8fr]">
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-600">Care flow</p>
                          <p className="mt-1 text-sm font-bold text-slate-800">Today's appointments</p>
                        </div>
                        <span className="text-[10px] font-semibold text-slate-400">6 scheduled</span>
                      </div>
                      <div className="mt-4 space-y-2.5">
                        {[
                          { name: 'Emma Wilson', time: '09:00', status: 'Completed', s: 'bg-emerald-50 text-emerald-700' },
                          { name: 'James Carter', time: '10:30', status: 'In queue', s: 'bg-blue-50 text-blue-700' },
                          { name: 'Sophia Khan', time: '11:15', status: 'Scheduled', s: 'bg-slate-100 text-slate-600' },
                        ].map((row) => (
                          <div key={row.name} className="flex items-center gap-3 rounded-xl bg-slate-50/80 px-3 py-2.5">
                            <span className="w-10 text-[11px] font-bold text-slate-500">{row.time}</span>
                            <span className="flex-1 text-xs font-semibold text-slate-700">{row.name}</span>
                            <span className={`rounded-full px-2 py-1 text-[9px] font-extrabold ${row.s}`}>{row.status}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-card">
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-blue-600">Operations</p>
                      <p className="mt-1 text-sm font-bold text-slate-800">Needs attention</p>
                      <div className="mt-4 space-y-3">
                        {[
                          { t: 'Low stock', d: 'Amoxicillin below reorder', c: 'bg-amber-400' },
                          { t: 'Lab pending', d: '3 results awaiting review', c: 'bg-blue-400' },
                          { t: 'Invoice due', d: '$1,240 outstanding', c: 'bg-rose-400' },
                        ].map((a) => (
                          <div key={a.t} className="flex items-start gap-3">
                            <span className={`mt-1.5 h-2 w-2 rounded-full ${a.c}`} />
                            <div>
                              <p className="text-xs font-bold text-slate-700">{a.t}</p>
                              <p className="text-[11px] text-slate-400">{a.d}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200/80 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-5 py-8 sm:px-8 lg:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label} className="text-center lg:text-left">
              <p className="text-3xl font-extrabold tracking-tight text-slate-900">{s.value}</p>
              <p className="mt-1 text-sm font-semibold text-slate-500">{s.label}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="features" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-blue-700">Everything in one place</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">Built for the real flow of a hospital.</h2>
          <p className="mt-4 text-base leading-7 text-slate-500">From the front desk to the lab and billing counter, every module works together so teams spend less time switching tools and more time caring for patients.</p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {modules.map((m) => (
            <div key={m.title} className="group rounded-[24px] border border-slate-200/80 bg-white p-6 shadow-card transition duration-200 hover:-translate-y-1 hover:shadow-soft">
              <div className={`grid h-12 w-12 place-items-center rounded-2xl ${m.color}`}><m.icon className="h-5 w-5" /></div>
              <h3 className="mt-5 text-lg font-extrabold tracking-tight text-slate-900">{m.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{m.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="workflow" className="border-y border-slate-200/70 bg-white">
        <div className="mx-auto grid max-w-7xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-blue-700">Designed for clarity</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">A workflow that feels calm, not cluttered.</h2>
            <p className="mt-4 text-base leading-7 text-slate-500">Syed Medical Core keeps critical actions close: register a patient, book a visit, admit, dispense, collect payment, and review reports without losing context.</p>
            <div className="mt-8 space-y-4">
              {[
                { title: 'One patient, one story', text: 'Demographics, visits, prescriptions, labs, invoices, and documents in one place.' },
                { title: 'Operational awareness', text: 'Live alerts for low stock, pending labs, unpaid invoices, and bed occupancy.' },
                { title: 'Fast daily actions', text: 'Search, quick actions, and role-aware navigation for every team member.' },
              ].map((item) => (
                <div key={item.title} className="flex gap-4">
                  <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600"><BadgeCheck className="h-5 w-5" /></span>
                  <div>
                    <p className="text-sm font-extrabold text-slate-900">{item.title}</p>
                    <p className="mt-1 text-sm leading-6 text-slate-500">{item.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-[28px] border border-slate-200/80 bg-[#f6f8fc] p-5 shadow-soft">
            <div className="rounded-[22px] border border-slate-200/80 bg-white p-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-sm font-extrabold text-slate-900">Patient journey</p>
                  <p className="text-xs text-slate-400">Connected across modules</p>
                </div>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-extrabold text-blue-700">End-to-end</span>
              </div>
              <div className="mt-5 space-y-4">
                {[
                  { icon: Users, label: 'Register patient', meta: 'Front desk creates profile', done: true },
                  { icon: CalendarDays, label: 'Book appointment', meta: 'Doctor slot confirmed', done: true },
                  { icon: Stethoscope, label: 'Consultation and prescription', meta: 'Vitals, diagnosis, meds', done: true },
                  { icon: FlaskConical, label: 'Lab request', meta: 'Sample collected, results posted', done: false },
                  { icon: Receipt, label: 'Invoice and payment', meta: 'Clear billing handoff', done: false },
                ].map((step, i) => (
                  <div key={step.label} className="flex items-center gap-4">
                    <div className="relative flex flex-col items-center">
                      <span className={`grid h-10 w-10 place-items-center rounded-xl ${step.done ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}><step.icon className="h-4 w-4" /></span>
                      {i < 4 ? <span className="mt-2 h-4 w-px bg-slate-200" /> : null}
                    </div>
                    <div className="flex-1 pb-2">
                      <p className="text-sm font-bold text-slate-800">{step.label}</p>
                      <p className="text-xs text-slate-400">{step.meta}</p>
                    </div>
                    {step.done ? <CheckCircle2 className="h-4 w-4 text-emerald-500" /> : <span className="h-4 w-4 rounded-full border-2 border-slate-200" />}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="security" className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
        <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-end">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-blue-700">Secure by design</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-slate-900 sm:text-4xl">The right access for every role.</h2>
            <p className="mt-4 max-w-xl text-base leading-7 text-slate-500">Permissions are enforced in the interface and on the API. Administrators control module access, while staff see the tools they actually need.</p>
          </div>
          <div className="flex flex-wrap gap-2 lg:justify-end">
            {roles.map((role) => (
              <span key={role} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-card">{role}</span>
            ))}
          </div>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            { icon: Lock, title: 'JWT authentication', text: 'Secure sign-in with token-based sessions and protected routes.' },
            { icon: ShieldCheck, title: 'Permission checks', text: 'Every protected API action checks role permissions server-side.' },
            { icon: Activity, title: 'Audit visibility', text: 'Important actions are logged for traceability and accountability.' },
          ].map((item) => (
            <div key={item.title} className="rounded-[24px] border border-slate-200/80 bg-white p-6 shadow-card">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-slate-900 text-blue-200"><item.icon className="h-5 w-5" /></div>
              <h3 className="mt-5 text-base font-extrabold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="px-5 pb-20 sm:px-8">
        <div className="hero-mesh relative mx-auto max-w-7xl overflow-hidden rounded-[32px] px-6 py-12 sm:px-10 sm:py-14">
          <div className="pointer-events-none absolute inset-0 grid-paper opacity-60" />
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-blue-400/20 blur-3xl" />
          <div className="relative flex flex-col items-start justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-blue-200">Ready to explore</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-[-0.03em] text-white sm:text-4xl">A cleaner system for everyday hospital work.</h2>
              <p className="mt-4 text-base leading-7 text-slate-300/80">Sign in to the demo workspace and see how Syed Medical Core handles care, operations, and reporting in one place.</p>
            </div>
            <Link to={token ? '/app' : '/login'} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-slate-900 transition hover:-translate-y-0.5 hover:bg-blue-50">
              {token ? 'Open workspace' : 'Sign in now'} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#0f1a2e] text-blue-300"><HeartPulse className="h-4 w-4" /></span>
            <div>
              <p className="text-sm font-extrabold text-slate-900">Syed Medical Core</p>
              <p className="text-[11px] text-slate-400">Hospital Management System</p>
            </div>
          </div>
          <p className="text-sm text-slate-400">Copyright 2026 Syed Medical Core. Built for care teams.</p>
        </div>
      </footer>
    </div>
  );
}
