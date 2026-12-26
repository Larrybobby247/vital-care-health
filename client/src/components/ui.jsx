import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown, X, AlertTriangle, CheckCircle2, Info, Search, ShieldCheck, Loader2
} from 'lucide-react';
import { label } from '../lib/api.js';

/* ---------- Brand mark (original logo asset not supplied) ---------- */
export function Logo({ size = 36, tone = 'navy', withText = false, className = '' }) {
  const navy = tone === 'white' ? '#FFFFFF' : '#002D6B';
  const green = tone === 'white' ? '#7BE08E' : '#159B35';
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg width={size} height={size} viewBox="0 0 48 48" role="img" aria-label="Vital Care Health logo">
        <path d="M24 3.5 41.5 9.8v13.4c0 10.6-7.2 18.6-17.5 21.3C13.7 41.8 6.5 33.8 6.5 23.2V9.8Z" fill={navy} />
        <path d="M24 3.5 41.5 9.8v13.4c0 10.6-7.2 18.6-17.5 21.3V3.5Z" fill={navy} opacity="0.86" />
        <path d="M24 33.5c-5.6-3.6-9.2-7-9.2-11.2a4.9 4.9 0 0 1 9.2-2.3 4.9 4.9 0 0 1 9.2 2.3c0 4.2-3.6 7.6-9.2 11.2Z" fill={green} />
        <path d="M24 11.5v5.2M21.4 14.1h5.2" stroke={tone === 'white' ? '#002D6B' : '#FFFFFF'} strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      {withText && (
        <span className="leading-tight">
          <span className="block font-display font-extrabold tracking-tight" style={{ color: navy, fontSize: size * 0.46 }}>
            Vital Care <span style={{ color: green }}>Health</span>
          </span>
          <span className="hidden xl:block text-[9px] uppercase tracking-[0.16em] whitespace-nowrap" style={{ color: tone === 'white' ? 'rgba(255,255,255,.7)' : '#64748B' }}>
            Insurance for a Healthier Tomorrow
          </span>
        </span>
      )}
    </span>
  );
}

/* ---------- Buttons ---------- */
const variants = {
  primary: 'bg-green text-white hover:bg-green-dark shadow-sm',
  navy: 'bg-navy text-white hover:bg-navy-600 shadow-sm',
  outline: 'bg-white text-navy border border-line hover:border-navy/40 hover:bg-navy-50/60',
  ghost: 'bg-transparent text-navy hover:bg-navy-50',
  danger: 'bg-danger text-white hover:brightness-95',
  subtle: 'bg-green-50 text-green-dark hover:bg-[#DDEFDF]'
};
const sizes = {
  sm: 'text-[13px] px-3 py-1.5 rounded-lg gap-1.5',
  md: 'text-sm px-4 py-2.5 rounded-xl gap-2',
  lg: 'text-[15px] px-5 py-3 rounded-xl gap-2'
};

export function Button({ variant = 'primary', size = 'md', as: As = 'button', loading, className = '', children, ...props }) {
  const cls = `inline-flex items-center justify-center font-semibold whitespace-nowrap transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`;
  if (As === 'button') {
    return <button className={cls} disabled={loading || props.disabled} {...props}>{loading && <Loader2 size={15} className="animate-spin" />}{children}</button>;
  }
  return <As className={cls} {...props}>{children}</As>;
}
export const LinkButton = ({ to, variant = 'primary', size = 'md', className = '', children, ...rest }) => (
  <Button as={Link} to={to} variant={variant} size={size} className={className} {...rest}>{children}</Button>
);

/* ---------- Form fields ---------- */
export function Field({ label: text, hint, error, required, children, id, className = '' }) {
  const auto = useId();
  const fid = id || auto;
  return (
    <div className={className}>
      {text && (
        <label htmlFor={fid} className="block text-[13px] font-semibold text-ink mb-1.5">
          {text}{required && <span className="text-danger ml-0.5" aria-hidden="true">*</span>}
        </label>
      )}
      {React.isValidElement(children) ? React.cloneElement(children, { id: fid, 'aria-invalid': !!error, 'aria-describedby': error ? `${fid}-err` : hint ? `${fid}-hint` : undefined }) : children}
      {hint && !error && <p id={`${fid}-hint`} className="text-xs text-muted mt-1">{hint}</p>}
      {error && <p id={`${fid}-err`} className="text-xs text-danger mt-1">{error}</p>}
    </div>
  );
}

const inputCls = 'w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-slate-400 focus:border-green focus:ring-2 focus:ring-green/20 focus:outline-none disabled:bg-slate-50';
export const Input = ({ className = '', ...p }) => <input className={`${inputCls} ${className}`} {...p} />;
export const Textarea = ({ className = '', ...p }) => <textarea className={`${inputCls} min-h-[110px] ${className}`} {...p} />;
export const Select = ({ className = '', children, ...p }) => (
  <div className="relative">
    <select className={`${inputCls} appearance-none pr-9 ${className}`} {...p}>{children}</select>
    <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
  </div>
);
export const Checkbox = ({ label: text, ...p }) => (
  <label className="flex items-start gap-2.5 text-sm text-ink cursor-pointer">
    <input type="checkbox" className="mt-0.5 size-4 rounded border-line text-green accent-[#159B35]" {...p} />
    <span>{text}</span>
  </label>
);

