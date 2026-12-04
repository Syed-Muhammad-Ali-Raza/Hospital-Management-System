import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity, BedDouble, Bell, CalendarClock, CalendarDays, ChevronDown, ClipboardList,
  FlaskConical, LayoutDashboard, LogOut, Menu, Package, Pill, Receipt, Search,
  Settings, ShieldCheck, Stethoscope, Users, X, HeartPulse, ArrowUpRight,
  UserRound, Command,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { api, apiError } from '../lib/api';
import { cx, fullName, roleLabel } from '../lib/format';
import { Avatar, Badge } from './ui';

const navSections = [
  {
    label: 'Overview',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, module: 'dashboard', end: true },
    ],
  },
  {
    label: 'Clinical care',
    items: [
      { to: '/patients', label: 'Patients', icon: Users, module: 'patients' },
      { to: '/appointments', label: 'Appointments', icon: CalendarDays, module: 'appointments' },
      { to: '/opd', label: 'OPD / IPD', icon: Stethoscope, module: 'opd_ipd' },
      { to: '/beds', label: 'Beds & wards', icon: BedDouble, module: 'beds' },
    ],
  },
  {
    label: 'Diagnostics',
    items: [
      { to: '/pharmacy', label: 'Pharmacy', icon: Pill, module: 'pharmacy' },
      { to: '/laboratory', label: 'Laboratory', icon: FlaskConical, module: 'laboratory' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { to: '/staff', label: 'Doctors & staff', icon: ClipboardList, module: 'staff' },
      { to: '/billing', label: 'Billing', icon: Receipt, module: 'billing' },
      { to: '/inventory', label: 'Inventory', icon: Package, module: 'inventory' },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { to: '/reports', label: 'Reports', icon: Activity, module: 'reports' },
      { to: '/settings', label: 'Settings', icon: Settings, module: 'settings' },
    ],
  },
];

const SEARCH_ICONS = {
  patient: Users,
  doctor: Stethoscope,
  appointment: CalendarDays,
  invoice: Receipt,
  medicine: Pill,
  lab: FlaskConical,
};

function BrandMark({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <span className="relative grid h-10 w-10 place-items-center rounded-2xl bg-blue-500 text-white shadow-[0_0_0_4px_rgba(190,242,100,0.08)]">
        <HeartPulse className="h-5 w-5" strokeWidth={2.4} />
      </span>
      {!compact ? (
        <div>
          <p className="text-[15px] font-extrabold tracking-[-0.02em] text-white">Syed Medical Core</p>
          <p className="text-[9px] font-bold uppercase tracking-[0.22em] text-brand-200/70">Hospital OS</p>
        </div>
      ) : null}
    </div>
  );
}

function alertTarget(item) {
  if (item.kind === 'stock' || item.kind === 'expiring') return '/pharmacy';
  if (item.kind === 'lab') return '/laboratory';
  if (item.kind === 'invoice') return '/billing';
  return '/';
}

