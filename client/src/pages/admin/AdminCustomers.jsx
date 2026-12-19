import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Users, ArrowLeft, Mail, Phone, MapPin, ShieldCheck, Save } from 'lucide-react';
import {
  Card, PageHeader, SearchBox, Select, Table, StatusBadge, Badge, Skeleton, Alert, Button, Tabs,
  Field, Textarea, Modal, LinkButton, EmptyState
} from '../../components/ui.jsx';
import { api, money, money2, date, dateTime, label } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

export function AdminCustomers() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { can } = useAuth();

  useEffect(() => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status !== 'all') params.set('status', status);
    api.get(`/admin/customers?${params}`).then(setData).catch((e) => setError(e.message));
  }, [q, status]);

  return (
    <div>
      <PageHeader title="Customers" sub="Every customer account with policies, coverage and activity." />
      <div className="flex flex-wrap gap-2.5 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, email or city" className="w-full sm:w-80" />
        <div className="w-full sm:w-48"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">All statuses</option><option value="active">Active</option><option value="restricted">Restricted</option><option value="suspended">Suspended</option>
        </Select></div>
      </div>
      {error && <Alert tone="danger">{error}</Alert>}
      <Card className="p-4">
        {!data ? <Skeleton rows={8} /> : data.customers.length === 0 ? <EmptyState icon={Users} title="No customers match" /> : (
          <Table rows={data.customers} onRowClick={(r) => navigate(`/admin/customers/${r.id}`)} columns={[
            { key: 'name', header: 'Customer', render: (r) => <div><p className="font-semibold text-[13px]">{r.first_name} {r.last_name}</p><p className="text-[11px] text-muted">{r.email}</p></div> },
            { key: 'loc', header: 'Location', render: (r) => `${r.city || '—'}${r.state ? `, ${r.state}` : ''}` },
            { key: 'pol', header: 'Policies', render: (r) => <span className="font-semibold">{r.policies}</span> },
            { key: 'cov', header: 'Coverage', align: 'right', render: (r) => money(r.coverage) },
            { key: 'ver', header: 'Email', render: (r) => <Badge tone={r.email_verified ? 'green' : 'warn'}>{r.email_verified ? 'Verified' : 'Unverified'}</Badge> },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            { key: 'joined', header: 'Joined', render: (r) => date(r.created_at) }
          ]} />
        )}
      </Card>
      <p className="text-[11px] text-muted mt-3">Only staff with customer permission can open these records. Every change is written to the audit log.</p>
    </div>
  );
}

