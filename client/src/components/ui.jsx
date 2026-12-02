import { createPortal } from 'react-dom';
import { useEffect } from 'react';
import {
  AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, Inbox, Loader2,
  Search, X,
} from 'lucide-react';
import { cx, initials, titleCase } from '../lib/format';

const buttonVariants = {
  primary: 'bg-brand-600 text-white shadow-sm hover:bg-brand-700 focus-visible:ring-brand-500/30',
  dark: 'bg-[#082f2a] text-white shadow-sm hover:bg-[#0b423a] focus-visible:ring-brand-700/30',
  lime: 'bg-lime-300 text-[#10231f] shadow-sm hover:bg-lime-200 focus-visible:ring-lime-400/40',
  outline: 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-slate-300/40',
  ghost: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-slate-300/40',
  danger: 'bg-rose-600 text-white shadow-sm hover:bg-rose-700 focus-visible:ring-rose-400/30',
  soft: 'bg-brand-50 text-brand-800 hover:bg-brand-100 focus-visible:ring-brand-400/30',
};

const buttonSizes = {
  xs: 'h-8 gap-1.5 rounded-lg px-2.5 text-xs',
  sm: 'h-9 gap-1.5 rounded-xl px-3 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  lg: 'h-11 gap-2 rounded-xl px-5 text-sm',
};

export function Button({
  children, variant = 'primary', size = 'md', loading = false, icon: Icon,
  className = '', disabled, type = 'button', ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center font-bold transition focus:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-55',
        buttonVariants[variant],
        buttonSizes[size],
        className,
      )}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </button>
  );
}

export const Input = ({ className = '', error, ...props }) => (
  <input className={cx('input', error && 'input-error', className)} {...props} />
);

export const Select = ({ className = '', error, children, ...props }) => (
  <div className="relative">
    <select className={cx('input appearance-none pr-9', error && 'input-error', className)} {...props}>
      {children}
    </select>
    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
  </div>
);

export const Textarea = ({ className = '', error, rows = 3, ...props }) => (
  <textarea rows={rows} className={cx('input resize-y', error && 'input-error', className)} {...props} />
);