export default function Layout() {
  const { user, logout, can } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [alerts, setAlerts] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const visibleSections = useMemo(() => navSections.map((section) => ({
    ...section,
    items: section.items.filter((item) => can(item.module, 'view')),
  })).filter((section) => section.items.length > 0), [can]);

  useEffect(() => {
    setMobileOpen(false);
    setUserMenu(false);
    setNotificationsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!can('dashboard', 'view')) return;
    let active = true;
    api.get('/dashboard/alerts').then((response) => {
      if (active) setAlerts(response.data.data);
    }).catch(() => {});
    return () => { active = false; };
  }, [can, location.pathname]);

  useEffect(() => {
    function onKeyDown(event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((value) => !value);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const alertItems = useMemo(() => {
    if (!alerts) return [];
    return [
      ...(alerts.lowStock || []).map((item) => ({ key: `stock-${item.id}`, kind: 'stock', icon: Pill, tone: 'amber', title: `${item.name} is low`, detail: `${item.stock_quantity} ${item.unit || 'units'} left · reorder at ${item.reorder_level}` })),
      ...(alerts.expiring || []).map((item) => ({ key: `exp-${item.id}`, kind: 'expiring', icon: CalendarClock, tone: 'orange', title: `${item.name} expiring soon`, detail: `Expires ${item.expiry_date} · ${item.stock_quantity} in stock` })),
      ...(alerts.pendingLabs || []).map((item) => ({ key: `lab-${item.id}`, kind: 'lab', icon: FlaskConical, tone: 'sky', title: `Lab ${item.request_no}`, detail: `${item.patient_name} · ${item.status}` })),
      ...(alerts.unpaidInvoices || []).map((item) => ({ key: `inv-${item.id}`, kind: 'invoice', icon: Receipt, tone: 'rose', title: `Invoice ${item.invoice_no} unpaid`, detail: `${item.patient_name} · balance ${Number(item.balance).toFixed(2)}` })),
    ];
  }, [alerts]);

  const alertCount = alertItems.length;

  const currentLabel = useMemo(() => {
    for (const section of navSections) {
      for (const item of section.items) {
        if (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)) return item.label;
      }
    }
    if (location.pathname.startsWith('/profile')) return 'My profile';
    return 'Workspace';
  }, [location.pathname]);

  async function handleLogout() {
    await logout();
    toast.success('Signed out securely');
    navigate('/login');
  }

  function openSearch() {
    setNotificationsOpen(false);
    setUserMenu(false);
    setSearchOpen(true);
  }

  return (
    <div className="min-h-screen bg-[#f6f8fc]">
      <aside className="sidebar-surface fixed inset-y-0 left-0 z-50 hidden w-[252px] flex-col overflow-hidden border-r border-white/5 lg:flex">
        <SidebarContent sections={visibleSections} user={user} onLogout={handleLogout} />
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button type="button" aria-label="Close menu" onClick={() => setMobileOpen(false)} className="absolute inset-0 bg-[#0b1220]/60 backdrop-blur-sm" />
          <aside className="sidebar-surface relative flex h-full w-[280px] flex-col overflow-hidden shadow-2xl">
            <div className="absolute right-3 top-3 z-10">
              <button type="button" onClick={() => setMobileOpen(false)} className="rounded-xl p-2 text-white/60 hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarContent sections={visibleSections} user={user} onLogout={handleLogout} />
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[252px]">
        <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-[#f6f8fc]/85 backdrop-blur-xl">
          <div className="flex h-[68px] items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button type="button" onClick={() => setMobileOpen(true)} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 lg:hidden">
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-xs font-bold text-slate-400 sm:flex">
              <span className="uppercase tracking-[0.16em]">Syed Medical Core</span>
              <span className="text-slate-300">/</span>
              <span className="text-slate-700">{currentLabel}</span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={openSearch}
                className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-400 transition hover:border-slate-300 md:flex"
              >
                <Search className="h-4 w-4" />
                Search patients, doctors, records
                <span className="ml-6 inline-flex items-center gap-0.5 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[9px] font-bold text-slate-400"><Command className="h-2.5 w-2.5" />K</span>
              </button>
              <button type="button" onClick={openSearch} className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 md:hidden">
                <Search className="h-4 w-4" />
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => { setUserMenu(false); setNotificationsOpen((value) => !value); }}
                  className="relative grid h-10 w-10 place-items-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {alertCount > 0 ? (
                    <span className="absolute right-2 top-2 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-extrabold text-white ring-2 ring-white">
                      {alertCount > 9 ? '9+' : alertCount}
                    </span>
                  ) : null}
                </button>
                {notificationsOpen ? (
                  <div className="absolute right-0 top-12 w-[340px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                      <p className="text-sm font-extrabold text-slate-800">Operational alerts</p>
                      <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-600">{alertCount} open</span>
                    </div>
                    <div className="max-h-[360px] overflow-y-auto p-2">
                      {alertItems.slice(0, 8).map((item) => (
                        <button key={item.key} type="button" onClick={() => { setNotificationsOpen(false); navigate(alertTarget(item)); }} className="w-full text-left">
                          <AlertRow icon={item.icon} tone={item.tone} title={item.title} detail={item.detail} />
                        </button>
                      ))}
                      {alertCount === 0 ? <p className="px-4 py-8 text-center text-sm text-slate-400">All clear. No operational alerts.</p> : null}
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => { setNotificationsOpen(false); setUserMenu((value) => !value); }}
                  className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white pl-1.5 pr-2.5 transition hover:border-slate-300"
                >
                  <Avatar first={user?.first_name} last={user?.last_name} size="xs" />
                  <div className="hidden text-left sm:block">
                    <p className="max-w-[110px] truncate text-[11px] font-extrabold leading-tight text-slate-800">{fullName(user)}</p>
                    <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{roleLabel(user?.role)}</p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>
                {userMenu ? (
                  <div className="absolute right-0 top-12 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-soft">
                    <div className="border-b border-slate-100 bg-slate-50/60 px-4 py-4">
                      <p className="text-sm font-extrabold text-slate-800">{fullName(user)}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{user?.email}</p>
                      <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-brand-700">
                        <ShieldCheck className="h-3 w-3" /> {roleLabel(user?.role)}
                      </span>
                    </div>
                    <div className="p-1.5">
                      <button type="button" onClick={() => navigate('/profile')} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                        <UserRound className="h-4 w-4" /> My profile
                      </button>
                      {can('settings', 'view') ? (
                        <button type="button" onClick={() => navigate('/settings')} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">
                          <Settings className="h-4 w-4" /> System settings
                        </button>
                      ) : null}
                      <button type="button" onClick={handleLogout} className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50">
                        <LogOut className="h-4 w-4" /> Sign out
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

function SidebarContent({ sections, user, onLogout }) {
  return (
    <>
      <div className="px-5 pb-6 pt-6">
        <BrandMark />
      </div>
      <div className="mx-4 mb-5 rounded-2xl border border-white/10 bg-white/[0.055] p-3.5">
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-100/60">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-blue-500 opacity-60" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-blue-500" />
          </span>
          System online
        </div>
        <p className="mt-2 text-[11px] leading-4 text-white/45">Clinical workspace synced at {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</p>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4">
        {sections.map((section) => (
          <div key={section.label} className="mb-4">
            <p className="mb-1.5 px-3 text-[9px] font-extrabold uppercase tracking-[0.2em] text-white/30">{section.label}</p>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => cx(
                    'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition',
                    isActive
                      ? 'bg-white/[0.09] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)]'
                      : 'text-white/55 hover:bg-white/[0.045] hover:text-white/90',
                  )}
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-blue-500" /> : null}
                      <item.icon className={cx('h-[17px] w-[17px] transition', isActive ? 'text-blue-300' : 'text-white/40 group-hover:text-white/70')} />
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="mx-3 mb-3 rounded-2xl border border-white/[0.07] bg-white/[0.035] p-3">
        <div className="flex items-center gap-2.5">
          <Avatar first={user?.first_name} last={user?.last_name} size="sm" tone="teal" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-extrabold text-white">{fullName(user)}</p>
            <p className="truncate text-[10px] text-white/40">{roleLabel(user?.role)}</p>
          </div>
          <button type="button" onClick={onLogout} title="Sign out" className="rounded-lg p-1.5 text-white/35 transition hover:bg-white/10 hover:text-white">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="border-t border-white/[0.06] px-5 py-3">
        <p className="text-[9px] font-semibold tracking-wide text-white/25">Syed Medical Core v1.1 · Built for care teams</p>
      </div>
    </>
  );
}

function AlertRow({ icon: Icon, tone, title, detail }) {
  const tones = {
    amber: 'bg-amber-50 text-amber-600',
    sky: 'bg-sky-50 text-sky-600',
    rose: 'bg-rose-50 text-rose-600',
  };
  return (
    <div className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-slate-50">
      <span className={cx('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl', tones[tone])}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold text-slate-800">{title}</p>
        <p className="mt-0.5 truncate text-[11px] text-slate-500">{detail}</p>
      </div>
      <ArrowUpRight className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-300" />
    </div>
  );
}

function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ groups: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults({ groups: [], total: 0 });
    setActive(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    const q = query.trim();
    if (q.length < 2) {
      setResults({ groups: [], total: 0 });
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      api.get('/search', { params: { q } })
        .then((response) => { setResults(response.data.data || { groups: [], total: 0 }); setActive(0); })
        .catch((error) => toast.error(apiError(error, 'Search failed')))
        .finally(() => setLoading(false));
    }, 220);
    return () => clearTimeout(timer);
  }, [open, query]);

  const flat = useMemo(() => results.groups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.label }))), [results]);

  function navigateTo(item) {
    const routes = {
      patient: `/patients/${item.id}`,
      doctor: `/staff?search=${encodeURIComponent(item.search || item.title)}`,
      appointment: `/appointments?search=${encodeURIComponent(item.search || item.title)}`,
      invoice: `/billing?search=${encodeURIComponent(item.search || item.title)}`,
      medicine: `/pharmacy?tab=inventory&search=${encodeURIComponent(item.search || item.title)}`,
      lab: `/laboratory?search=${encodeURIComponent(item.search || item.title)}`,
    };
    onClose();
    navigate(routes[item.type] || '/');
  }

  function onInputKeyDown(event) {
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => Math.min(i + 1, Math.max(0, flat.length - 1))); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    if (event.key === 'Enter' && flat[active]) { event.preventDefault(); navigateTo(flat[active]); }
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[10vh] sm:pt-[14vh]">
      <button type="button" aria-label="Close search" onClick={onClose} className="absolute inset-0 bg-[#0b1220]/50 backdrop-blur-[3px]" />
      <div className="relative w-full max-w-2xl overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-soft">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 sm:px-5">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Search patients, doctors, appointments, invoices, medicines, lab requests…"
            className="h-14 w-full bg-transparent text-sm font-medium text-slate-800 outline-none placeholder:text-slate-400"
          />
          <span className="hidden shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-400 sm:inline">ESC</span>
        </div>
        <div className="max-h-[min(60vh,480px)] overflow-y-auto p-2">
          {query.trim().length < 2 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-400">Type at least 2 characters to search across the workspace.</p>
          ) : loading ? (
            <p className="px-3 py-8 text-center text-sm text-slate-400">Searching…</p>
          ) : flat.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-slate-400">No records found for “{query.trim()}”.</p>
          ) : results.groups.map((group) => (
            <div key={group.key} className="mb-2">
              <p className="px-3 pb-1 pt-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">{group.label}</p>
              {group.items.map((item) => {
                const index = flat.findIndex((entry) => entry.type === item.type && entry.id === item.id);
                const Icon = SEARCH_ICONS[item.type] || Search;
                return (
                  <button
                    key={`${item.type}-${item.id}`}
                    type="button"
                    onMouseEnter={() => setActive(index)}
                    onClick={() => navigateTo(item)}
                    className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition', index === active ? 'bg-brand-50' : 'hover:bg-slate-50')}
                  >
                    <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-xl', index === active ? 'bg-brand-100 text-brand-700' : 'bg-slate-100 text-slate-500')}>
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-slate-800">{item.title}</p>
                      <p className="truncate text-[11px] text-slate-500">{item.subtitle}</p>
                    </div>
                    {item.meta ? <Badge tone="slate" className="shrink-0">{item.meta}</Badge> : null}
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-[10px] font-semibold text-slate-400">
          <span>Search respects your role permissions</span>
          <span className="hidden sm:inline">↑↓ navigate · Enter open · Esc close</span>
        </div>
      </div>
    </div>
  );
}
