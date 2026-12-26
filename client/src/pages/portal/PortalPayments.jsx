import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CreditCard, Wallet, Download, AlertTriangle, Landmark
} from 'lucide-react';
import {
  Card, PageHeader, Button, LinkButton, StatusBadge, Select, Input, Alert,
  Table, Pagination, SearchBox, EmptyState, Skeleton, Badge, Disclaimer
} from '../../components/ui.jsx';
import { api, money, money2, date, label } from '../../lib/api.js';

export function PortalPayments() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState(null);

  const load = () => api.get('/portal/payments').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  useEffect(() => {
    const sessionId = params.get('session_id');
    if (params.get('canceled') === '1') { setNotice('Payment cancelled. No charge was made.'); setParams({}, { replace: true }); return; }
    if (params.get('paid') === '1' && sessionId) {
      api.post('/billing/premium-confirm', { sessionId })
        .then((r) => { setNotice(r.message); load(); })
        .catch((e) => setError(e.message))
        .finally(() => setParams({}, { replace: true }));
    }
  }, []);

  const pay = async (due) => {
    setBusyId(due.policy_id); setError(''); setNotice('');
    try {
      const res = await api.post('/billing/premium-checkout', { policyId: due.policy_id });
      if (res.url) window.location.href = res.url;
      else setError('Could not start checkout. Please try again.');
    } catch (e) { setError(e.message); setBusyId(null); }
  };

  if (!data) return <Card className="p-6"><Skeleton rows={8} /></Card>;

  return (
    <div>
      <PageHeader title="Payments" sub="Your monthly premiums. Payments are processed securely by Stripe." />

      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-3 mb-4">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold">Premium schedule</h2>
            <Link to="/portal/payment-history" className="text-[12px] font-semibold text-green-dark">Payment history</Link>
          </div>
          {data.due.length === 0 ? <p className="text-[13px] text-muted mt-3">No active premium schedule.</p> : (
            <div className="mt-3 space-y-2.5">
              {data.due.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3.5">
                  <span className="size-9 rounded-lg bg-navy-50 text-navy grid place-items-center"><Wallet size={16} /></span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-bold">{d.plan} · {d.policy_number}</p>
                    <p className="text-[11.5px] text-muted">Due {date(d.next_payment_date)} · {money2(d.amount)} · {label(d.frequency)}</p>
                  </div>
                  <Badge tone={d.autopay ? 'green' : 'gray'}>{d.autopay ? 'Auto-pay on' : 'Auto-pay off'}</Badge>
                  <Button size="sm" variant="outline" loading={busyId === d.policy_id} onClick={() => pay(d)}><CreditCard size={14} /> Pay {money2(d.amount)}</Button>
                </div>
              ))}
            </div>
          )}
          <p className="text-[11.5px] text-muted mt-3">You will be taken to Stripe's secure checkout page to pay. Your receipt appears here as soon as Stripe confirms the payment.</p>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14px] font-extrabold">Account summary</h2>
            <dl className="mt-3 space-y-2 text-[12.5px]">
              <div className="flex justify-between"><dt className="text-muted">Outstanding</dt><dd className={`font-bold ${data.outstanding ? 'text-warn' : 'text-green-dark'}`}>{money2(data.outstanding)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Last payment</dt><dd className="font-semibold">{data.lastPayment ? `${money2(data.lastPayment.amount)}` : '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Last paid on</dt><dd className="font-semibold">{data.lastPayment ? date(data.lastPayment.date) : '—'}</dd></div>
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="text-[14px] font-extrabold">Payment status</h2>
            <p className="text-[12px] text-muted mt-1.5">{data.failedPayments.length ? `${data.failedPayments.length} recent failed attempt(s).` : 'No failed payments recently.'}</p>
            {data.gracePeriodPolicies.length > 0 && (
              <p className="text-[11.5px] text-warn mt-2 inline-flex items-start gap-1.5"><AlertTriangle size={13} className="mt-0.5 shrink-0" /> In grace period: {data.gracePeriodPolicies.join(', ')}</p>
            )}
            <LinkButton to="/portal/payment-history" variant="outline" size="sm" className="w-full mt-3">View payment history</LinkButton>
          </Card>
        </div>
      </div>

      <Card className="p-5">
        <h2 className="text-[15px] font-extrabold mb-1">Payment methods</h2>
        <p className="text-[12.5px] text-muted">Your card details are entered on Stripe Checkout each time you pay. Full card numbers are never stored on Vital Care Health servers.</p>
        {data.methods.length > 0 && (
          <div className="mt-3 grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {data.methods.map((m) => (
              <div key={m.id} className="rounded-xl border border-line p-3.5 flex items-center gap-3">
                <span className="size-8 rounded-lg bg-navy-50 text-navy grid place-items-center">{m.methodType === 'ach' ? <Landmark size={15} /> : <CreditCard size={15} />}</span>
                <div className="min-w-0 flex-1"><p className="text-[12.5px] font-semibold">{m.brand} •••• {m.last4}</p><p className="text-[11px] text-muted">{m.methodType === 'ach' ? 'Bank account (ACH)' : 'Card'}{m.expMonth ? ` · exp ${m.expMonth}/${m.expYear}` : ''}</p></div>
                {m.isDefault && <Badge tone="green">Default</Badge>}
              </div>
            ))}
          </div>
        )}
        <Link to="/portal/payment-methods" className="mt-3 inline-block text-[12px] font-semibold text-green-dark">Manage automatic payments</Link>
      </Card>

      <Disclaimer className="mt-4">Payments are verified by Stripe on the server before they appear as paid. Policy status changes only after payment is confirmed.</Disclaimer>
    </div>
  );
}

