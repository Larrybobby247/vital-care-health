import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Wallet, CalendarClock, FileText, Users, FolderOpen, ChevronRight, AlertTriangle,
  CreditCard, ClipboardList, MessageCircle, CheckCircle2, Bell, Info
} from 'lucide-react';
import { Card, StatCard, StatusBadge, Button, LinkButton, Skeleton, EmptyState, Alert, PageHeader, Badge, Disclaimer } from '../../components/ui.jsx';
import { api, money, money2, date, label } from '../../lib/api.js';

export default function PortalDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/portal/summary').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return (
    <div className="space-y-4">
      <div className="skeleton h-24 rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div>
      <div className="skeleton h-64 rounded-2xl" />
    </div>
  );

  const c = data.cards;
  const unverified = !data.customer.emailVerified;
  const inGrace = data.policies.some((p) => p.status === 'grace_period');

  return (
    <div>
      <PageHeader title={`Welcome back, ${data.customer.firstName}`}
        sub={`${data.profileComplete ? 'Your profile is complete.' : 'Finish your profile for faster service.'} Last update: ${date(new Date())}`}
        actions={<>
          <LinkButton to="/portal/payments" variant="primary" size="md"><CreditCard size={15} /> Make a payment</LinkButton>
          <LinkButton to="/portal/support" variant="outline" size="md">Contact support</LinkButton>
        </>} />

      {unverified && (
        <Alert tone="warn" className="mb-4" title="Verify your email address">
          Check your inbox for the verification message. <Link to="/portal/security" className="font-semibold underline">Resend verification</Link>
        </Alert>
      )}
      {inGrace && (
        <Alert tone="warn" className="mb-4" title="A policy is in its grace period">
          A premium payment did not complete. Review the payment and the insurer’s grace-period rules. Your coverage is not cancelled automatically.
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={ShieldCheck} label="Active policies" value={c.activePolicies} hint={`${data.policies.length} policy records in total`} to="/portal/policies" />
        <StatCard icon={Wallet} label="Total coverage" value={money(c.totalCoverage)} hint="Across active policies (demo records)" tone="green" />
        <StatCard icon={CreditCard} label="Monthly premium" value={money(c.monthlyPremium)} hint={c.autoPay ? 'Automatic payments are on' : 'Automatic payments are off'} to="/portal/payment-methods" />
        <StatCard icon={CalendarClock} label="Next payment" value={c.nextPaymentDate ? date(c.nextPaymentDate, { month: 'short', day: 'numeric' }) : '—'}
          hint={c.nextPaymentAmount ? `${money(c.nextPaymentAmount)} due` : 'No payment scheduled'} to="/portal/payments" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[15px] font-extrabold flex items-center gap-2"><ShieldCheck size={17} className="text-green" /> Policy overview</h2>
            <Link to="/portal/policies" className="text-[12px] font-semibold text-green-dark flex items-center gap-1">All policies <ChevronRight size={13} /></Link>
          </div>
          {data.policies.length === 0 ? (
            <EmptyState title="No policies yet" action={<LinkButton to="/get-a-quote" size="sm">Request information</LinkButton>}>
              When a policy is issued, it appears here with its documents and payment schedule.
            </EmptyState>
          ) : (
            <div className="space-y-2.5">
              {data.policies.map((p) => (
                <Link key={p.id} to={`/portal/policies/${p.id}`} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3.5 hover:border-green/50 hover:bg-soft/60 transition-colors">
                  <span className="size-9 rounded-lg bg-navy-50 text-navy grid place-items-center shrink-0"><ShieldCheck size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-bold text-navy">{p.plan} · {p.policyNumber}</p>
                    <p className="text-[11.5px] text-muted">{money(p.coverageAmount)} coverage · {money(p.premiumAmount)}/mo · Effective {date(p.effectiveDate)}</p>
                  </div>
                  <StatusBadge status={p.status} />
                  <ChevronRight size={15} className="text-muted" />
                </Link>
              ))}
            </div>
          )}
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[15px] font-extrabold flex items-center gap-2"><CalendarClock size={17} className="text-green" /> Upcoming payment</h2>
            {data.nextSchedule ? (
              <>
                <p className="text-[28px] font-extrabold text-navy mt-3 leading-none">{money2(data.nextSchedule.amount)}</p>
                <p className="text-[12px] text-muted mt-1">Due {date(data.nextSchedule.dueDate)} · {label(data.nextSchedule.frequency)}</p>
                <dl className="mt-3 space-y-1.5 text-[12px]">
                  <div className="flex justify-between"><dt className="text-muted">Policy</dt><dd className="font-medium">{data.nextSchedule.policyNumber}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Automatic payment</dt><dd className="font-medium">{data.nextSchedule.autopay ? 'On' : 'Off'}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Method</dt><dd className="font-medium">Saved payment method</dd></div>
                </dl>
                <LinkButton to="/portal/payments" className="w-full mt-3" size="sm">Make Payment</LinkButton>
              </>
            ) : <p className="text-[13px] text-muted mt-2">No payment is scheduled. A schedule appears when a policy is active.</p>}
          </Card>
          <Card className="p-5">
            <h2 className="text-[15px] font-extrabold">At a glance</h2>
            <ul className="mt-3 space-y-2.5 text-[12.5px]">
              <li className="flex items-center justify-between"><span className="text-muted inline-flex items-center gap-1.5"><FileText size={14} /> Pending applications</span><span className="font-bold">{c.pendingApplications}</span></li>
              <li className="flex items-center justify-between"><span className="text-muted inline-flex items-center gap-1.5"><ClipboardList size={14} /> Active claims</span><span className="font-bold">{c.openClaims}</span></li>
              <li className="flex items-center justify-between"><span className="text-muted inline-flex items-center gap-1.5"><Users size={14} /> Beneficiaries</span><span className="font-bold">{c.beneficiaries}</span></li>
              <li className="flex items-center justify-between"><span className="text-muted inline-flex items-center gap-1.5"><Wallet size={14} /> Outstanding</span><span className={`font-bold ${c.outstanding ? 'text-warn' : ''}`}>{money2(c.outstanding)}</span></li>
              <li className="flex items-center justify-between"><span className="text-muted inline-flex items-center gap-1.5"><Bell size={14} /> Unread notices</span><span className="font-bold">{c.unread}</span></li>
            </ul>
          </Card>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[15px] font-extrabold">Recent payments</h2>
            <Link to="/portal/payment-history" className="text-[12px] font-semibold text-green-dark">View history</Link>
          </div>
          {data.recentPayments.length === 0 ? <p className="text-[13px] text-muted py-4">No payments recorded yet.</p> : (
            <ul className="divide-y divide-line">
              {data.recentPayments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="text-[12.5px] font-semibold">{p.description || p.policyNumber}</p>
                    <p className="text-[11px] text-muted">{date(p.date)} · {p.reference} · <span className="text-amber-700">simulated</span></p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[12.5px] font-bold">{money2(p.amount)}</p>
                    <StatusBadge status={p.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-[15px] font-extrabold">Recent activity</h2>
            <Link to="/portal/notifications" className="text-[12px] font-semibold text-green-dark">All notifications</Link>
          </div>
          {data.recentNotifications.length === 0 ? <p className="text-[13px] text-muted py-4">Nothing new right now.</p> : (
            <ul className="space-y-2.5">
              {data.recentNotifications.map((n) => (
                <li key={n.id}>
                  <Link to={n.link || '/portal/notifications'} className="flex gap-2.5 rounded-lg p-2 hover:bg-soft">
                    <span className={`mt-1 size-1.5 rounded-full shrink-0 ${n.read ? 'bg-line' : 'bg-green'}`} />
                    <div><p className="text-[12.5px] font-semibold leading-snug">{n.title}</p><p className="text-[11px] text-muted mt-0.5">{date(n.created_at)} · {label(n.category)}</p></div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-5 mt-4">
        <h2 className="text-[15px] font-extrabold mb-3">Quick actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[['View policies', '/portal/policies', ShieldCheck], ['Make a payment', '/portal/payments', CreditCard], ['Beneficiaries', '/portal/beneficiaries', Users],
            ['Documents', '/portal/documents', FolderOpen], ['Submit a claim', '/portal/claims/new', ClipboardList], ['Support', '/portal/support', MessageCircle]].map(([l, to, Icon]) => (
            <Link key={to} to={to} className="rounded-xl border border-line p-3 text-center hover:border-green/60 hover:bg-green-50/40 transition-colors">
              <Icon size={18} className="mx-auto text-navy" />
              <p className="text-[11.5px] font-semibold mt-1.5 leading-tight">{l}</p>
            </Link>
          ))}
        </div>
      </Card>

      <div className="mt-5 flex items-start gap-2 rounded-xl bg-soft p-3.5">
        <Info size={15} className="text-muted mt-0.5 shrink-0" />
        <p className="text-[11px] text-muted leading-relaxed">
          This is a demonstration environment. All policies, payments and claims are fictional and marked as simulated. The issuing insurer is the source of truth for policy status, claims and billing. Payment provider, email, SMS and storage integrations are pending configuration.
        </p>
      </div>
    </div>
  );
}
