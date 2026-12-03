import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, Eye, EyeOff, HeartPulse, LockKeyhole, Mail, ShieldCheck, Sparkles, Stethoscope } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { apiError } from '../lib/api';
import { Button, Input } from '../components/ui';

const demoAccounts = [
  { label: 'Administrator', email: 'admin@smc.local', role: 'Full access' },
  { label: 'Doctor', email: 'doctor@smc.local', role: 'Clinical care' },
  { label: 'Receptionist', email: 'reception@smc.local', role: 'Front desk' },
  { label: 'Pharmacist', email: 'pharmacy@smc.local', role: 'Dispensing' },
  { label: 'Lab technician', email: 'lab@smc.local', role: 'Diagnostics' },
  { label: 'Accountant', email: 'accounts@smc.local', role: 'Billing' },
];

export default function Login() {
  const [email, setEmail] = useState('admin@smc.local');
  const [password, setPassword] = useState('Password@123');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function handleSubmit(event) {
    event.preventDefault();
    setLoading(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.first_name}`);
      navigate(location.state?.from || '/', { replace: true });
    } catch (error) {
      toast.error(apiError(error, 'Unable to sign in'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#f4f6f0] lg:grid-cols-[1.08fr_0.92fr]">
      <section className="login-glow relative hidden overflow-hidden p-10 text-white lg:flex lg:flex-col xl:p-14">
        <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.18]" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-lime-300 text-[#082f2a]">
            <HeartPulse className="h-6 w-6" strokeWidth={2.4} />
          </span>
          <div>
            <p className="text-lg font-extrabold tracking-[-0.02em]">SYED MEDICAL CORE</p>
            <p className="text-[9px] font-bold uppercase tracking-[0.24em] text-brand-100/60">Hospital Management System</p>
          </div>
        </div>

        <div className="relative my-auto max-w-xl py-16">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-lime-200">
            <Activity className="h-3.5 w-3.5" />
            One connected care system
          </div>
          <h1 className="mt-6 text-[46px] font-extrabold leading-[1.02] tracking-[-0.045em] xl:text-[58px]">
            Every patient,
            <br />
            every detail,
            <br />
            <span className="text-lime-300">in one place.</span>
          </h1>
          <p className="mt-6 max-w-md text-[15px] leading-7 text-white/55">
            SYED MEDICAL CORE brings registration, consultations, admissions, pharmacy, diagnostics and revenue into one calm, clinical workspace built for real care teams.
          </p>

          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {[
              ['12', 'Care modules'],
              ['6', 'Clinical roles'],
              ['24/7', 'Care continuity'],
            ].map(([value, label]) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur-sm">
                <p className="text-2xl font-extrabold tracking-tight text-white">{value}</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.13em] text-white/35">{label}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between border-t border-white/10 pt-5 text-[10px] font-semibold text-white/35">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-lime-300/70" /> JWT secured · Role based access</span>
          <span>Syed Medical Core v1.0</span>
        </div>
      </section>

      <section className="flex items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[440px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#082f2a] text-lime-300">
              <HeartPulse className="h-6 w-6" />
            </span>
            <div>
              <p className="text-lg font-extrabold text-slate-900">SYED MEDICAL CORE</p>
              <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-slate-400">Hospital Management System</p>
            </div>
          </div>

          <p className="eyebrow">Secure workspace</p>
          <h2 className="mt-2 text-[32px] font-extrabold tracking-[-0.04em] text-slate-900">Welcome back</h2>
          <p className="mt-2 text-sm text-slate-500">Sign in to continue to your clinical workspace.</p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div>
              <label htmlFor="email" className="label">Email address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input id="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="h-12 pl-10" placeholder="you@hospital.com" required autoComplete="email" />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="label">Password</label>
                <span className="mb-1.5 text-[11px] font-semibold text-slate-400">Demo password pre-filled</span>
              </div>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="h-12 pl-10 pr-11"
                  placeholder="Enter your password"
                  required
                  autoComplete="current-password"
                />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <Button type="submit" variant="dark" size="lg" loading={loading} className="mt-2 w-full">
              Sign in to SYED MEDICAL CORE <ArrowRight className="h-4 w-4" />
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-slate-200" />
            <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">Or use a demo role</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {demoAccounts.map((account) => (
              <button
                key={account.email}
                type="button"
                onClick={() => { setEmail(account.email); setPassword('Password@123'); }}
                className="group flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-left transition hover:border-brand-400 hover:bg-brand-50/40"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-500 transition group-hover:bg-brand-100 group-hover:text-brand-700">
                  {account.label === 'Doctor' ? <Stethoscope className="h-4 w-4" /> : account.label === 'Administrator' ? <Sparkles className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[11px] font-extrabold text-slate-800">{account.label}</span>
                  <span className="block truncate text-[9px] font-semibold text-slate-400">{account.role}</span>
                </span>
              </button>
            ))}
          </div>

          <p className="mt-8 text-center text-[11px] leading-5 text-slate-400">
            Demo environment · all demo accounts use <span className="font-bold text-slate-600">Password@123</span>
            <br />Syed Medical Core © {new Date().getFullYear()}
          </p>
        </div>
      </section>
    </div>
  );
}
