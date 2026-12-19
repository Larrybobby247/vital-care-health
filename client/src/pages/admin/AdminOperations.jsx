import React, { useEffect, useState } from 'react';
import {
  ClipboardCheck, ShieldCheck, ClipboardList, Handshake, Filter, CheckCircle2
} from 'lucide-react';
import {
  Card, PageHeader, SearchBox, Select, Table, StatusBadge, Badge, Skeleton, Alert, Button, Field,
  Textarea, Modal, EmptyState, LinkButton, Disclaimer
} from '../../components/ui.jsx';
import { api, money, money2, date, dateTime, label } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

const APP_STATUS = ['draft', 'submitted', 'awaiting_information', 'underwriting', 'approved', 'declined', 'withdrawn'];
const POLICY_STATUS = ['pending', 'underwriting', 'active', 'grace_period', 'lapsed', 'cancelled', 'matured', 'declined'];
const CLAIM_STATUS = ['submitted', 'under_review', 'documents_required', 'processing', 'approved', 'payment_processing', 'paid', 'denied'];

export function AdminApplications() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [active, setActive] = useState(null);
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState({ status: '', assignedStaffId: '', internalNotes: '', insurerDecision: '' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { can } = useAuth();

  const load = () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status !== 'all') params.set('status', status);
    api.get(`/admin/applications?${params}`).then(setData).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, [q, status]);
  useEffect(() => { api.get('/admin/staff').then((d) => setStaff(d.staff)).catch(() => {}); }, []);

  const open = (a) => {
    setActive(a);
    setForm({ status: a.status, assignedStaffId: a.assigned_staff_id || '', internalNotes: a.internal_notes || '', insurerDecision: '' });
    setNotice('');
  };
  const save = async () => {
    try {
      const r = await api.patch(`/admin/applications/${active.id}`, { status: form.status, assignedStaffId: form.assignedStaffId || null, internalNotes: form.internalNotes, insurerDecision: form.insurerDecision || undefined });
      setNotice(r.message + (r.note ? ` ${r.note}` : '')); load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Applications" sub="Review requests, assign staff, and record insurer decisions separately from internal review." />
      <div className="flex flex-wrap gap-2.5 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search reference or customer" className="w-full sm:w-72" />
        <div className="w-full sm:w-56"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">All statuses</option>{APP_STATUS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select></div>
      </div>
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Card className="p-4">
        {!data ? <Skeleton rows={7} /> : data.applications.length === 0 ? <EmptyState icon={ClipboardCheck} title="No applications match" /> : (
          <Table rows={data.applications} onRowClick={open} columns={[
            { key: 'ref', header: 'Reference', render: (a) => <span className="font-mono text-[11.5px]">{a.reference}</span> },
            { key: 'cust', header: 'Customer', render: (a) => <div><p className="font-semibold text-[12.5px]">{a.first_name} {a.last_name}</p><p className="text-[11px] text-muted">{a.email}</p></div> },
            { key: 'plan', header: 'Plan' }, { key: 'cov', header: 'Coverage', align: 'right', render: (a) => money(a.coverage_amount) },
            { key: 'status', header: 'Status', render: (a) => <StatusBadge status={a.status} /> },
            { key: 'sub', header: 'Submitted', render: (a) => date(a.submitted_at) }
          ]} />
        )}
      </Card>
      <p className="text-[11px] text-muted mt-3">Internal review status does not replace the insurer’s official underwriting decision. The decision field records what the insurer told us.</p>

      <Modal open={!!active} onClose={() => setActive(null)} title={active ? `Application ${active.reference}` : ''} wide
        footer={<><Button variant="ghost" onClick={() => setActive(null)}>Close</Button><Button onClick={save} disabled={!can('applications.write')}>Save changes</Button></>}>
        {active && (
          <div className="space-y-4">
            {notice && <Alert tone="success">{notice}</Alert>}
            <dl className="grid sm:grid-cols-2 gap-2 text-[12.5px]">
              {[['Customer', `${active.first_name} ${active.last_name}`], ['Email', active.email], ['Plan', active.plan], ['Coverage requested', money(active.coverage_amount)], ['Submitted', date(active.submitted_at)], ['Last updated', date(active.updated_at)]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-soft px-3 py-2"><dt className="text-[10px] uppercase font-bold text-muted">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Internal review status"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} disabled={!can('applications.write')}>
                {APP_STATUS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </Select></Field>
              <Field label="Assigned staff"><Select value={form.assignedStaffId} onChange={(e) => setForm({ ...form, assignedStaffId: e.target.value })} disabled={!can('applications.write')}>
                <option value="">Unassigned</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.first_name} {s.last_name} ({label(s.role)})</option>)}
              </Select></Field>
            </div>
            <Field label="Internal notes (not shown to the customer)"><Textarea value={form.internalNotes} onChange={(e) => setForm({ ...form, internalNotes: e.target.value })} disabled={!can('applications.write')} /></Field>
            <Field label="Record insurer decision (manual)" hint="No carrier API is connected. This records what the insurer has told us.">
              <Select value={form.insurerDecision} onChange={(e) => setForm({ ...form, insurerDecision: e.target.value })} disabled={!can('applications.write')}>
                <option value="">No decision recorded</option><option value="approved">Approved by insurer</option><option value="declined">Declined by insurer</option><option value="more_information">More information requested</option><option value="different_terms">Approved with different terms</option>
              </Select>
            </Field>
            <p className="text-[11px] text-muted">Saving sends a notification to the customer. Decisions recorded here are simulated demo data.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminPolicies() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [active, setActive] = useState(null);
  const [newStatus, setNewStatus] = useState('');
  const [note, setNote] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { can } = useAuth();

  const load = () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status !== 'all') params.set('status', status);
    api.get(`/admin/policies?${params}`).then(setData).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, [q, status]);

  const save = async () => {
    try {
      const r = await api.patch(`/admin/policies/${active.id}`, { status: newStatus || undefined, note });
      setNotice(r.message); setActive(null); setNote(''); load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Policies" sub="Policy records linked to customers. The insurer remains the source of truth for status." />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <div className="flex flex-wrap gap-2.5 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search policy number or customer" className="w-full sm:w-72" />
        <div className="w-full sm:w-56"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">All statuses</option>{POLICY_STATUS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select></div>
      </div>
      <Card className="p-4">
        {!data ? <Skeleton rows={7} /> : data.policies.length === 0 ? <EmptyState icon={ShieldCheck} title="No policies match" /> : (
          <Table rows={data.policies} onRowClick={(p) => { setActive(p); setNewStatus(p.status); }} columns={[
            { key: 'num', header: 'Policy', render: (p) => <span className="font-mono text-[11.5px]">{p.policy_number}</span> },
            { key: 'cust', header: 'Customer', render: (p) => <div><p className="font-semibold text-[12.5px]">{p.first_name} {p.last_name}</p><p className="text-[11px] text-muted">{p.email}</p></div> },
            { key: 'plan', header: 'Plan' }, { key: 'cov', header: 'Coverage', align: 'right', render: (p) => money(p.coverage_amount) },
            { key: 'prem', header: 'Premium', align: 'right', render: (p) => money2(p.premium_amount) },
            { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
            { key: 'eff', header: 'Effective', render: (p) => date(p.effective_date) }
          ]} />
        )}
      </Card>

      <Modal open={!!active} onClose={() => setActive(null)} title={active ? `Policy ${active.policy_number}` : ''}
        footer={<><Button variant="ghost" onClick={() => setActive(null)}>Close</Button><Button onClick={save} disabled={!can('policies.write')}>Save</Button></>}>
        {active && (
          <div className="space-y-3.5">
            <dl className="grid grid-cols-2 gap-2 text-[12.5px]">
              {[['Customer', `${active.first_name} ${active.last_name}`], ['Plan', active.plan], ['Coverage', money(active.coverage_amount)], ['Premium', money2(active.premium_amount)],
                ['Frequency', label(active.payment_frequency)], ['Effective', date(active.effective_date)], ['Expires', active.expiration_date ? date(active.expiration_date) : '—'], ['Provider', active.provider || '—']].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-soft px-2.5 py-1.5"><dt className="text-[10px] uppercase font-bold text-muted">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <Field label="Policy status" hint="Changes are recorded and the customer is notified."><Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} disabled={!can('policies.write')}>
              {POLICY_STATUS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </Select></Field>
            <Field label="Reason or note (audit log)"><Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: insurer confirmed the payment restored the policy." /></Field>
            <Alert tone="warn" title="Authorisation">Only authorised staff may change policy records. Terminating or altering a contract must follow insurer authorisation and written process.</Alert>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminClaims() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [active, setActive] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({ status: '', officerId: '', latestUpdate: '', requestDocument: '', insurerDecision: '', settlementAmount: '' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { can } = useAuth();

  const load = () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status !== 'all') params.set('status', status);
    api.get(`/admin/claims?${params}`).then(setData).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, [q, status]);

  const open = async (c) => {
    setActive(c); setNotice('');
    try {
      const d = await api.get(`/admin/claims/${c.id}`);
      setDetail(d);
      setForm({ status: d.claim.status, officerId: d.claim.officer_id || '', latestUpdate: '', requestDocument: '', insurerDecision: '', settlementAmount: d.claim.settlement_amount || '' });
    } catch (e) { setError(e.message); }
  };
  const save = async () => {
    try {
      const r = await api.patch(`/admin/claims/${active.id}`, {
        status: form.status, officerId: form.officerId || null, latestUpdate: form.latestUpdate || undefined,
        requestDocument: form.requestDocument || undefined, insurerDecision: form.insurerDecision || undefined,
        settlementAmount: form.settlementAmount || undefined
      });
      setNotice(r.message + (r.note ? ` ${r.note}` : '')); load(); open(active);
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Claims" sub="Review claims, request documents, and record the insurer’s decisions." />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <div className="flex flex-wrap gap-2.5 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search claim or claimant" className="w-full sm:w-72" />
        <div className="w-full sm:w-56"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">All statuses</option>{CLAIM_STATUS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select></div>
      </div>
      <Card className="p-4">
        {!data ? <Skeleton rows={6} /> : data.claims.length === 0 ? <EmptyState icon={ClipboardList} title="No claims match" /> : (
          <Table rows={data.claims} onRowClick={open} columns={[
            { key: 'ref', header: 'Reference', render: (c) => <span className="font-mono text-[11.5px]">{c.reference}</span> },
            { key: 'policy', header: 'Policy', render: (c) => c.policy_number },
            { key: 'claimant', header: 'Claimant', render: (c) => <div><p className="font-semibold text-[12.5px]">{c.claimant_name}</p><p className="text-[11px] text-muted">{c.relationship}</p></div> },
            { key: 'dod', header: 'Date of death', render: (c) => date(c.date_of_death) },
            { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> },
            { key: 'upd', header: 'Updated', render: (c) => date(c.updated_at) }
          ]} />
        )}
      </Card>

      <Modal open={!!active} onClose={() => { setActive(null); setDetail(null); }} title={active ? `Claim ${active.reference}` : ''} wide
        footer={<><Button variant="ghost" onClick={() => { setActive(null); setDetail(null); }}>Close</Button><Button onClick={save} disabled={!can('claims.write')}>Save update</Button></>}>
        {active && (
          <div className="space-y-4">
            <dl className="grid sm:grid-cols-3 gap-2 text-[12px]">
              {[['Claimant', active.claimant_name], ['Relationship', active.relationship], ['Policy', active.policy_number], ['Date of death', date(active.date_of_death)], ['Coverage', money(active.coverage_amount)], ['Submitted', date(active.created_at)], ['Contact', active.contact_email], ['Phone', active.contact_phone || '—'], ['Customer', `${active.first_name} ${active.last_name}`]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-soft px-2.5 py-1.5"><dt className="text-[10px] uppercase font-bold text-muted">{k}</dt><dd className="truncate">{v || '—'}</dd></div>
              ))}
            </dl>
            {detail?.documents?.length > 0 && (
              <div><p className="text-[12px] font-bold mb-1.5">Documents ({detail.documents.length})</p>
                <ul className="flex flex-wrap gap-1.5">{detail.documents.map((d) => <li key={d.id} className="rounded-md bg-navy-50 px-2 py-1 text-[11px]">{d.name} · {d.category}</li>)}</ul>
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Claim status"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} disabled={!can('claims.write')}>
                {CLAIM_STATUS.map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </Select></Field>
              <Field label="Assigned officer"><Select value={form.officerId} onChange={(e) => setForm({ ...form, officerId: e.target.value })} disabled={!can('claims.write')}>
                <option value="">Unassigned</option>{detail?.staff?.map((s) => <option key={s.id} value={s.id}>{s.first_name} {s.last_name}</option>)}
              </Select></Field>
            </div>
            <Field label="Customer update message" hint="Visible to the customer in their claim timeline."><Textarea value={form.latestUpdate} onChange={(e) => setForm({ ...form, latestUpdate: e.target.value })} /></Field>
            <Field label="Request an additional document" hint="Sets the status to Documents Required and notifies the customer."><Textarea value={form.requestDocument} onChange={(e) => setForm({ ...form, requestDocument: e.target.value })} placeholder="For example: upload a certified copy of the death certificate." /></Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Record insurer decision"><Select value={form.insurerDecision} onChange={(e) => setForm({ ...form, insurerDecision: e.target.value })} disabled={!can('claims.write')}>
                <option value="">No decision recorded</option><option value="approved">Approved</option><option value="denied">Denied</option><option value="more_information">More information needed</option><option value="paid">Settlement paid</option>
              </Select></Field>
              <Field label="Settlement amount (USD)"><input type="number" className="w-full rounded-xl border border-line px-3.5 py-2.5 text-sm" value={form.settlementAmount} onChange={(e) => setForm({ ...form, settlementAmount: e.target.value })} /></Field>
            </div>
            <Alert tone="warn" title="Decision authority">Only the insurer can approve a claim or promise payment. This records their decision. Do not tell a claimant that payment is guaranteed.</Alert>
            {detail?.timeline?.length > 0 && (
              <div><p className="text-[12px] font-bold mb-1.5">Activity</p>
                <ul className="space-y-1.5 text-[11.5px]">{detail.timeline.map((t) => <li key={t.id} className="flex gap-2"><span className="text-muted">{dateTime(t.created_at)}</span><span>{label(t.action)} · {t.details}</span></li>)}</ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminBeneficiaries() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const { can } = useAuth();

  const load = () => api.get('/admin/beneficiaries').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const act = async (r, status, apply = false) => {
    try {
      const res = await api.patch(`/admin/beneficiary-requests/${r.id}`, { status, apply, insurerReference: status === 'approved' ? `INSURER-DEMO-${Date.now().toString().slice(-6)}` : undefined });
      setNotice(res.message); load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Beneficiaries" sub="Review change requests and record insurer approvals. History is preserved.">
        {notice && <Alert tone="success" className="mt-3">{notice}</Alert>}
      </PageHeader>
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Card className="p-4 mb-4">
        <h2 className="text-[14px] font-extrabold mb-2">Change requests</h2>
        {!data ? <Skeleton rows={4} /> : data.requests.length === 0 ? <EmptyState icon={Handshake} title="No change requests" /> : (
          <div className="space-y-2.5">
            {data.requests.map((r) => (
              <div key={r.id} className="rounded-xl border border-line p-3.5">
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <div><p className="text-[13px] font-bold">{r.reference} · {label(r.change_type)}</p><p className="text-[11.5px] text-muted">{r.first_name} {r.last_name} · policy {r.policy_number} · {date(r.created_at)}</p></div>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-[12.5px] text-muted mt-2">{r.details}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => act(r, 'insurer_review')} disabled={!can('beneficiaries.write')}>Send to insurer</Button>
                  <Button size="sm" variant="outline" onClick={() => act(r, 'documents_required')} disabled={!can('beneficiaries.write')}>Request documents</Button>
                  <Button size="sm" onClick={() => act(r, 'approved', true)} disabled={!can('beneficiaries.write')}><CheckCircle2 size={14} /> Record approval and apply</Button>
                  <Button size="sm" variant="danger" onClick={() => act(r, 'declined')} disabled={!can('beneficiaries.write')}>Record decline</Button>
                </div>
                <p className="text-[11px] text-muted mt-2">Applying replaces current designations and marks old rows superseded. The audit history is kept.</p>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card className="p-4">
        <h2 className="text-[14px] font-extrabold mb-2">Beneficiary records</h2>
        {!data ? <Skeleton rows={4} /> : (
          <Table rows={data.beneficiaries} empty="No beneficiary records" columns={[
            { key: 'name', header: 'Name', render: (b) => <span className="font-semibold">{b.full_name}</span> },
            { key: 'cust', header: 'Customer', render: (b) => `${b.first_name} ${b.last_name}` },
            { key: 'pol', header: 'Policy', render: (b) => b.policy_number },
            { key: 'type', header: 'Type', render: (b) => <Badge tone={b.type === 'primary' ? 'green' : 'gray'}>{label(b.type)}</Badge> },
            { key: 'alloc', header: 'Allocation', align: 'right', render: (b) => `${b.allocation}%` },
            { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> }
          ]} />
        )}
      </Card>
      <Disclaimer className="mt-4" />
    </div>
  );
}