export function AdminCustomerDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useAuth();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('overview');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [notes, setNotes] = useState('');
  const [statusModal, setStatusModal] = useState(false);
  const [newStatus, setNewStatus] = useState('active');

  const load = () => api.get(`/admin/customers/${id}`).then((d) => { setData(d); setNotes(d.customer.profile?.internal_notes || ''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]);

  const saveNotes = async () => {
    try { await api.patch(`/admin/customers/${id}`, { internalNotes: notes }); setNotice('Internal note saved and audited.'); }
    catch (e) { setError(e.message); }
  };
  const changeStatus = async () => {
    try { const r = await api.patch(`/admin/customers/${id}`, { status: newStatus }); setNotice(r.message); setStatusModal(false); load(); }
    catch (e) { setError(e.message); }
  };

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Card className="p-6"><Skeleton rows={10} /></Card>;
  const c = data.customer;

  return (
    <div>
      <button onClick={() => navigate('/admin/customers')} className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted hover:text-navy mb-3"><ArrowLeft size={14} /> All customers</button>
      <PageHeader title={`${c.firstName} ${c.lastName}`} sub={`Customer since ${date(c.createdAt)} · ${c.email}`}
        actions={<>
          <StatusBadge status={c.status} />
          {can('customers.write') && <Button variant="outline" size="sm" onClick={() => { setNewStatus(c.status); setStatusModal(true); }}>Account status</Button>}
        </>} />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 mb-4">
        {[['Policies', data.policies.length], ['Applications', data.applications.length], ['Claims', data.claims.length], ['Documents', data.documents.length]].map(([k, v]) => (
          <Card key={k} className="p-4"><p className="text-[11.5px] text-muted font-semibold">{k}</p><p className="text-[20px] font-extrabold mt-1">{v}</p></Card>
        ))}
      </div>

      <Card className="p-0 overflow-hidden">
        <Tabs className="px-4" active={tab} onChange={setTab} tabs={[
          { key: 'overview', label: 'Overview' }, { key: 'policies', label: 'Policies', count: data.policies.length },
          { key: 'applications', label: 'Applications', count: data.applications.length }, { key: 'payments', label: 'Payments', count: data.payments.length },
          { key: 'claims', label: 'Claims', count: data.claims.length }, { key: 'beneficiaries', label: 'Beneficiaries', count: data.beneficiaries.length },
          { key: 'documents', label: 'Documents', count: data.documents.length }, { key: 'support', label: 'Support', count: data.tickets.length },
          { key: 'activity', label: 'Activity', count: data.activity.length }
        ]} />
        <div className="p-5">
          {tab === 'overview' && (
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <h3 className="font-bold text-[13.5px] mb-2">Contact</h3>
                <ul className="space-y-2 text-[13px]">
                  <li className="flex items-center gap-2"><Mail size={14} className="text-muted" /> {c.email} {c.emailVerified ? <Badge tone="green">Verified</Badge> : <Badge tone="warn">Unverified</Badge>}</li>
                  <li className="flex items-center gap-2"><Phone size={14} className="text-muted" /> {c.phone || '—'}</li>
                  <li className="flex items-start gap-2"><MapPin size={14} className="text-muted mt-0.5" /> {c.profile?.address ? `${c.profile.address}, ${c.profile.city}, ${c.profile.state} ${c.profile.zip}` : 'No address recorded'}</li>
                </ul>
                <h3 className="font-bold text-[13.5px] mt-5 mb-2">Personal</h3>
                <dl className="space-y-1.5 text-[12.5px]">
                  <div className="flex justify-between"><dt className="text-muted">Date of birth</dt><dd>{c.profile?.date_of_birth ? date(c.profile.date_of_birth) : '—'}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Profile complete</dt><dd>{c.profile?.profile_complete ? 'Yes' : 'No'}</dd></div>
                  <div className="flex justify-between"><dt className="text-muted">Role</dt><dd>{c.roleLabel}</dd></div>
                </dl>
              </div>
              <div>
                <h3 className="font-bold text-[13.5px] mb-2">Internal notes</h3>
                <Field label="Visible to staff only"><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Verification calls, document checks, follow-up reminders…" /></Field>
                <Button size="sm" className="mt-2" onClick={saveNotes} disabled={!can('customers.write')}><Save size={14} /> Save note</Button>
                <p className="text-[11px] text-muted mt-2">Notes never appear to the customer. Each save creates an audit entry.</p>
              </div>
            </div>
          )}

          {tab === 'policies' && (
            <Table rows={data.policies} empty="No policies" columns={[
              { key: 'num', header: 'Policy', render: (p) => <LinkButton to={`/admin/policies`} variant="ghost" size="sm" className="!px-0">{p.policy_number}</LinkButton> },
              { key: 'plan', header: 'Plan', render: (p) => p.plan },
              { key: 'cov', header: 'Coverage', align: 'right', render: (p) => money(p.coverage_amount) },
              { key: 'prem', header: 'Premium', align: 'right', render: (p) => money2(p.premium_amount) },
              { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
              { key: 'eff', header: 'Effective', render: (p) => date(p.effective_date) }
            ]} />
          )}
          {tab === 'applications' && (
            <Table rows={data.applications} empty="No applications" columns={[
              { key: 'ref', header: 'Reference', render: (a) => <span className="font-mono text-[11.5px]">{a.reference}</span> },
              { key: 'plan', header: 'Plan' }, { key: 'cov', header: 'Coverage', align: 'right', render: (a) => money(a.coverage_amount) },
              { key: 'status', header: 'Status', render: (a) => <StatusBadge status={a.status} /> },
              { key: 'sub', header: 'Submitted', render: (a) => date(a.submitted_at) }
            ]} />
          )}
          {tab === 'payments' && (
            <Table rows={data.payments} empty="No payments" columns={[
              { key: 'ref', header: 'Reference', render: (p) => <span className="font-mono text-[11.5px]">{p.reference}</span> },
              { key: 'desc', header: 'Description' }, { key: 'amt', header: 'Amount', align: 'right', render: (p) => money2(p.amount) },
              { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
              { key: 'date', header: 'Date', render: (p) => date(p.paid_at || p.created_at) }
            ]} />
          )}
          {tab === 'claims' && (
            <Table rows={data.claims} empty="No claims" columns={[
              { key: 'ref', header: 'Reference', render: (c2) => <span className="font-mono text-[11.5px]">{c2.reference}</span> },
              { key: 'claimant', header: 'Claimant', render: (c2) => c2.claimant_name },
              { key: 'status', header: 'Status', render: (c2) => <StatusBadge status={c2.status} /> },
              { key: 'date', header: 'Submitted', render: (c2) => date(c2.created_at) }
            ]} />
          )}
          {tab === 'beneficiaries' && (
            <Table rows={data.beneficiaries} empty="No beneficiaries" columns={[
              { key: 'name', header: 'Name', render: (b) => b.full_name }, { key: 'pol', header: 'Policy', render: (b) => b.policy_number },
              { key: 'type', header: 'Type', render: (b) => <Badge tone={b.type === 'primary' ? 'green' : 'gray'}>{label(b.type)}</Badge> },
              { key: 'alloc', header: 'Allocation', align: 'right', render: (b) => `${b.allocation}%` },
              { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> }
            ]} />
          )}
          {tab === 'documents' && (
            <Table rows={data.documents} empty="No documents" columns={[
              { key: 'title', header: 'Document' }, { key: 'cat', header: 'Category', render: (d) => d.category },
              { key: 'date', header: 'Uploaded', render: (d) => date(d.uploaded_at) }
            ]} />
          )}
          {tab === 'support' && (
            <Table rows={data.tickets} empty="No support tickets" columns={[
              { key: 'ref', header: 'Reference', render: (t) => <span className="font-mono text-[11.5px]">{t.reference}</span> },
              { key: 'subj', header: 'Subject', render: (t) => t.subject },
              { key: 'cat', header: 'Category', render: (t) => t.category },
              { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
              { key: 'date', header: 'Updated', render: (t) => date(t.updated_at) }
            ]} />
          )}
          {tab === 'activity' && (
            <ol className="space-y-2.5">
              {data.activity.map((a) => (
                <li key={a.id} className="flex gap-3 text-[12.5px]"><span className="mt-1.5 size-1.5 rounded-full bg-green shrink-0" /><div><p className="font-medium">{label(a.action)} <span className="text-muted">· {a.details}</span></p><p className="text-[11px] text-muted">{dateTime(a.created_at)} · {a.actor_name}</p></div></li>
              ))}
            </ol>
          )}
        </div>
      </Card>

      <Modal open={statusModal} onClose={() => setStatusModal(false)} title="Change account status"
        footer={<><Button variant="ghost" onClick={() => setStatusModal(false)}>Cancel</Button><Button onClick={changeStatus}>Save</Button></>}>
        <Field label="Account status"><Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
          <option value="active">Active</option><option value="restricted">Restricted — sign in allowed, changes blocked</option><option value="suspended">Suspended — sign in blocked</option>
        </Select></Field>
        <p className="text-[12px] text-muted mt-3">The customer is notified and the change is recorded in the audit log. Policies and insurer records are not changed by this action.</p>
      </Modal>
    </div>
  );
}
