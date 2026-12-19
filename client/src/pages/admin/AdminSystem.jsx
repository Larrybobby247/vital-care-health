import React, { useEffect, useState } from 'react';
import { Settings, ScrollText, LifeBuoy, Mail, Send, Plug, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  Card, PageHeader, Button, Field, Input, Select, Textarea, Checkbox, Alert, Skeleton, Table, Badge,
  StatusBadge, Modal, SearchBox, EmptyState, Disclaimer, LinkButton
} from '../../components/ui.jsx';
import { api, dateTime, date, label } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

export function AdminSupport() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [active, setActive] = useState(null);
  const [thread, setThread] = useState(null);
  const [reply, setReply] = useState('');
  const [newStatus, setNewStatus] = useState('open');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { can } = useAuth();

  const load = () => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (status !== 'all') params.set('status', status);
    api.get(`/admin/support?${params}`).then(setData).catch((e) => setError(e.message));
  };
  useEffect(() => { load(); }, [q, status]);

  const open = async (t) => {
    setActive(t); setNewStatus(t.status); setNotice('');
    const d = await api.get(`/admin/support/${t.id}`);
    setThread(d.messages);
  };
  const send = async () => {
    if (!reply.trim()) return;
    try {
      const r = await api.post(`/admin/support/${active.id}/messages`, { body: reply, status: newStatus });
      setNotice(r.message); setReply(''); open(active); load();
    } catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Support" sub="Customer tickets and secure replies." />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <div className="flex flex-wrap gap-2.5 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search reference, subject or customer" className="w-full sm:w-80" />
        <div className="w-full sm:w-52"><Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status filter">
          <option value="all">All statuses</option>{['open', 'in_progress', 'awaiting_customer', 'resolved', 'closed'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </Select></div>
      </div>
      <Card className="p-4">
        {!data ? <Skeleton rows={6} /> : data.tickets.length === 0 ? <EmptyState icon={LifeBuoy} title="No tickets match" /> : (
          <Table rows={data.tickets} onRowClick={open} columns={[
            { key: 'ref', header: 'Reference', render: (t) => <span className="font-mono text-[11.5px]">{t.reference}</span> },
            { key: 'subj', header: 'Subject', render: (t) => <div><p className="font-semibold text-[12.5px]">{t.subject}</p><p className="text-[11px] text-muted">{t.category}</p></div> },
            { key: 'cust', header: 'Customer', render: (t) => <div><p className="text-[12px]">{t.first_name} {t.last_name}</p><p className="text-[11px] text-muted">{t.email}</p></div> },
            { key: 'msgs', header: 'Messages', align: 'right', render: (t) => t.messages },
            { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
            { key: 'upd', header: 'Updated', render: (t) => date(t.updated_at) }
          ]} />
        )}
      </Card>

      <Modal open={!!active} onClose={() => { setActive(null); setThread(null); }} title={active ? `${active.reference} · ${active.subject}` : ''} wide
        footer={<><Button variant="ghost" onClick={() => { setActive(null); setThread(null); }}>Close</Button><Button onClick={send} disabled={!can('support.write')}><Send size={14} /> Send reply</Button></>}>
        {active && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <p className="text-muted">{active.first_name} {active.last_name} · {active.email} · opened {dateTime(active.created_at)}</p>
              <div className="flex items-center gap-2">
                <StatusBadge status={active.status} />
                <Select className="!w-44 !py-1 !text-[12px]" value={newStatus} onChange={(e) => setNewStatus(e.target.value)} aria-label="Ticket status">
                  {['open', 'in_progress', 'awaiting_customer', 'resolved', 'closed'].map((s) => <option key={s} value={s}>{label(s)}</option>)}
                </Select>
              </div>
            </div>
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {thread?.map((m) => (
                <div key={m.id} className={`rounded-xl px-3.5 py-2.5 text-[12.5px] max-w-[85%] ${m.is_staff ? 'bg-navy-50 ml-auto' : 'bg-soft'}`}>
                  <p className="text-[11px] font-bold mb-1">{m.author_name}{m.is_staff ? ' · staff' : ''}</p>
                  <p className="whitespace-pre-wrap leading-relaxed">{m.body}</p>
                  <p className="text-[10px] text-muted mt-1">{dateTime(m.created_at)}</p>
                </div>
              ))}
            </div>
            <Field label="Reply to customer"><Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a clear reply. Do not include sensitive medical or identity details." /></Field>
            <p className="text-[11px] text-muted">Replies create a customer notification. Email delivery is pending configuration.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function AdminMessages() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/support').then(setData).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="Messages" sub="All customer conversations across support tickets." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Card className="p-4">
        {!data ? <Skeleton rows={6} /> : (
          <Table rows={data.tickets} empty="No conversations" columns={[
            { key: 'subj', header: 'Conversation', render: (t) => <div><p className="font-semibold text-[12.5px]">{t.subject}</p><p className="text-[11px] text-muted">{t.reference} · {t.category}</p></div> },
            { key: 'cust', header: 'Customer', render: (t) => `${t.first_name} ${t.last_name}` },
            { key: 'msgs', header: 'Messages', align: 'right', render: (t) => t.messages },
            { key: 'status', header: 'Status', render: (t) => <StatusBadge status={t.status} /> },
            { key: 'upd', header: 'Last activity', render: (t) => dateTime(t.updated_at) }
          ]} />
        )}
      </Card>
      <p className="text-[11px] text-muted mt-3">Open a ticket on the Support page to reply. Staff replies notify the customer in the portal.</p>
    </div>
  );
}

export function AdminAuditLogs() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { api.get(`/admin/audit-logs?q=${encodeURIComponent(q)}`).then(setData).catch((e) => setError(e.message)); }, [q]);
  return (
    <div>
      <PageHeader title="Audit logs" sub="Chronological record of staff and system actions. Entries are append-only." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <SearchBox value={q} onChange={setQ} placeholder="Search actor, action or record" className="max-w-sm mb-4" />
      <Card className="p-4">
        {!data ? <Skeleton rows={8} /> : (
          <Table rows={data.logs} empty="No audit entries" columns={[
            { key: 'time', header: 'Timestamp', render: (l) => <span className="text-[11.5px] whitespace-nowrap">{dateTime(l.created_at)}</span> },
            { key: 'actor', header: 'Actor', render: (l) => <span className="font-semibold text-[12px]">{l.actor_name}</span> },
            { key: 'action', header: 'Action', render: (l) => <Badge tone="navy">{label(l.action)}</Badge> },
            { key: 'entity', header: 'Record', render: (l) => <span className="text-[11.5px]">{l.entity} {l.entity_id ? `#${l.entity_id}` : ''}</span> },
            { key: 'details', header: 'Details', render: (l) => <span className="text-[11.5px] text-muted">{l.details}</span> }
          ]} />
        )}
      </Card>
      <p className="text-[11px] text-muted mt-3">Retention and access monitoring requirements under 23 NYCRR Part 500 must be confirmed with the company’s compliance team.</p>
    </div>
  );
}

export function AdminSettings() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { can } = useAuth();

  useEffect(() => {
    api.get('/admin/settings').then((d) => {
      setData(d);
      setForm({ ...d.settings, membership_enabled: d.settings.membership_enabled === 'true' });
    }).catch((e) => setError(e.message));
  }, []);

  const save = async () => {
    try {
      const payload = { ...form, membership_enabled: String(form.membership_enabled) };
      const r = await api.patch('/admin/settings', payload);
      setNotice(r.message);
    } catch (e) { setError(e.message); }
  };

  if (!data || !form) return <Card className="p-6"><Skeleton rows={8} /></Card>;

  return (
    <div>
      <PageHeader title="Settings" sub="Company details, integration boundaries and environment status." />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <Card className="p-5">
          <h2 className="text-[14.5px] font-extrabold">Company information</h2>
          <div className="mt-3 space-y-3">
            <Field label="Company name"><Input value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} /></Field>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Business email"><Input value={form.company_email} onChange={(e) => setForm({ ...form, company_email: e.target.value })} /></Field>
              <Field label="Telephone"><Input value={form.company_phone} onChange={(e) => setForm({ ...form, company_phone: e.target.value })} /></Field>
            </div>
            <Field label="Address"><Input value={form.company_address} onChange={(e) => setForm({ ...form, company_address: e.target.value })} /></Field>
            <Field label="Operating hours"><Input value={form.company_hours} onChange={(e) => setForm({ ...form, company_hours: e.target.value })} /></Field>
            <Field label="Maintenance banner" hint="Leave empty to hide. Shown to staff only."><Input value={form.maintenance_banner} onChange={(e) => setForm({ ...form, maintenance_banner: e.target.value })} /></Field>
            <Checkbox label="Membership subscription billing enabled (separate from premiums)" checked={form.membership_enabled} onChange={(e) => setForm({ ...form, membership_enabled: e.target.checked })} />
            <Button onClick={save} disabled={!can('settings.read')}>Save settings</Button>
            <p className="text-[11px] text-muted">Contact details are placeholders until the company confirms them.</p>
          </div>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14.5px] font-extrabold flex items-center gap-2"><Plug size={16} className="text-navy" /> Integrations</h2>
            <p className="text-[11.5px] text-muted mt-1">Every integration below is architecture only. No credential is configured.</p>
            <ul className="mt-3 divide-y divide-line">
              {Object.entries(data.integrations).map(([key, i]) => (
                <li key={key} className="py-2 flex items-start justify-between gap-3">
                  <div><p className="text-[12.5px] font-semibold capitalize">{key}</p><p className="text-[11px] text-muted">{i.provider} · env {i.env}</p></div>
                  <Badge tone="warn">{label(i.status)}</Badge>
                </li>
              ))}
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="text-[14.5px] font-extrabold flex items-center gap-2"><Mail size={16} className="text-navy" /> Demo email outbox</h2>
            <p className="text-[11.5px] text-muted mt-1">Messages the platform would send. A real provider must be configured before launch.</p>
            {data.outbox.length === 0 ? <p className="text-[12px] text-muted mt-2">No messages yet.</p> : (
              <ul className="mt-3 space-y-2">
                {data.outbox.map((m, i) => (
                  <li key={i} className="rounded-lg bg-soft p-2.5 text-[11.5px]">
                    <p className="font-semibold">{m.subject}</p>
                    <p className="text-muted">to {m.to} · {dateTime(m.sentAt)}</p>
                    <p className="text-muted mt-0.5 line-clamp-2">{m.body}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
      <Disclaimer className="mt-4">Legal pages, licensing details and carrier information must be completed and approved by the company before production use. No regulatory approval is claimed.</Disclaimer>
    </div>
  );
}
