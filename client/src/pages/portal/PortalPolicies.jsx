import React, { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ShieldCheck, ArrowLeft, Download, FileText, Users, CreditCard, ChevronRight, Search, RefreshCcw, MessageCircle
} from 'lucide-react';
import {
  Card, PageHeader, Button, LinkButton, StatusBadge, SearchBox, Select, Table, EmptyState, Skeleton, Alert,
  Tabs, Modal, Field, Input, Textarea, Badge, Disclaimer
} from '../../components/ui.jsx';
import { api, money, money2, date, label } from '../../lib/api.js';

export function PortalPolicies() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');

  useEffect(() => {
    const load = async () => {
      try {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (status !== 'all') params.set('status', status);
        setData(await api.get(`/portal/policies?${params}`));
      } catch (e) { setError(e.message); }
    };
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, status]);

  return (
    <div>
      <PageHeader title="My policies" sub="Every policy linked to your account, with its current status and documents." />
      <div className="flex flex-wrap gap-2.5 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search policy number or plan" className="w-full sm:w-72" />
        <div className="w-full sm:w-56"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          {['pending', 'underwriting', 'active', 'grace_period', 'lapsed', 'cancelled', 'matured', 'declined'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select></div>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      {!data ? <Card className="p-6"><Skeleton rows={6} /></Card> : data.policies.length === 0 ? (
        <Card><EmptyState icon={ShieldCheck} title="No policies match this view" action={<LinkButton to="/get-a-quote" size="sm">Request information</LinkButton>}>
          A policy appears here after the insurer issues it and it is linked to your account.
        </EmptyState></Card>
      ) : (
        <div className="space-y-3">
          {data.policies.map((p) => (
            <Card key={p.id} className="p-0 overflow-hidden">
              <div className="p-4 sm:p-5 flex flex-wrap items-start gap-4">
                <span className="size-11 rounded-xl bg-navy-50 text-navy grid place-items-center shrink-0"><ShieldCheck size={20} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[16px] font-extrabold">{p.plan}</h2>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="text-[12.5px] text-muted mt-0.5">Policy {p.policyNumber}</p>
                  <dl className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[['Coverage', money(p.coverageAmount)], ['Premium', `${money(p.premiumAmount)}/${p.paymentFrequency === 'monthly' ? 'mo' : p.paymentFrequency}`], ['Effective', date(p.effectiveDate)], ['Expires', p.expirationDate ? date(p.expirationDate) : 'No end date on record']].map(([k, v]) => (
                      <div key={k}><dt className="text-[10.5px] uppercase tracking-wide text-muted font-semibold">{k}</dt><dd className="text-[13px] font-semibold mt-0.5">{v}</dd></div>
                    ))}
                  </dl>
                  <p className="text-[11px] text-muted mt-2.5">Provider: {p.provider || 'To be confirmed'}</p>
                </div>
                <div className="flex flex-col gap-2 w-full sm:w-auto">
                  <LinkButton to={`/portal/policies/${p.id}`} size="sm">View details <ChevronRight size={14} /></LinkButton>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Disclaimer className="mt-5">Policy status comes from the issuing insurer. Demo records use simulated statuses and are not real insurance contracts.</Disclaimer>
    </div>
  );
}

export function PolicyDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [support, setSupport] = useState(false);
  const [form, setForm] = useState({ subject: '', message: '' });
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api.get(`/portal/policies/${id}`).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]);

  const download = async (doc) => {
    try { await api.download(`/portal/documents/${doc.id}`, `${doc.title}.txt`); }
    catch { setNotice('The document is stored in private storage that is not configured in this demo. The placeholder could not be downloaded.'); }
  };

  const sendRequest = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api.post('/portal/tickets', { category: 'Policy information', subject: form.subject, message: `${form.message}\n\nPolicy: ${data.policy.policyNumber}` });
      setSupport(false); setForm({ subject: '', message: '' });
      setNotice(`Your request ${res.reference} is sent. Policy changes need insurer approval before anything is altered.`);
    } catch (err) { setNotice(err.message); } finally { setBusy(false); }
  };

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Card className="p-6"><Skeleton rows={10} /></Card>;
  const { policy, insured, beneficiaries, payments, schedule, documents, requests, activity, product } = data;
  const pctTotal = beneficiaries.filter((b) => b.type === 'primary').reduce((s, b) => s + b.allocation, 0);

  return (
    <div>
      <button onClick={() => navigate('/portal/policies')} className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted hover:text-navy mb-3"><ArrowLeft size={14} /> All policies</button>
      <PageHeader title={`${policy.plan} policy`} sub={`Policy ${policy.policyNumber} · ${policy.provider || 'Provider to be confirmed'}`}
        actions={<>
          <StatusBadge status={policy.status} />
          <Button variant="outline" size="sm" onClick={() => setSupport(true)}><MessageCircle size={14} /> Contact support</Button>
        </>} />

      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}

      <div className="grid gap-4 lg:grid-cols-4 mb-4">
        {[['Coverage amount', money(policy.coverageAmount)], ['Premium', money2(policy.premiumAmount)], ['Payment frequency', label(policy.paymentFrequency)], ['Next due date', schedule?.next_payment_date ? date(schedule.next_payment_date) : '—']].map(([k, v]) => (
          <Card key={k} className="p-4"><p className="text-[11.5px] text-muted font-semibold">{k}</p><p className="text-[19px] font-extrabold text-navy mt-1">{v}</p></Card>
        ))}
      </div>

      <Card className="p-0 overflow-hidden">
        <Tabs className="px-4" active={tab} onChange={setTab} tabs={[
          { key: 'overview', label: 'Overview' }, { key: 'beneficiaries', label: 'Beneficiaries', count: beneficiaries.length },
          { key: 'payments', label: 'Payments', count: payments.length }, { key: 'documents', label: 'Documents', count: documents.length },
          { key: 'activity', label: 'Activity', count: activity.length }
        ]} />
        <div className="p-5">
          {tab === 'overview' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <h3 className="font-bold text-[14px] mb-2.5">Policy information</h3>
                <dl className="space-y-2 text-[13px]">
                  {[['Policy number', policy.policyNumber], ['Product', policy.plan], ['Insurance provider', policy.provider || 'To be confirmed'],
                    ['Coverage amount', money(policy.coverageAmount)], ['Premium amount', money2(policy.premiumAmount)], ['Payment frequency', label(policy.paymentFrequency)],
                    ['Effective date', date(policy.effectiveDate)], ['Expiration date', policy.expirationDate ? date(policy.expirationDate) : 'No end date on record'],
                    ['Status', label(policy.status)]].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 border-b border-line/60 pb-1.5"><dt className="text-muted">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>
                  ))}
                </dl>
                {product && <p className="text-[11.5px] text-muted mt-3">{product.description}</p>}
              </div>
              <div>
                <h3 className="font-bold text-[14px] mb-2.5">Insured person</h3>
                {insured.length === 0 ? <p className="text-[13px] text-muted">No insured record yet.</p> : insured.map((i) => (
                  <div key={i.id} className="rounded-xl border border-line p-3.5 mb-2">
                    <p className="text-[13px] font-bold">{i.fullName}</p>
                    <p className="text-[12px] text-muted mt-0.5">{i.relationship} · Born {date(i.dateOfBirth)}</p>
                    <p className="text-[11.5px] text-muted">{i.email} {i.phone && `· ${i.phone}`}</p>
                  </div>
                ))}
                <h3 className="font-bold text-[14px] mt-4 mb-2">Actions</h3>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="outline" size="sm" onClick={() => documents[0] && download(documents[0])} disabled={!documents.length}><Download size={14} /> Download policy</Button>
                  <Button variant="outline" size="sm" onClick={() => navigate('/portal/payment-history')}>Payment history</Button>
                  <Button variant="outline" size="sm" onClick={() => setSupport(true)}>Request a change</Button>
                  <Button variant="outline" size="sm" onClick={() => navigate('/portal/beneficiaries')}>Beneficiary update</Button>
                </div>
                <p className="text-[11px] text-muted mt-2.5">Policy changes are requests. Nothing is modified until the insurer approves it.</p>
              </div>
            </div>
          )}

          {tab === 'beneficiaries' && (
            <div>
              {beneficiaries.length === 0 ? <EmptyState icon={Users} title="No beneficiaries recorded" action={<LinkButton to="/portal/beneficiaries" size="sm">Request a designation</LinkButton>} /> : (
                <>
                  <Table rows={beneficiaries} columns={[
                    { key: 'name', header: 'Name', render: (b) => <span className="font-semibold">{b.full_name}</span> },
                    { key: 'rel', header: 'Relationship', render: (b) => b.relationship || '—' },
                    { key: 'type', header: 'Type', render: (b) => <Badge tone={b.type === 'primary' ? 'green' : 'gray'}>{label(b.type)}</Badge> },
                    { key: 'alloc', header: 'Allocation', align: 'right', render: (b) => `${b.allocation}%` },
                    { key: 'date', header: 'Designated', render: (b) => date(b.designation_date) },
                    { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> }
                  ]} />
                  <p className={`text-[12px] mt-3 ${pctTotal === 100 ? 'text-green-dark' : 'text-warn'}`}>Primary allocations total {pctTotal}%. {pctTotal !== 100 && 'The insurer requires 100% before a change can take effect.'}</p>
                </>
              )}
              {requests.length > 0 && (
                <div className="mt-5">
                  <h3 className="font-bold text-[14px] mb-2">Change requests</h3>
                  {requests.map((r) => (
                    <div key={r.id} className="rounded-xl border border-line p-3 mb-2 flex flex-wrap items-center gap-2 justify-between">
                      <div><p className="text-[12.5px] font-semibold">{label(r.change_type)} · {r.reference}</p><p className="text-[11.5px] text-muted">{r.details}</p></div>
                      <StatusBadge status={r.status} />
                    </div>
                  ))}
                </div>
              )}
              <LinkButton to="/portal/beneficiaries" variant="outline" size="sm" className="mt-3">Manage beneficiaries</LinkButton>
            </div>
          )}

          {tab === 'payments' && (
            <div>
              <Table rows={payments} empty="No payments on this policy yet." columns={[
                { key: 'date', header: 'Date', render: (p) => date(p.paid_at || p.created_at) },
                { key: 'ref', header: 'Reference', render: (p) => <span className="font-mono text-[11.5px]">{p.reference}</span> },
                { key: 'desc', header: 'Description', render: (p) => p.description },
                { key: 'amount', header: 'Amount', align: 'right', render: (p) => money2(p.amount) },
                { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
                { key: 'receipt', header: '', align: 'right', render: (p) => <button onClick={() => api.download(`/portal/payments/${p.id}/receipt`, `receipt-${p.reference}.txt`)} className="text-[12px] font-semibold text-green-dark hover:underline">Receipt</button> }
              ]} />
              <LinkButton to="/portal/payments" size="sm" className="mt-3">Make a payment</LinkButton>
            </div>
          )}

          {tab === 'documents' && (
            <div>
              {documents.length === 0 ? <EmptyState icon={FileText} title="No documents yet" /> : (
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {documents.map((d) => (
                    <div key={d.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                      <span className="size-9 rounded-lg bg-red-50 text-danger grid place-items-center shrink-0"><FileText size={16} /></span>
                      <div className="min-w-0 flex-1"><p className="text-[12.5px] font-semibold truncate">{d.title}</p><p className="text-[11px] text-muted">{d.category} · {date(d.uploaded_at)}</p></div>
                      <button onClick={() => download(d)} className="p-1.5 rounded-lg hover:bg-soft" aria-label={`Download ${d.title}`}><Download size={15} /></button>
                    </div>
                  ))}
                </div>
              )}
              <LinkButton to="/portal/documents" variant="outline" size="sm" className="mt-3">Open document centre</LinkButton>
            </div>
          )}

          {tab === 'activity' && (
            <ol className="space-y-3">
              {activity.length === 0 ? <EmptyState title="No activity recorded" /> : activity.map((a, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-1 size-2 rounded-full bg-green shrink-0" />
                  <div><p className="text-[13px]">{a.text}</p><p className="text-[11px] text-muted">{date(a.date, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</p></div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </Card>

      <Modal open={support} onClose={() => setSupport(false)} title="Send a policy request"
        footer={<><Button variant="ghost" onClick={() => setSupport(false)}>Cancel</Button><Button onClick={sendRequest} loading={busy} form="policy-form" type="submit">Send request</Button></>}>
        <form id="policy-form" onSubmit={sendRequest} className="space-y-3">
          <p className="text-[12.5px] text-muted">Tell us what you would like to change or ask about policy {policy.policyNumber}. The insurer must approve any change to legally binding policy information.</p>
          <Field label="Subject" required><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="For example: update my mailing address" required /></Field>
          <Field label="Message" required><Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required /></Field>
        </form>
      </Modal>
      <Disclaimer className="mt-5">Demo policy record. Not a real insurance contract. Status is simulated until an insurer integration is connected.</Disclaimer>
    </div>
  );
}

export function PortalApplications() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/portal/applications').then(setData).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="My applications" sub="Track every coverage request you sent to us." actions={<LinkButton to="/get-a-quote" size="sm">New request</LinkButton>} />
      {error && <Alert tone="danger">{error}</Alert>}
      {!data ? <Card className="p-6"><Skeleton rows={5} /></Card> : data.applications.length === 0 ? (
        <Card><EmptyState icon={FileText} title="No applications yet" action={<LinkButton to="/get-a-quote" size="sm">Request information</LinkButton>}>When you send a request or apply, it appears here with its status.</EmptyState></Card>
      ) : (
        <div className="space-y-3">
          {data.applications.map((a) => (
            <Card key={a.id} className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="size-9 rounded-lg bg-navy-50 text-navy grid place-items-center"><FileText size={16} /></span>
                <div className="flex-1 min-w-0">
                  <p className="text-[13.5px] font-bold">{a.plan || 'Plan'} · {a.reference}</p>
                  <p className="text-[11.5px] text-muted">Requested {money(a.coverageAmount)} · Submitted {date(a.submittedAt)} · Updated {date(a.updatedAt)}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
              <div className="mt-3 rounded-lg bg-soft px-3 py-2 text-[11.5px] text-muted">
                Internal review progress is shown here. The insurer’s official underwriting decision is recorded separately and appears when available.
                {a.insurerDecision && <span className="block mt-1 font-semibold text-navy">Insurer decision: {a.insurerDecision}</span>}
              </div>
            </Card>
          ))}
        </div>
      )}
      <Disclaimer className="mt-5">Submitting an application does not guarantee approval.</Disclaimer>
    </div>
  );
}
