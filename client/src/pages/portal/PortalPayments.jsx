import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard, Wallet, Download, Plus, CheckCircle2, AlertTriangle, ShieldCheck, Trash2, Star, RefreshCcw, Landmark
} from 'lucide-react';
import {
  Card, PageHeader, Button, LinkButton, StatusBadge, Select, Field, Input, Checkbox, Modal, Alert,
  Table, Pagination, SearchBox, EmptyState, Skeleton, Badge, Disclaimer, Tabs
} from '../../components/ui.jsx';
import { api, money, money2, date, label } from '../../lib/api.js';

export function PortalPayments() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState(null);
  const [form, setForm] = useState({ policyId: '', methodId: '', amount: '', authorize: false });
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');

  const load = () => api.get('/portal/payments').then((d) => {
    setData(d);
    setForm((f) => ({
      ...f,
      policyId: f.policyId || d.due[0]?.policy_id || '',
      methodId: f.methodId || d.methods.find((m) => m.isDefault)?.id || d.methods[0]?.id || '',
      amount: f.amount || d.due[0]?.amount || ''
    }));
  }).catch((e) => setError(e.message));

  useEffect(() => { load(); }, []);

  const selectedDue = data?.due.find((d) => String(d.policy_id) === String(form.policyId));

  const pay = async (e) => {
    e.preventDefault();
    if (!form.policyId) return setFormError('Choose a policy.');
    if (!form.methodId) return setFormError('Choose a payment method.');
    if (!form.authorize) return setFormError('Confirm the payment authorization.');
    setBusy(true); setFormError('');
    try {
      const res = await api.post('/portal/payments', { policyId: Number(form.policyId), methodId: Number(form.methodId), amount: Number(form.amount) });
      setResult(res); setOpen(false); load();
    } catch (err) { setFormError(err.message); } finally { setBusy(false); }
  };

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Card className="p-6"><Skeleton rows={8} /></Card>;

  return (
    <div>
      <PageHeader title="Payments" sub="Premium payments for your policies. Premiums are separate from any membership fee." actions={<Button onClick={() => setOpen(true)}><CreditCard size={15} /> Make a Payment</Button>} />

      <Alert tone="warn" className="mb-4" title="Simulated payment gateway">
        {data.providerNotice} Do not enter real card or bank details.
      </Alert>

      {result && (
        <Alert tone={result.ok ? 'success' : 'danger'} className="mb-4" title={result.ok ? `Payment recorded · ${result.reference}` : 'Payment failed'}>
          {result.message} {result.ok && <button className="font-semibold underline ml-1" onClick={() => api.download(`/portal/payments/${result.id || ''}/receipt`, `receipt-${result.reference}.txt`)}>Download receipt</button>}
          {result.simulated && <span className="block text-[11px] mt-1">This was a simulated test transaction. No money moved.</span>}
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-3 mb-4">
        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[15px] font-extrabold">Premium schedule</h2>
            <Link to="/portal/payment-methods" className="text-[12px] font-semibold text-green-dark">Manage methods</Link>
          </div>
          {data.due.length === 0 ? <p className="text-[13px] text-muted mt-3">No active premium schedule. A schedule appears when a policy is active.</p> : (
            <div className="mt-3 space-y-2.5">
              {data.due.map((d) => (
                <div key={d.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3.5">
                  <span className="size-9 rounded-lg bg-navy-50 text-navy grid place-items-center"><Wallet size={16} /></span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-bold">{d.plan} · {d.policy_number}</p>
                    <p className="text-[11.5px] text-muted">Due {date(d.next_payment_date)} · {money2(d.amount)} · {label(d.frequency)}</p>
                  </div>
                  <Badge tone={d.autopay ? 'green' : 'gray'}>{d.autopay ? 'Auto-pay on' : 'Auto-pay off'}</Badge>
                  <Button size="sm" variant="outline" onClick={() => { setForm((f) => ({ ...f, policyId: d.policy_id, amount: d.amount })); setOpen(true); }}>Pay</Button>
                </div>
              ))}
            </div>
          )}
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14px] font-extrabold">Account summary</h2>
            <dl className="mt-3 space-y-2 text-[12.5px]">
              <div className="flex justify-between"><dt className="text-muted">Outstanding</dt><dd className={`font-bold ${data.outstanding ? 'text-warn' : 'text-green-dark'}`}>{money2(data.outstanding)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Last payment</dt><dd className="font-semibold">{data.lastPayment ? `${money2(data.lastPayment.amount)}` : '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Last paid on</dt><dd className="font-semibold">{data.lastPayment ? date(data.lastPayment.date) : '—'}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Saved methods</dt><dd className="font-semibold">{data.methods.length}</dd></div>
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
        <h2 className="text-[15px] font-extrabold mb-3">Saved payment methods</h2>
        {data.methods.length === 0 ? <EmptyState icon={CreditCard} title="No payment methods" action={<LinkButton to="/portal/payment-methods" size="sm">Add a method</LinkButton>} /> : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {data.methods.map((m) => (
              <div key={m.id} className="rounded-xl border border-line p-3.5 flex items-center gap-3">
                <span className="size-8 rounded-lg bg-navy-50 text-navy grid place-items-center">{m.methodType === 'ach' ? <Landmark size={15} /> : <CreditCard size={15} />}</span>
                <div className="min-w-0 flex-1"><p className="text-[12.5px] font-semibold">{m.brand} •••• {m.last4}</p><p className="text-[11px] text-muted">{m.methodType === 'ach' ? 'Bank account (ACH)' : 'Card'} · exp {m.expMonth}/{m.expYear}</p></div>
                {m.isDefault && <Badge tone="green">Default</Badge>}
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-muted mt-3">Only a token, brand and last four digits are stored. Raw card numbers and CVVs are never collected.</p>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Make a premium payment"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button form="pay-form" type="submit" loading={busy}>Confirm Payment</Button></>}>
        <form id="pay-form" onSubmit={pay} className="space-y-3.5">
          <Alert tone="info" title="Demo gateway">This environment uses a simulated gateway. No card is charged. Use a saved method ending 0002 to test a failed payment.</Alert>
          <Field label="Policy" required>
            <Select value={form.policyId} onChange={(e) => { const d = data.due.find((x) => String(x.policy_id) === e.target.value); setForm({ ...form, policyId: e.target.value, amount: d?.amount || form.amount }); }}>
              {data.due.length === 0 && <option value="">No policy with an active schedule</option>}
              {data.due.map((d) => <option key={d.id} value={d.policy_id}>{d.plan} · {d.policy_number}</option>)}
            </Select>
          </Field>
          <Field label="Amount (USD)" required hint={selectedDue ? `Scheduled amount: ${money2(selectedDue.amount)}` : undefined}>
            <Input type="number" min="1" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
          </Field>
          <Field label="Payment method" required>
            <Select value={form.methodId} onChange={(e) => setForm({ ...form, methodId: e.target.value })}>
              <option value="">Choose a method</option>
              {data.methods.map((m) => <option key={m.id} value={m.id}>{m.brand} •••• {m.last4} ({m.methodType === 'ach' ? 'ACH' : 'Card'}){m.isDefault ? ' — default' : ''}</option>)}
            </Select>
          </Field>
          {selectedDue && (
            <div className="rounded-xl bg-soft p-3 text-[12px]">
              <div className="flex justify-between"><span className="text-muted">Due date</span><span className="font-semibold">{date(selectedDue.next_payment_date)}</span></div>
              <div className="flex justify-between mt-1"><span className="text-muted">Policy</span><span className="font-semibold">{selectedDue.policy_number}</span></div>
              <div className="flex justify-between mt-1"><span className="text-muted">Method</span><span className="font-semibold">{data.methods.find((m) => String(m.id) === String(form.methodId))?.brand || '—'}</span></div>
            </div>
          )}
          <Checkbox checked={form.authorize} onChange={(e) => setForm({ ...form, authorize: e.target.checked })}
            label="I authorize this premium payment. I understand this is a simulated transaction and that no coverage status changes until the payment is verified and the insurer confirms it." />
          {formError && <Alert tone="danger">{formError}</Alert>}
        </form>
      </Modal>

      <p className="mt-4 text-[11px] text-muted">Payments are verified on the server. Policy status is never changed because a front-end screen shows success. Grace-period rules come from the actual insurance contract.</p>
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
    const lines = ['VITAL CARE HEALTH — PREMIUM PAYMENT STATEMENT (DEMO)', `Generated ${new Date().toISOString()}`, '',
      ...rows.map((p) => `${date(p.paid_at || p.created_at)} | ${p.reference} | ${p.policy_number || ''} | $${Number(p.amount).toFixed(2)} | ${p.status}`)];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'payment-statement-demo.txt'; a.click();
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
      <Disclaimer className="mt-4">All transactions shown are simulated demo records. Receipts are labelled as demo documents.</Disclaimer>
    </div>
  );
}

export function PortalPaymentMethods() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ brand: 'Visa', last4: '', methodType: 'card', expMonth: 12, expYear: 2029, makeDefault: false });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/portal/payment-methods').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(form.last4)) { setError('Enter the last four digits only.'); return; }
    setBusy(true); setError('');
    try { await api.post('/portal/payment-methods', form); setOpen(false); setForm({ ...form, last4: '' }); setNotice('Payment method saved as a token. Raw details are not stored.'); load(); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const toggleAuto = async (m, autopay) => { await api.patch(`/portal/payment-methods/${m.id}`, { autopay }); load(); };

  if (!data) return <Card className="p-6"><Skeleton rows={5} /></Card>;

  return (
    <div>
      <PageHeader title="Payment methods" sub="Saved methods for premium payments. Card and bank details are tokenised." actions={<Button onClick={() => setOpen(true)}><Plus size={15} /> Add method</Button>} />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      <Alert tone="info" className="mb-4" title="Provider pending configuration">{data.notice}</Alert>
      {data.methods.length === 0 ? <Card><EmptyState icon={CreditCard} title="No saved methods" action={<Button size="sm" onClick={() => setOpen(true)}>Add a method</Button>} /></Card> : (
        <div className="grid sm:grid-cols-2 gap-3">
          {data.methods.map((m) => (
            <Card key={m.id} className="p-4">
              <div className="flex items-start gap-3">
                <span className="size-10 rounded-xl bg-navy-50 text-navy grid place-items-center">{m.methodType === 'ach' ? <Landmark size={18} /> : <CreditCard size={18} />}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-[14px] font-bold">{m.brand} •••• {m.last4}</p>
                    {m.isDefault && <Badge tone="green">Default</Badge>}
                  </div>
                  <p className="text-[12px] text-muted">{m.methodType === 'ach' ? 'Bank account (ACH)' : 'Card'} · expires {m.expMonth}/{m.expYear} · token {m.provider}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2 items-center border-t border-line pt-3">
                <Checkbox label="Automatic payments" checked={m.autopay} onChange={(e) => toggleAuto(m, e.target.checked)} />
                {!m.isDefault && <Button size="sm" variant="ghost" onClick={async () => { await api.patch(`/portal/payment-methods/${m.id}`, { makeDefault: true }); load(); }}><Star size={13} /> Set default</Button>}
                <button onClick={async () => { try { await api.del(`/portal/payment-methods/${m.id}`); load(); } catch (e) { setError(e.message); } }}
                  className="ml-auto text-[12px] font-semibold text-danger hover:underline inline-flex items-center gap-1" aria-label={`Remove method ending ${m.last4}`}><Trash2 size={13} /> Remove</button>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Card className="p-5 mt-4">
        <h2 className="text-[14px] font-extrabold flex items-center gap-2"><RefreshCcw size={16} className="text-green" /> Automatic payments</h2>
        <p className="text-[12.5px] text-muted mt-1.5 leading-relaxed">When automatic payments are on, the system schedules a premium attempt before each due date, records the verified result, and retries a failed payment only after you or an administrator acts. A failed payment never cancels coverage automatically.</p>
        <p className="text-[11.5px] text-muted mt-2">Recurring billing requires a configured payment provider. In this demo, schedules and preferences are stored but no charge is made.</p>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Add a payment method"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button form="pm-form" type="submit" loading={busy}>Save method</Button></>}>
        <form id="pm-form" onSubmit={add} className="space-y-3.5">
          <Alert tone="info">Enter test details only. Raw card numbers, CVVs and bank credentials must never be stored in this application.</Alert>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Brand / bank name" required><Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></Field>
            <Field label="Method type"><Select value={form.methodType} onChange={(e) => setForm({ ...form, methodType: e.target.value })}><option value="card">Card</option><option value="ach">Bank account (ACH)</option></Select></Field>
          </div>
          <Field label="Last four digits" required hint="Use 0002 to test a declined payment.">
            <Input value={form.last4} onChange={(e) => setForm({ ...form, last4: e.target.value.replace(/\D/g, '').slice(0, 4) })} inputMode="numeric" maxLength={4} placeholder="4242" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Expiry month"><Select value={form.expMonth} onChange={(e) => setForm({ ...form, expMonth: Number(e.target.value) })}>{Array.from({ length: 12 }).map((_, i) => <option key={i} value={i + 1}>{String(i + 1).padStart(2, '0')}</option>)}</Select></Field>
            <Field label="Expiry year"><Select value={form.expYear} onChange={(e) => setForm({ ...form, expYear: Number(e.target.value) })}>{[2027, 2028, 2029, 2030, 2031].map((y) => <option key={y}>{y}</option>)}</Select></Field>
          </div>
          <Checkbox label="Make this my default method" checked={form.makeDefault} onChange={(e) => setForm({ ...form, makeDefault: e.target.checked })} />
        </form>
      </Modal>
    </div>
  );
}