/* ---------- Badges and status ---------- */
const statusStyles = {
  active: 'bg-green-50 text-green-dark', approved: 'bg-green-50 text-green-dark', succeeded: 'bg-green-50 text-green-dark',
  paid: 'bg-green-50 text-green-dark', resolved: 'bg-green-50 text-green-dark', designated: 'bg-green-50 text-green-dark',
  grace_period: 'bg-amber-50 text-warn', pending: 'bg-amber-50 text-warn', under_review: 'bg-amber-50 text-warn',
  awaiting_information: 'bg-amber-50 text-warn', documents_required: 'bg-amber-50 text-warn', insurer_review: 'bg-amber-50 text-warn',
  submitted: 'bg-sky-50 text-sky-700', underwriting: 'bg-sky-50 text-sky-700', processing: 'bg-sky-50 text-sky-700',
  payment_processing: 'bg-sky-50 text-sky-700', in_progress: 'bg-sky-50 text-sky-700', awaiting_customer: 'bg-amber-50 text-warn',
  open: 'bg-sky-50 text-sky-700',
  failed: 'bg-red-50 text-danger', declined: 'bg-red-50 text-danger', denied: 'bg-red-50 text-danger', lapsed: 'bg-red-50 text-danger',
  cancelled: 'bg-red-50 text-danger', suspended: 'bg-red-50 text-danger', restricted: 'bg-amber-50 text-warn',
  draft: 'bg-slate-100 text-slate-600', withdrawn: 'bg-slate-100 text-slate-600', closed: 'bg-slate-100 text-slate-600',
  matured: 'bg-slate-100 text-slate-600', default: 'bg-slate-100 text-slate-600', superseded: 'bg-slate-100 text-slate-600'
};
export function StatusBadge({ status, className = '' }) {
  const s = String(status || '').toLowerCase();
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${statusStyles[s] || statusStyles.default} ${className}`}>
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {label(s)}
    </span>
  );
}

export function Badge({ children, tone = 'navy', className = '' }) {
  const tones = {
    navy: 'bg-navy-50 text-navy', green: 'bg-green-50 text-green-dark',
    warn: 'bg-amber-50 text-warn', gray: 'bg-slate-100 text-slate-600'
  };
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tones[tone]} ${className}`}>{children}</span>;
}