export function PortalPaymentHistory() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ total: 0, page: 1, pageSize: 10, policies: [] });
  const [filters, setFilters] = useState({ q: '', status: 'all', policyId: '', from: '', to: '' });
  const [loading, setLoading] = useState(true);

  const load = async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page, pageSize: 10 });
      if (filters.q) params.set('q', filters.q);
      if (filters.status !== 'all') params.set('status', filters.status);
      if (filters.policyId) params.set('policyId', filters.policyId);
      if (filters.from) params.set('from', filters.from);
      if (filters.to) params.set('to', filters.to);
      const d = await api.get(`/portal/payments/history?${params}`);
      setRows(d.payments); setMeta({ total: d.total, page: d.page, pageSize: d.pageSize, policies: d.policies });
    } catch { /* handled by empty view */ } finally { setLoading(false); }
  };

  useEffect(() => { const t = setTimeout(() => load(1), filters.q ? 250 : 0); return () => clearTimeout(t); }, [filters]);

  const statement = () => {
    const lines = ['VITAL CARE HEALTH — PREMIUM PAYMENT STATEMENT', `Generated ${new Date().toISOString()}`, '',
      ...rows.map((p) => `${date(p.paid_at || p.created_at)} | ${p.reference} | ${p.policy_number || ''} | $${Number(p.amount).toFixed(2)} | ${p.status}`)];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'payment-statement.txt'; a.click();
  };

  return (
    <div>
      <PageHeader title="Payment history" sub="Every premium transaction on your account." actions={<Button variant="outline" size="sm" onClick={statement}><Download size={14} /> Statement</Button>} />
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5 mb-4">
        <SearchBox value={filters.q} onChange={(q) => setFilters({ ...filters, q })} placeholder="Search reference" />
        <Select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} aria-label="Payment status">
          <option value="all">All statuses</option>{['succeeded', 'pending', 'failed', 'refunded', 'reversed'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select>
        <Select value={filters.policyId} onChange={(e) => setFilters({ ...filters, policyId: e.target.value })} aria-label="Policy">
          <option value="">All policies</option>{meta.policies.map((p) => <option key={p.id} value={p.id}>{p.policy_number}</option>)}
        </Select>
        <Input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} aria-label="From date" />
        <Input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} aria-label="To date" />
      </div>
      <Card className="p-4">
        {loading ? <Skeleton rows={6} /> : rows.length === 0 ? <EmptyState icon={Wallet} title="No transactions match" /> : (
          <>
            <Table rows={rows} columns={[
              { key: 'date', header: 'Date', render: (p) => date(p.paid_at || p.created_at) },
              { key: 'ref', header: 'Reference', render: (p) => <span className="font-mono text-[11.5px]">{p.reference}</span> },
              { key: 'policy', header: 'Policy', render: (p) => p.policy_number || '—' },
              { key: 'desc', header: 'Description', render: (p) => <span className="text-[12.5px]">{p.description}</span> },
              { key: 'method', header: 'Method', render: (p) => <span className="text-[12px] text-muted">{p.method_label}</span> },
              { key: 'amount', header: 'Amount', align: 'right', render: (p) => <span className="font-semibold">{money2(p.amount)}</span> },
              { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
              { key: 'act', header: '', align: 'right', render: (p) => <button onClick={() => api.download(`/portal/payments/${p.id}/receipt`, `receipt-${p.reference}.txt`)} className="text-[12px] font-semibold text-green-dark hover:underline inline-flex items-center gap-1"><Download size={13} /> Receipt</button> }
            ]} />
            <Pagination page={meta.page} pageSize={meta.pageSize} total={meta.total} onPage={load} />
          </>
        )}
      </Card>
    </div>
  );
}

export function PortalPaymentMethods() {
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = () => api.get('/portal/payment-methods').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const toggleAuto = async (m, autopay) => {
    try { await api.patch(`/portal/payment-methods/${m.id}`, { autopay }); setNotice('Payment setting saved.'); load(); }
    catch (e) { setError(e.message); }
  };

  if (!data) return <Card className="p-6"><Skeleton rows={5} /></Card>;

  return (
    <div>
      <PageHeader title="Payment methods" sub="Cards are entered securely on Stripe Checkout during payment." />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      <Alert tone="info" className="mb-4" title="Secure card payments">{data.notice}</Alert>
      {data.methods.length === 0 ? (
        <Card><EmptyState icon={CreditCard} title="No saved cards">
          Add a card securely when you pay your monthly premium on the <Link to="/portal/payments" className="font-semibold text-green-dark underline">Payments page</Link>.
        </EmptyState></Card>
      ) : (
        <div className="grid sm:grid-cols-2 gap-3">
          {data.methods.map((m) => (
            <Card key={m.id} className="p-4">
              <div className="flex items-start gap-3">
                <span className="size-9 rounded-lg bg-navy-50 text-navy grid place-items-center"><CreditCard size={16} /></span>
                <div className="flex-1">
                  <p className="font-semibold text-[13.5px]">{m.brand} •••• {m.last4}</p>
                  <p className="text-[11.5px] text-muted">{m.methodType === 'ach' ? 'Bank account (ACH)' : 'Card'}{m.expMonth ? ` · expires ${m.expMonth}/${m.expYear}` : ''}</p>
                  {m.isDefault && <Badge tone="green">Default</Badge>}
                </div>
                <Button size="sm" variant="outline" onClick={() => toggleAuto(m, !m.autopay)}>{m.autopay ? 'Turn off auto-pay' : 'Turn on auto-pay'}</Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