export function Field({ label, error, hint, required, children, className = '' }) {
  return (
    <div className={className}>
      {label ? (
        <label className="label">
          {label}{required ? <span className="ml-1 text-rose-500">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? <p className="mt-1.5 text-xs font-semibold text-rose-600">{error}</p> : null}
      {!error && hint ? <p className="mt-1.5 text-xs text-slate-400">{hint}</p> : null}
    </div>
  );
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return undefined;
    const handler = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('keydown', handler);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handler);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
    full: 'max-w-6xl',
  };

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center p-0 sm:items-center sm:p-6">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-[#061916]/55 backdrop-blur-[3px]" onClick={onClose} />
      <div className={cx('relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[26px] bg-white shadow-soft sm:rounded-[26px]', widths[size])}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-7">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900">{title}</h2>
            {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          </div>
          <button type="button" onClick={onClose} className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">{children}</div>
        {footer ? <div className="border-t border-slate-100 bg-slate-50/60 px-5 py-4 sm:px-7">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

const badgeTones = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-600/10',
  lime: 'bg-lime-100 text-lime-800 ring-lime-600/10',
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/10',
  rose: 'bg-rose-50 text-rose-700 ring-rose-600/10',
  blue: 'bg-sky-50 text-sky-700 ring-sky-600/10',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/10',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/10',
  teal: 'bg-teal-50 text-teal-700 ring-teal-600/10',
};

const statusTone = {
  scheduled: 'blue', completed: 'green', cancelled: 'rose', no_show: 'amber',
  paid: 'green', partial: 'amber', unpaid: 'rose', refunded: 'violet',
  admitted: 'blue', discharged: 'slate', transferred: 'violet',
  available: 'green', occupied: 'rose', maintenance: 'amber', reserved: 'violet',
  pending: 'amber', collected: 'blue', processing: 'violet',
  dispensed: 'green', partially_dispensed: 'amber',
  active: 'green', inactive: 'slate',
  present: 'green', absent: 'rose', leave: 'blue', half_day: 'amber',
  routine: 'slate', urgent: 'amber', stat: 'rose',
  ok: 'green', low: 'amber', out: 'rose', expiring: 'amber', expired: 'rose',
  normal: 'green', high: 'rose', low_result: 'amber', abnormal: 'rose',
  paid_amount: 'green',
};

export function Badge({ children, tone, status, dot = false, className = '' }) {
  const resolved = tone || statusTone[status] || 'slate';
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ring-1 ring-inset', badgeTones[resolved] || badgeTones.slate, className)}>
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" /> : null}
      {children ?? titleCase(status)}
    </span>
  );
}

export function PageHeader({ eyebrow, title, description, actions, children }) {
  return (
    <div className="mb-6 flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
      <div>
        {eyebrow ? <p className="eyebrow mb-2">{eyebrow}</p> : null}
        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-slate-900 sm:text-[32px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500">{description}</p> : null}
        {children}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, tone = 'teal', footer, valueClassName = '' }) {
  const tones = {
    teal: 'bg-brand-50 text-brand-700',
    lime: 'bg-lime-100 text-lime-800',
    sky: 'bg-sky-50 text-sky-600',
    rose: 'bg-rose-50 text-rose-600',
    amber: 'bg-amber-50 text-amber-600',
    slate: 'bg-slate-100 text-slate-600',
  };
  return (
    <div className="panel group relative overflow-hidden p-5 transition hover:-translate-y-0.5 hover:shadow-soft">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-400">{label}</p>
          <p className={cx('mt-3 text-[30px] font-extrabold leading-none tracking-[-0.04em] text-slate-900', valueClassName)}>{value}</p>
        </div>
        {Icon ? (
          <div className={cx('grid h-11 w-11 place-items-center rounded-2xl', tones[tone])}>
            <Icon className="h-5 w-5" />
          </div>
        ) : null}
      </div>
      {footer ? <div className="mt-4 flex items-center gap-2 border-t border-dashed border-slate-100 pt-3 text-xs text-slate-500">{footer}</div> : null}
    </div>
  );
}

export function Avatar({ first, last, name, size = 'md', tone = 'brand' }) {
  const sizes = { xs: 'h-7 w-7 text-[10px]', sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-16 w-16 text-xl' };
  const tones = {
    brand: 'bg-brand-100 text-brand-800',
    lime: 'bg-lime-100 text-lime-800',
    sky: 'bg-sky-100 text-sky-700',
    rose: 'bg-rose-100 text-rose-700',
    slate: 'bg-slate-100 text-slate-600',
  };
  const label = name ? name.split(' ').slice(0, 2).map((part) => part[0]).join('') : initials(first, last);
  return <span className={cx('grid shrink-0 place-items-center rounded-2xl font-extrabold', sizes[size], tones[tone])}>{label}</span>;
}

export function Spinner({ className = '' }) {
  return <Loader2 className={cx('h-5 w-5 animate-spin text-brand-600', className)} />;
}

export function PageLoader() {
  return (
    <div className="grid min-h-[320px] place-items-center">
      <div className="flex items-center gap-3 text-sm font-semibold text-slate-500">
        <Spinner /> Loading workspace…
      </div>
    </div>
  );
}

export function EmptyState({ title = 'Nothing here yet', description, action, icon: Icon = Inbox }) {
  return (
    <div className="grid place-items-center px-6 py-14 text-center">
      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon className="h-5 w-5" />
      </div>
      <p className="mt-4 text-sm font-extrabold text-slate-800">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Tabs({ items, value, onChange, className = '' }) {
  return (
    <div className={cx('no-scrollbar flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-card', className)}>
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            onClick={() => onChange(item.value)}
            className={cx(
              'flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition',
              active ? 'bg-[#082f2a] text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800',
            )}
          >
            {item.label}
            {item.count !== undefined ? (
              <span className={cx('rounded-full px-1.5 py-0.5 text-[10px]', active ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-500')}>{item.count}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '' }) {
  return (
    <div className={cx('relative', className)}>
      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="input h-10 pl-10"
      />
    </div>
  );
}

export function Toggle({ checked, onChange, label }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 rounded-full transition', checked ? 'bg-brand-600' : 'bg-slate-200')}
      >
        <span className={cx('absolute top-1 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'left-6' : 'left-1')} />
      </button>
      {label ? <span className="text-sm font-semibold text-slate-600">{label}</span> : null}
    </label>
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel = 'Confirm', loading, tone = 'danger' }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={(
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant={tone} loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      )}
    >
      <div className="flex items-start gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <p>This action will be recorded in the audit log. Please confirm you want to continue.</p>
      </div>
    </Modal>
  );
}

export function BackButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 transition hover:text-slate-900">
      <ArrowLeft className="h-4 w-4" /> Back
    </button>
  );
}

export function InlineStat({ label, value, icon: Icon }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 px-3.5 py-3">
      {Icon ? <Icon className="h-4 w-4 text-slate-400" /> : null}
      <div>
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="text-sm font-extrabold text-slate-800">{value}</p>
      </div>
    </div>
  );
}

export function StepIndicator({ steps, current }) {
  return (
    <div className="flex items-center gap-2">
      {steps.map((step, index) => (
        <div key={step} className="flex items-center gap-2">
          <span className={cx('grid h-6 w-6 place-items-center rounded-full text-[10px] font-extrabold', index <= current ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-400')}>
            {index < current ? <Check className="h-3 w-3" /> : index + 1}
          </span>
          <span className={cx('hidden text-[11px] font-bold sm:block', index <= current ? 'text-slate-700' : 'text-slate-400')}>{step}</span>
          {index < steps.length - 1 ? <span className="h-px w-5 bg-slate-200" /> : null}
        </div>
      ))}
    </div>
  );
}

export { ArrowRight, X };
