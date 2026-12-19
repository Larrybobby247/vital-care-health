import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, ClipboardCheck, FileText, CalendarClock, MessageCircle, ChartColumn, User, Briefcase, Info
} from 'lucide-react';
import {
  Card, PageHeader, StatCard, Skeleton, Alert, Table, StatusBadge, Badge, Select, Field, Modal, Button,
  Textarea, EmptyState, SearchBox, Disclaimer, LinkButton
} from '../../components/ui.jsx';
import { api, money, date, dateTime, label } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

export function AgentDashboard() {
  const [apps, setApps] = useState(null);
  const [quotes, setQuotes] = useState(null);
  const [customers, setCustomers] = useState(null);
  const [error, setError] = useState('');
  const { user } = useAuth();

  useEffect(() => {
    Promise.all([api.get('/admin/applications'), api.get('/admin/quotes'), api.get('/admin/customers')])
      .then(([a, q, c]) => { setApps(a.applications); setQuotes(q.quotes); setCustomers(c.customers); })
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!apps) return <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div>;

  const mine = apps.filter((a) => a.assigned_staff_id === user.id);
  const openApps = mine.filter((a) => !['approved', 'declined', 'withdrawn'].includes(a.status));

  return (
    <div>
      <PageHeader title={`Agent workspace · ${user.firstName}`} sub="Your assigned customers, applications and new enquiries." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={FileText} label="Assigned applications" value={mine.length} hint={`${openApps.length} still open`} to="/agent/applications" />
        <StatCard icon={Users} label="Customer records" value={customers.length} hint="Read-only access" to="/agent/customers" tone="green" />
        <StatCard icon={ClipboardCheck} label="Open enquiries" value={quotes.filter((q) => q.status === 'received').length} hint="Quote requests to follow up" to="/agent/leads" />
        <StatCard icon={CalendarClock} label="Appointments" value="—" hint="Scheduling not configured" to="/agent/appointments" />
      </div>

      <div className="grid lg:grid-cols-2 gap-4 mt-4">
        <Card className="p-5">
          <h2 className="text-[14.5px] font-extrabold mb-3">Your open applications</h2>
          {openApps.length === 0 ? <EmptyState icon={FileText} title="No open applications" /> : (
            <ul className="divide-y divide-line">
              {openApps.map((a) => (
                <li key={a.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div><p className="text-[12.5px] font-semibold">{a.reference}</p><p className="text-[11px] text-muted">{a.first_name} {a.last_name} · {a.plan} · {money(a.coverage_amount)}</p></div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="text-[14.5px] font-extrabold mb-3">Recent enquiries</h2>
          {quotes.length === 0 ? <EmptyState icon={ClipboardCheck} title="No enquiries yet" /> : (
            <ul className="divide-y divide-line">
              {quotes.slice(0, 5).map((q) => (
                <li key={q.id} className="py-2.5">
                  <p className="text-[12.5px] font-semibold">{q.first_name} {q.last_name}</p>
                  <p className="text-[11px] text-muted">{q.plan || 'Plan not selected'} · {q.email} · {date(q.created_at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <Alert tone="info" className="mt-4" title="Access scope">You see only the information your role allows. Medical details, payments and claims are restricted to the authorised teams.</Alert>
    </div>
  );
}

export function AgentCustomers() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/customers').then((d) => setData(d.customers)).catch((e) => setError(e.message)); }, []);
  const filtered = (data || []).filter((c) => `${c.first_name} ${c.last_name} ${c.email}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="Assigned customers" sub="Read-only view. Contact the office if you need a record updated." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <SearchBox value={q} onChange={setQ} placeholder="Search customers" className="max-w-sm mb-4" />
      <Card className="p-4">
        {!data ? <Skeleton rows={6} /> : (
          <Table rows={filtered} empty="No customers match" columns={[
            { key: 'name', header: 'Customer', render: (c) => <div><p className="font-semibold text-[12.5px]">{c.first_name} {c.last_name}</p><p className="text-[11px] text-muted">{c.email}</p></div> },
            { key: 'loc', header: 'Location', render: (c) => `${c.city || '—'}${c.state ? `, ${c.state}` : ''}` },
            { key: 'pol', header: 'Policies', align: 'right', render: (c) => c.policies },
            { key: 'status', header: 'Status', render: (c) => <StatusBadge status={c.status} /> }
          ]} />
        )}
      </Card>
    </div>
  );
}

export function AgentLeads() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/quotes').then((d) => setData(d.quotes)).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="Leads and enquiries" sub="Quote requests from the public website. Follow up and keep notes in the customer record." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Card className="p-4">
        {!data ? <Skeleton rows={5} /> : (
          <Table rows={data} empty="No enquiries yet" columns={[
            { key: 'ref', header: 'Reference', render: (q) => <span className="font-mono text-[11.5px]">{q.reference}</span> },
            { key: 'name', header: 'Name', render: (q) => <div><p className="font-semibold text-[12.5px]">{q.first_name} {q.last_name}</p><p className="text-[11px] text-muted">{q.email} · {q.phone}</p></div> },
            { key: 'plan', header: 'Plan', render: (q) => q.plan || '—' },
            { key: 'cov', header: 'Coverage', align: 'right', render: (q) => q.desired_coverage ? money(q.desired_coverage) : '—' },
            { key: 'status', header: 'Status', render: (q) => <Badge tone={q.status === 'received' ? 'warn' : 'gray'}>{label(q.status)}</Badge> },
            { key: 'date', header: 'Received', render: (q) => date(q.created_at) }
          ]} />
        )}
      </Card>
      <Disclaimer className="mt-4">Quote requests are not applications and carry no price commitment.</Disclaimer>
    </div>
  );
}

export function AgentApplications() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(null);
  const [form, setForm] = useState({ internalNotes: '', latest: '' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { user } = useAuth();

  const load = () => api.get('/admin/applications').then((d) => setData(d.applications)).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async () => {
    try {
      const r = await api.patch(`/admin/applications/${active.id}`, { internalNotes: form.internalNotes });
      setNotice(r.message); setActive(null); load();
    } catch (e) { setError(e.message); }
  };

  const filtered = (data || []).filter((a) => `${a.reference} ${a.first_name} ${a.last_name}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div>
      <PageHeader title="Applications" sub="Applications you can access. You can add follow-up notes but cannot record insurer decisions." />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <SearchBox value={q} onChange={setQ} placeholder="Search applications" className="max-w-sm mb-4" />
      <Card className="p-4">
        {!data ? <Skeleton rows={6} /> : (
          <Table rows={filtered} onRowClick={(a) => { setActive(a); setForm({ internalNotes: a.internal_notes || '' }); }} columns={[
            { key: 'ref', header: 'Reference', render: (a) => <span className="font-mono text-[11.5px]">{a.reference}</span> },
            { key: 'cust', header: 'Customer', render: (a) => <div><p className="font-semibold text-[12.5px]">{a.first_name} {a.last_name}</p><p className="text-[11px] text-muted">{a.email}</p></div> },
            { key: 'plan', header: 'Plan' },
            { key: 'status', header: 'Status', render: (a) => <StatusBadge status={a.status} /> },
            { key: 'assign', header: 'Assigned', render: (a) => a.assigned_staff_id === user.id ? <Badge tone="green">You</Badge> : a.assigned_staff_id ? 'Other staff' : 'Unassigned' },
            { key: 'date', header: 'Submitted', render: (a) => date(a.submitted_at) }
          ]} />
        )}
      </Card>
      <Modal open={!!active} onClose={() => setActive(null)} title={active ? `Application ${active.reference}` : ''}
        footer={<><Button variant="ghost" onClick={() => setActive(null)}>Close</Button><Button onClick={save}>Save note</Button></>}>
        {active && (
          <div className="space-y-3">
            <dl className="grid grid-cols-2 gap-2 text-[12.5px]">
              {[['Customer', `${active.first_name} ${active.last_name}`], ['Plan', active.plan], ['Coverage', money(active.coverage_amount)], ['Status', label(active.status)], ['Submitted', date(active.submitted_at)], ['Updated', date(active.updated_at)]].map(([k, v]) => (
                <div key={k} className="rounded-lg bg-soft px-2.5 py-1.5"><dt className="text-[10px] uppercase font-bold text-muted">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            <Field label="Follow-up note (internal)"><Textarea value={form.internalNotes} onChange={(e) => setForm({ ...form, internalNotes: e.target.value })} /></Field>
            <p className="text-[11px] text-muted">Insurer decisions are recorded by authorised administration staff only.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AgentAppointments() {
  return (
    <div>
      <PageHeader title="Appointments" sub="Scheduling is not configured in this environment." />
      <Card><EmptyState icon={CalendarClock} title="Appointment scheduling is pending configuration"
        action={<LinkButton to="/agent/communications" size="sm">Open communications</LinkButton>}>
        Connect a calendar or scheduling service to book appointments. No mock calendar is shown, so no one mistakes it for a working schedule.
      </EmptyState></Card>
    </div>
  );
}

export function AgentCommunications() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/support').then(setData).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="Communications" sub="Support conversations with customers you serve." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Card className="p-4">
        {!data ? <Skeleton rows={5} /> : (
          <Table rows={data.tickets} empty="No conversations" columns={[
            { key: 'subj', header: 'Subject', render: (t) => <div><p className="font-semibold text-[12.5px]">{t.subject}</p><p className="text-[11px] text-muted">{t.reference} · {t.category}</p></div> },
            { key: 'cust', header: 'Customer', render: (t) => `${t.first_name} ${t.last_name}` },
            { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
            { key: 'upd', header: 'Last activity', render: (t) => dateTime(t.updated_at) }
          ]} />
        )}
      </Card>
      <Alert tone="info" className="mt-4">Replies are managed by the support team in the admin workspace. Your role can read conversations connected to your customers.</Alert>
    </div>
  );
}

export function AgentReports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/reports').then(setData).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="Reports" sub="Performance figures for your book of business." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      {!data ? <Card className="p-6"><Skeleton rows={6} /></Card> : (
        <div className="grid lg:grid-cols-2 gap-4">
          <Card className="p-5">
            <h2 className="text-[14px] font-extrabold mb-2">Applications by status (all agents)</h2>
            <Table rows={data.applications} columns={[{ key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> }, { key: 'total', header: 'Total', align: 'right' }]} />
          </Card>
          <Card className="p-5">
            <h2 className="text-[14px] font-extrabold mb-2">Product mix</h2>
            <Table rows={data.policies} columns={[{ key: 'plan', header: 'Plan' }, { key: 'total', header: 'Policies', align: 'right' }]} />
          </Card>
        </div>
      )}
      <Alert tone="warn" className="mt-4" title="No invented figures">Commission and individual performance reports need verified production data. They are not populated with fictional numbers.</Alert>
    </div>
  );
}

export function AgentProfile() {
  const { user } = useAuth();
  return (
    <div>
      <PageHeader title="Agent profile" sub="Your account details and role scope." />
      <Card className="p-5 max-w-xl">
        <dl className="space-y-2.5 text-[13px]">
          {[['Name', `${user.firstName} ${user.lastName}`], ['Email', user.email], ['Role', user.roleLabel], ['Region', 'New York (demo)'], ['Licence status', 'Demo — not verified']].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-line pb-1.5"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v}</dd></div>
          ))}
        </dl>
        <p className="text-[11.5px] text-muted mt-3">Licensing and commission details are published only after the company confirms them.</p>
        <LinkButton to="/agent/dashboard" variant="outline" size="sm" className="mt-3">Back to overview</LinkButton>
      </Card>
    </div>
  );
}