/* ---------- Layout bits ---------- */
export function Card({ className = '', children, as: As = 'div', ...rest }) {
  return <As className={`card ${className}`} {...rest}>{children}</As>;
}
export function SectionHeading({ eyebrow, title, sub, align = 'left', light = false }) {
  return (
    <div className={`${align === 'center' ? 'text-center mx-auto' : ''} max-w-2xl ${light ? 'text-white' : ''}`}>
      {eyebrow && <p className={`text-xs font-bold uppercase tracking-[0.18em] mb-2.5 ${light ? 'text-green-300' : 'text-green'}`}>{eyebrow}</p>}
      <h2 className={`text-[26px] sm:text-[34px] leading-[1.15] font-extrabold ${light ? '!text-white' : ''}`}>{title}</h2>
      {sub && <p className={`mt-3 text-[15px] leading-relaxed ${light ? 'text-white/70' : 'text-muted'}`}>{sub}</p>}
    </div>
  );
}
export function PageHeader({ title, sub, actions, children }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[24px] font-extrabold leading-tight">{title}</h1>
        {sub && <p className="text-sm text-muted mt-1 max-w-2xl">{sub}</p>}
        {children}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Alert({ tone = 'info', title, children, className = '' }) {
  const map = {
    info: [Info, 'bg-navy-50 border-navy/15 text-navy'],
    success: [CheckCircle2, 'bg-green-50 border-green/20 text-green-dark'],
    warn: [AlertTriangle, 'bg-amber-50 border-amber-200 text-amber-800'],
    danger: [AlertTriangle, 'bg-red-50 border-red-200 text-red-800']
  };
  const [Icon, cls] = map[tone] || map.info;
  return (
    <div role={tone === 'danger' || tone === 'warn' ? 'alert' : 'status'} className={`flex gap-2.5 rounded-xl border px-3.5 py-3 text-[13px] leading-relaxed ${cls} ${className}`}>
      <Icon size={17} className="mt-0.5 shrink-0" />
      <div>{title && <p className="font-semibold">{title}</p>}{children}</div>
    </div>
  );
}

export function Disclaimer({ children, className = '' }) {
  return (
    <p className={`text-[11.5px] leading-relaxed text-muted ${className}`}>
      {children || 'Plan coverage amounts and monthly premiums are shown on this site. Final eligibility, policy issue and claim decisions are made by the issuing insurer after underwriting. Vital Care Health does not guarantee approval, coverage, or claim payments.'}
    </p>
  );
}

export const DemoTag = ({ children = 'Info' }) => (
  <span className="inline-flex items-center rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">{children}</span>
);

export function Spinner({ className = '' }) {
  return <div className={`flex items-center justify-center gap-2 text-muted text-sm py-10 ${className}`}><Loader2 className="animate-spin" size={18} /> Loading…</div>;
}
export function Skeleton({ rows = 3 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => <div key={i} className="skeleton h-4 rounded" style={{ width: `${90 - i * 12}%` }} />)}
    </div>
  );
}
export function EmptyState({ icon: Icon = ShieldCheck, title, children, action }) {
  return (
    <div className="text-center py-12 px-6">
      <div className="mx-auto size-11 rounded-full bg-navy-50 text-navy grid place-items-center"><Icon size={20} /></div>
      <p className="font-semibold mt-3">{title}</p>
      {children && <p className="text-sm text-muted mt-1 max-w-sm mx-auto">{children}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

/* ---------- Tabs ---------- */
export function Tabs({ tabs, active, onChange, className = '' }) {
  return (
    <div role="tablist" className={`flex gap-1 overflow-x-auto border-b border-line ${className}`}>
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={active === t.key} onClick={() => onChange(t.key)}
          className={`px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap border-b-2 -mb-px transition-colors ${active === t.key ? 'border-green text-navy' : 'border-transparent text-muted hover:text-navy'}`}>
          {t.label}{t.count !== undefined && <span className="ml-1.5 text-[11px] text-muted">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, children, footer, wide = false }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    ref.current?.querySelector('button, input, select, textarea')?.focus();
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 bg-navy/40 backdrop-blur-[2px]" onClick={onClose} aria-label="Close dialog" />
      <div ref={ref} className={`relative bg-white w-full ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'} rounded-t-2xl sm:rounded-2xl shadow-xl max-h-[92vh] overflow-y-auto`}>
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-3.5 sticky top-0 bg-white z-10">
          <h3 className="font-bold text-[16px]">{title}</h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100" aria-label="Close"><X size={18} /></button>
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="border-t border-line px-5 py-3.5 flex flex-wrap justify-end gap-2 sticky bottom-0 bg-white">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Accordion ---------- */
export function Accordion({ items, defaultOpen = -1 }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="divide-y divide-line rounded-2xl border border-line bg-white overflow-hidden">
      {items.map((item, i) => (
        <div key={i}>
          <button className="w-full flex items-center justify-between gap-4 text-left px-5 py-4 hover:bg-soft/70"
            aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
            <span className="font-semibold text-[14.5px] text-navy">{item.q}</span>
            <ChevronDown size={18} className={`shrink-0 text-muted transition-transform ${open === i ? 'rotate-180' : ''}`} />
          </button>
          {open === i && <div className="px-5 pb-4 text-sm text-muted leading-relaxed -mt-1">{item.a}</div>}
        </div>
      ))}
    </div>
  );
}

/* ---------- Search ---------- */
export function SearchBox({ value, onChange, placeholder = 'Search…', className = '' }) {
  return (
    <div className={`relative ${className}`}>
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder}
        className={`${inputCls} pl-9`} />
    </div>
  );
}

/* ---------- Table ---------- */
export function Table({ columns, rows, empty = 'No records yet.', rowKey = 'id', onRowClick }) {
  if (!rows?.length) return <EmptyState title={empty} />;
  return (
    <div className="overflow-x-auto -mx-1 px-1">
      <table className="w-full text-sm min-w-[640px]">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-muted border-b border-line">
            {columns.map((c) => <th key={c.key} scope="col" className={`py-2.5 px-3 font-bold ${c.align === 'right' ? 'text-right' : ''}`}>{c.header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[rowKey]} onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={`border-b border-line/70 last:border-0 ${onRowClick ? 'cursor-pointer hover:bg-soft' : ''}`}>
              {columns.map((c) => (
                <td key={c.key} className={`py-3 px-3 align-middle ${c.align === 'right' ? 'text-right' : ''} ${c.className || ''}`}>
                  {c.render ? c.render(r) : r[c.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, pageSize, total, onPage }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;
  return (
    <div className="flex items-center justify-between gap-3 mt-4 text-sm">
      <p className="text-muted text-xs">Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}</p>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
        <span className="text-xs text-muted">Page {page} of {pages}</span>
        <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</Button>
      </div>
    </div>
  );
}

/* ---------- Stat card ---------- */
export function StatCard({ icon: Icon, label: text, value, hint, tone = 'navy', to, className = '' }) {
  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12.5px] font-semibold text-muted">{text}</p>
        {Icon && <span className={`size-8 rounded-lg grid place-items-center ${tone === 'green' ? 'bg-green-50 text-green-dark' : 'bg-navy-50 text-navy'}`}><Icon size={16} /></span>}
      </div>
      <p className="mt-2 text-[22px] font-extrabold text-navy leading-none tabular-nums">{value}</p>
      {hint && <p className="mt-1.5 text-[11.5px] text-muted">{hint}</p>}
    </>
  );
  return to ? <Link to={to} className={`card card-hover p-4 block ${className}`}>{inner}</Link> : <div className={`card p-4 ${className}`}>{inner}</div>;
}
