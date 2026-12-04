import { useEffect, useState } from 'react';
import { KeyRound, Mail, Phone, ShieldCheck, UserRound, MapPin, CalendarDays, Building2, Clock3, Activity } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, apiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { formatDate, formatDateTime, roleLabel, titleCase } from '../lib/format';
import { Avatar, Badge, Button, Field, Input, PageHeader, Select, Textarea } from '../components/ui';

const emptyProfile = {
  first_name: '',
  last_name: '',
  phone: '',
  gender: '',
  date_of_birth: '',
  address: '',
};

export default function Profile() {
  const { user, refresh } = useAuth();
  const [form, setForm] = useState(emptyProfile);
  const [saving, setSaving] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [changingPassword, setChangingPassword] = useState(false);
  const [activity, setActivity] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setForm({
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      phone: user.phone || '',
      gender: user.gender || '',
      date_of_birth: user.date_of_birth ? String(user.date_of_birth).slice(0, 10) : '',
      address: user.address || '',
    });
  }, [user]);

  useEffect(() => {
    let active = true;
    api.get('/auth/activity', { params: { limit: 12 } })
      .then((response) => { if (active) setActivity(response.data.data || []); })
      .catch(() => {})
      .finally(() => { if (active) setActivityLoading(false); });
    return () => { active = false; };
  }, []);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!form.first_name.trim() || !form.last_name.trim()) {
      toast.error('First and last name are required');
      return;
    }
    setSaving(true);
    try {
      await api.put('/auth/profile', {
        ...form,
        phone: form.phone || null,
        gender: form.gender || null,
        date_of_birth: form.date_of_birth || null,
        address: form.address || null,
      });
      await refresh();
      toast.success('Profile updated');
    } catch (error) {
      toast.error(apiError(error, 'Unable to update profile'));
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    if (passwordForm.newPassword.length < 8) {
      toast.error('New password must be at least 8 characters');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setChangingPassword(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password updated');
    } catch (error) {
      toast.error(apiError(error, 'Unable to change password'));
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="My account"
        title="Profile & security"
        description="Manage your personal details, keep your password secure, and review your recent account activity."
      />

      <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="space-y-5">
          <form onSubmit={saveProfile} className="panel p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <p className="eyebrow">Personal details</p>
                <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Profile information</h2>
                <p className="mt-1 text-xs text-slate-500">Your name and contact details are visible to authorised staff across the workspace.</p>
              </div>
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700"><UserRound className="h-5 w-5" /></div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="First name" required>
                <Input value={form.first_name} onChange={(e) => update('first_name', e.target.value)} required />
              </Field>
              <Field label="Last name" required>
                <Input value={form.last_name} onChange={(e) => update('last_name', e.target.value)} required />
              </Field>
              <Field label="Phone">
                <Input value={form.phone} onChange={(e) => update('phone', e.target.value)} placeholder="+1 555 000 0000" />
              </Field>
              <Field label="Gender">
                <Select value={form.gender} onChange={(e) => update('gender', e.target.value)}>
                  <option value="">Not specified</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </Select>
              </Field>
              <Field label="Date of birth">
                <Input type="date" value={form.date_of_birth} onChange={(e) => update('date_of_birth', e.target.value)} />
              </Field>
              <Field label="Email" hint="Email changes are managed by an administrator.">
                <Input value={user?.email || ''} disabled readOnly />
              </Field>
              <Field label="Address" className="sm:col-span-2">
                <Textarea rows={2} value={form.address} onChange={(e) => update('address', e.target.value)} placeholder="Street, city, country" />
              </Field>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
              <p className="text-[11px] font-semibold text-slate-400">Profile edits are recorded in the audit trail.</p>
              <Button type="submit" variant="dark" loading={saving}>Save profile</Button>
            </div>
          </form>

          <form onSubmit={changePassword} className="panel p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <p className="eyebrow">Security</p>
                <h2 className="mt-1 text-lg font-extrabold tracking-tight text-slate-900">Change password</h2>
                <p className="mt-1 text-xs text-slate-500">Use a strong password with at least 8 characters. This only affects your account.</p>
              </div>
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-50 text-amber-700"><KeyRound className="h-5 w-5" /></div>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Field label="Current password" required className="sm:col-span-2">
                <Input type="password" value={passwordForm.currentPassword} onChange={(e) => setPasswordForm((c) => ({ ...c, currentPassword: e.target.value }))} required autoComplete="current-password" />
              </Field>
              <Field label="New password" required>
                <Input type="password" value={passwordForm.newPassword} onChange={(e) => setPasswordForm((c) => ({ ...c, newPassword: e.target.value }))} required minLength={8} autoComplete="new-password" />
              </Field>
              <Field label="Confirm new password" required>
                <Input type="password" value={passwordForm.confirmPassword} onChange={(e) => setPasswordForm((c) => ({ ...c, confirmPassword: e.target.value }))} required minLength={8} autoComplete="new-password" />
              </Field>
            </div>
            <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
              <Button type="submit" variant="outline" loading={changingPassword} icon={ShieldCheck}>Update password</Button>
            </div>
          </form>
        </div>

        <div className="space-y-5">
          <div className="relative overflow-hidden rounded-[24px] bg-[#0f1a2e] p-6 text-white">
            <div className="pointer-events-none absolute inset-0 grid-paper opacity-[0.13]" />
            <div className="pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full bg-blue-500/10 blur-3xl" />
            <div className="relative">
              <div className="flex items-center gap-4">
                <Avatar first={user?.first_name} last={user?.last_name} size="lg" tone="teal" />
                <div className="min-w-0">
                  <p className="truncate text-xl font-extrabold tracking-tight">{user?.first_name} {user?.last_name}</p>
                  <p className="text-sm text-white/50">{user?.email}</p>
                  <Badge tone="teal" className="mt-2 bg-blue-500/15 text-blue-100 ring-lime-300/20">{roleLabel(user?.role)}</Badge>
                </div>
              </div>
              <div className="mt-5 space-y-2.5 border-t border-white/10 pt-4 text-[12px] text-white/60">
                <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-blue-200/70" /> {user?.email || ' - '}</p>
                <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-blue-200/70" /> {user?.phone || 'No phone on file'}</p>
                <p className="flex items-center gap-2"><Building2 className="h-3.5 w-3.5 text-blue-200/70" /> {user?.department_name || 'No department assigned'}</p>
                <p className="flex items-center gap-2"><CalendarDays className="h-3.5 w-3.5 text-blue-200/70" /> Joined {formatDate(user?.joined_at || user?.created_at)}</p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4 text-[10px] font-bold uppercase tracking-wider text-white/35">
                <span>ID {user?.employee_id || ' - '}</span>
                <span>{user?.specialization || 'Care team member'}</span>
              </div>
            </div>
          </div>

          <div className="panel p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Account activity</p>
                <h2 className="mt-1 text-base font-extrabold text-slate-900">Recent actions</h2>
              </div>
              <Activity className="h-4 w-4 text-slate-300" />
            </div>
            <div className="mt-4 space-y-2">
              {activityLoading ? <p className="py-6 text-center text-sm text-slate-400">Loading activity…</p> : null}
              {!activityLoading && activity.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No recent account activity.</p> : null}
              {activity.map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 rounded-xl border border-slate-100 px-3 py-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-400"><Clock3 className="h-3.5 w-3.5" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-700">{titleCase(entry.action)} - <span className="text-slate-500">{titleCase(entry.module)}</span></p>
                    <p className="mt-0.5 truncate text-[10px] text-slate-400">{entry.details?.message || formatDateTime(entry.created_at)}</p>
                  </div>
                  <span className="shrink-0 text-[10px] font-semibold text-slate-400">{formatDateTime(entry.created_at)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
