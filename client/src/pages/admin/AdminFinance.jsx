import React, { useEffect, useState } from 'react';
import {
  CreditCard, Download, FileText, Bell, PieChart, Wallet, TrendingUp, Info
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell
} from 'recharts';
import {
  Card, PageHeader, SearchBox, Select, Table, StatusBadge, Badge, Skeleton, Alert, Button, Field,
  Textarea, Modal, EmptyState, Disclaimer, PageHeader as PH
} from '../../components/ui.jsx';
import { api, money, money2, date, dateTime, label } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

export function AdminPayments() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [active, setActive] = useState(null);
  const [form, setForm] = useState({ status: 'succeeded', reason: '' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { can } = useAuth();

  const load = () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status !== 'all') params.set('status', status);
    api.get(`/admin/payments?${params}`).then(setData).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, [q, status]);

  const adjust = async () => {
    try {
      const r = await api.patch(`/admin/payments/${active.id}/adjust`, form);
      setNotice(r.message); setActive(null); setForm({ status: 'succeeded', reason: '' }); load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Premium payments" sub="All premium transactions. Premiums are customer payments, not business revenue."
        actions={<Button variant="outline" size="sm" onClick={() => api.download('/admin/payments/export', 'premium-payments.csv')}><Download size={14} /> Export CSV</Button>} />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Alert tone="warn" className="mb-4" title="Simulated gateway">Transactions were created by the demo payment gateway. No money moved and no insurer billing system was contacted.</Alert>
      <div className="flex flex-wrap gap-2.5 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search reference, customer or policy" className="w-full sm:w-80" />
        <div className="w-full sm:w-52"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">All statuses</option>{['succeeded', 'pending', 'failed', 'refunded', 'reversed'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select></div>
      </div>
      {data && (
        <div className="grid gap-2.5 sm:grid-cols-4 mb-4">
          {Object.entries(data.totals).map(([s, v]) => (
            <Card key={s} className="p-3.5"><p className="text-[11px] text-muted font-semibold">{label(s)}</p><p className="text-[18px] font-extrabold text-navy mt-0.5">{money2(v)}</p></Card>
          ))}
        </div>
      )}
      <Card className="p-4">
        {!data ? <Skeleton rows={8} /> : data.payments.length === 0 ? <EmptyState icon={CreditCard} title="No transactions match" /> : (
          <Table rows={data.payments} onRowClick={(p) => { setActive(p); setForm({ status: p.status, reason: '' }); }} columns={[
            { key: 'ref', header: 'Reference', render: (p) => <span className="font-mono text-[11px]">{p.reference}</span> },
            { key: 'cust', header: 'Customer', render: (p) => <div><p className="font-semibold text-[12.5px]">{p.first_name} {p.last_name}</p><p className="text-[11px] text-muted">{p.email}</p></div> },
            { key: 'pol', header: 'Policy', render: (p) => p.policy_number || '—' },
            { key: 'method', header: 'Method', render: (p) => <span className="text-[11.5px] text-muted">{p.method_label}</span> },
            { key: 'amt', header: 'Amount', align: 'right', render: (p) => <span className="font-semibold">{money2(p.amount)}</span> },
            { key: 'status', header: 'Status', render: (p) => <StatusBadge status={p.status} /> },
            { key: 'date', header: 'Date', render: (p) => date(p.paid_at || p.created_at) }
          ]} />
        )}
      </Card>

      <Modal open={!!active} onClose={() => setActive(null)} title={active ? `Transaction ${active.reference}` : ''}
        footer={<><Button variant="ghost" onClick={() => setActive(null)}>Close</Button><Button onClick={adjust} disabled={!can('payments.write')}>Record adjustment</Button></>}>
        {active && (
          <div className="space-y-3.5">
            <dl className="grid grid-cols-2 gap-2 text-[12.5px]">
              {[['Customer', `${active.first_name} ${active.last_name}`], ['Policy', active.policy_number || '—'], ['Amount', money2(active.amount)],
                ['Status', label(active.status)], ['Method', active.method_label || '—'], ['Date', date(active.paid_at || active.created_at)], ['Description', active.description], ['Failure reason', active.failure_reason || '—']].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-soft px-2.5 py-1.5"><dt className="text-[10px] uppercase font-bold text-muted">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <Field label="New status"><Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} disabled={!can('payments.write')}>
              {['pending', 'succeeded', 'failed', 'refunded', 'reversed'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </Select></Field>
            <Field label="Reason (required)" hint="Stored in the audit log with your name and the time."><Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="For example: bank confirmed the reversal on 18 December." /></Field>
            <Alert tone="warn">Manual adjustments do not move money and do not update the insurer’s billing system. Reconcile with the insurer separately.</Alert>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminReports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/reports').then(setData).catch((e) => setError(e.message)); }, []);
  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Card className="p-6"><Skeleton rows={8} /></Card>;

  const exportsList = [['customers', 'Customer report'], ['policies', 'Policy report'], ['applications', 'Application report'], ['claims', 'Claims report'], ['support', 'Support report'], ['payments', 'Premium payments report']];

  return (
    <div>
      <PageHeader title="Reports" sub={`Generated ${dateTime(data.generatedAt)} from the demo database.`} />
      <Alert tone="info" className="mb-4" title="Export limits">{data.note}</Alert>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mb-4">
        {exportsList.map(([kind, name]) => (
          <Card key={kind} className="p-3.5 flex items-center justify-between">
            <div><p className="text-[12.5px] font-semibold">{name}</p><p className="text-[11px] text-muted">CSV · all records</p></div>
            <Button size="sm" variant="outline" onClick={() => api.download(kind === 'payments' ? '/admin/payments/export' : `/admin/reports/${kind}/export`, `${kind}-report.csv`)}><Download size={13} /> CSV</Button>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-3">Premium payments by status</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.payments.map((p) => ({ status: label(p.status), count: p.total, amount: p.amount }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF1F6" vertical={false} />
                <XAxis dataKey="status" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 10, fontSize: 12 }} />
                <Bar dataKey="count" fill="#002D6B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-3">Policy product performance</h2>
          <Table rows={data.policies} columns={[
            { key: 'plan', header: 'Plan' },
            { key: 'total', header: 'Policies', align: 'right' },
            { key: 'coverage', header: 'Coverage', align: 'right', render: (r) => money(r.coverage) },
            { key: 'premium', header: 'Monthly', align: 'right', render: (r) => money2(r.premium) }
          ]} />
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-3">Applications by status</h2>
          <Table rows={data.applications} columns={[{ key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> }, { key: 'total', header: 'Total', align: 'right' }]} />
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-3">Claims and support</h2>
          <div className="grid grid-cols-2 gap-4">
            <div><p className="text-[11px] font-bold uppercase text-muted mb-1.5">Claims</p><ul className="space-y-1 text-[12.5px]">{data.claims.map((c) => <li key={c.status} className="flex justify-between"><span className="text-muted">{label(c.status)}</span><span className="font-semibold">{c.total}</span></li>)}</ul></div>
            <div><p className="text-[11px] font-bold uppercase text-muted mb-1.5">Support</p><ul className="space-y-1 text-[12.5px]">{data.support.map((c) => <li key={c.status} className="flex justify-between"><span className="text-muted">{label(c.status)}</span><span className="font-semibold">{c.total}</span></li>)}</ul></div>
          </div>
          <p className="text-[11px] text-muted mt-3">Agent performance reports need verified commission and activity data. They are not populated with invented figures.</p>
        </Card>
      </div>
    </div>
  );
}

export function AdminDocuments() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/documents').then(setData).catch((e) => setError(e.message)); }, []);
  const filtered = (data?.documents || []).filter((d) => `${d.title} ${d.first_name} ${d.last_name}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="Documents" sub="All customer documents. Storage is private in production." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Alert tone="info" className="mb-4" title="Private storage">Object storage is not configured ({data?.storage?.replace('_', ' ') || 'pending'}). Uploads store metadata only. Production requires a private bucket with short-lived signed links.</Alert>
      <SearchBox value={q} onChange={setQ} placeholder="Search document or customer" className="max-w-sm mb-4" />
      <Card className="p-4">
        {!data ? <Skeleton rows={6} /> : (
          <Table rows={filtered} empty="No documents" columns={[
            { key: 'title', header: 'Document', render: (d) => <div><p className="font-semibold text-[12.5px]">{d.title}</p><p className="text-[11px] text-muted">{d.description}</p></div> },
            { key: 'cust', header: 'Customer', render: (d) => `${d.first_name} ${d.last_name}` },
            { key: 'pol', header: 'Policy', render: (d) => d.policy_number || '—' },
            { key: 'cat', header: 'Category', render: (d) => <Badge tone="gray">{d.category}</Badge> },
            { key: 'date', header: 'Uploaded', render: (d) => date(d.uploaded_at) }
          ]} />
        )}
      </Card>
    </div>
  );
}

export function AdminNotifications() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/notifications').then(setData).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="Notifications" sub="Every customer notification generated by the platform." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Card className="p-4">
        {!data ? <Skeleton rows={7} /> : (
          <Table rows={data.notifications} empty="No notifications" columns={[
            { key: 'cust', header: 'Customer', render: (n) => `${n.first_name} ${n.last_name}` },
            { key: 'title', header: 'Notice', render: (n) => <div><p className="font-semibold text-[12.5px]">{n.title}</p><p className="text-[11px] text-muted line-clamp-2 max-w-md">{n.body}</p></div> },
            { key: 'cat', header: 'Category', render: (n) => <Badge tone="gray">{label(n.category)}</Badge> },
            { key: 'read', header: 'Read', render: (n) => <Badge tone={n.read ? 'green' : 'warn'}>{n.read ? 'Read' : 'Unread'}</Badge> },
            { key: 'date', header: 'Sent', render: (n) => dateTime(n.created_at) }
          ]} />
        )}
      </Card>
      <Disclaimer className="mt-4">Email and SMS delivery are pending configuration. Notifications are in-app only.</Disclaimer>
    </div>
  );
}
