import React, { useEffect, useState } from 'react';
import {
  FolderOpen, Download, FileText, Search, Bell, CheckCheck, CreditCard, ShieldCheck, ClipboardList,
  Users, Lock, LifeBuoy, MessageCircle, Plus, Upload
} from 'lucide-react';
import {
  Card, PageHeader, Button, SearchBox, Select, EmptyState, Skeleton, Badge, Alert, Field, Input, Modal,
  Checkbox, Disclaimer
} from '../../components/ui.jsx';
import { api, date, dateTime, label } from '../../lib/api.js';

export function PortalDocuments() {
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', category: 'Correspondence', description: '' });
  const [error, setError] = useState('');

  const load = () => api.get('/portal/documents').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const filtered = (data?.documents || []).filter((d) => (cat === 'All' || d.category === cat) && `${d.title} ${d.description || ''}`.toLowerCase().includes(q.toLowerCase()));

  const upload = async (e) => {
    e.preventDefault();
    try {
      await api.post('/portal/documents/upload', form);
      setOpen(false); setForm({ title: '', category: 'Correspondence', description: '' });
      setNotice('Document record saved. Configure private file storage to upload the actual file.');
      load();
    } catch (err) { setError(err.message); }
  };

  return (
    <div>
      <PageHeader title="Document centre" sub="Policy records, statements, forms and correspondence in one private place."
        actions={<Button variant="outline" onClick={() => setOpen(true)}><Upload size={15} /> Upload record</Button>} />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      <div className="flex flex-wrap gap-2.5 mb-4">
        <SearchBox value={q} onChange={setQ} placeholder="Search documents" className="w-full sm:w-72" />
        <div className="w-full sm:w-56"><Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Document category">
          <option value="All">All categories</option>{(data?.categories || []).map((c) => <option key={c}>{c}</option>)}
        </Select></div>
      </div>
      {!data ? <Card className="p-6"><Skeleton rows={6} /></Card> : filtered.length === 0 ? (
        <Card><EmptyState icon={FolderOpen} title="No documents match" /></Card>
      ) : (
        <div className="grid sm:grid-cols-2 gap-2.5">
          {filtered.map((d) => (
            <Card key={d.id} className="p-3.5 flex items-start gap-3">
              <span className="size-10 rounded-xl bg-navy-50 text-navy grid place-items-center shrink-0"><FileText size={17} /></span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold leading-snug">{d.title}</p>
                <p className="text-[11px] text-muted mt-0.5">{d.category} · {date(d.uploaded_at)}</p>
                {d.description && <p className="text-[11px] text-muted mt-1 line-clamp-2">{d.description}</p>}
                {d.policy_number && <p className="text-[10.5px] text-muted mt-1">Policy {d.policy_number}</p>}
              </div>
              <button onClick={() => api.download(`/portal/documents/${d.id}`, `${d.title}.txt`)} className="p-2 rounded-lg hover:bg-soft" aria-label={`Download ${d.title}`}><Download size={15} /></button>
            </Card>
          ))}
        </div>
      )}
      <Alert tone="info" className="mt-4" title="Private storage">
        Documents are stored privately in production and served through authorised links only. This demo downloads a clearly labelled placeholder file, because no storage credentials are configured.
      </Alert>

      <Modal open={open} onClose={() => setOpen(false)} title="Record an uploaded document"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button form="doc-form" type="submit">Save record</Button></>}>
        <form id="doc-form" onSubmit={upload} className="space-y-3.5">
          <Alert tone="warn">This records document details only. Do not send sensitive documents by ordinary email.</Alert>
          <Field label="Document title" required><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></Field>
          <Field label="Category"><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {['Correspondence', 'Identity', 'Beneficiary forms', 'Claims', 'Other'].map((c) => <option key={c}>{c}</option>)}
          </Select></Field>
          <Field label="Description"><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        </form>
      </Modal>
    </div>
  );
}

const CAT_ICONS = { payments: CreditCard, policy: ShieldCheck, claims: ClipboardList, beneficiaries: Users, security: Lock, support: LifeBuoy, applications: FileText, documents: FolderOpen };

export function PortalNotifications() {
  const [data, setData] = useState(null);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const load = () => api.get('/portal/notifications').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const markRead = async (n) => { await api.post(`/portal/notifications/${n.id}/read`); load(); };
  const readAll = async () => { await api.post('/portal/notifications/read-all'); load(); };
  const setPref = async (key, value) => {
    setData((d) => ({ ...d, preferences: { ...d.preferences, [key]: value } }));
    await api.patch('/portal/preferences', { [key]: value });
    setSaved('Preferences saved.');
  };

  if (!data) return <Card className="p-6"><Skeleton rows={6} /></Card>;
  const list = data.notifications.filter((n) => filter === 'all' ? true : filter === 'unread' ? !n.read : n.category === filter);
  const cats = [...new Set(data.notifications.map((n) => n.category))];

  return (
    <div>
      <PageHeader title="Notifications" sub={`${data.unread} unread of ${data.notifications.length} notices.`}
        actions={<Button variant="outline" size="sm" onClick={readAll}><CheckCheck size={14} /> Mark all read</Button>} />
      {saved && <Alert tone="success" className="mb-3">{saved}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <div className="grid lg:grid-cols-[1.6fr_1fr] gap-4 items-start">
        <Card className="p-4">
          <div className="flex flex-wrap gap-1.5 mb-3">
            {['all', 'unread', ...cats].map((f) => (
              <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}
                className={`rounded-full px-3 py-1.5 text-[11.5px] font-semibold border ${filter === f ? 'bg-navy text-white border-navy' : 'bg-white border-line text-ink/70'}`}>
                {label(f)}
              </button>
            ))}
          </div>
          {list.length === 0 ? <EmptyState icon={Bell} title="Nothing here" /> : (
            <ul className="divide-y divide-line">
              {list.map((n) => {
                const Icon = CAT_ICONS[n.category] || Bell;
                return (
                  <li key={n.id} className={`flex gap-3 py-3 ${!n.read ? '' : 'opacity-70'}`}>
                    <span className={`size-9 rounded-lg grid place-items-center shrink-0 ${n.read ? 'bg-slate-100 text-slate-500' : 'bg-navy-50 text-navy'}`}><Icon size={16} /></span>
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-semibold">{n.title}</p>
                      <p className="text-[12px] text-muted mt-0.5 leading-relaxed">{n.body}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="text-[10.5px] text-muted">{dateTime(n.created_at)}</span>
                        <Badge tone="gray">{label(n.category)}</Badge>
                        {!n.read && <button onClick={() => markRead(n)} className="text-[11px] font-semibold text-green-dark">Mark read</button>}
                      </div>
                    </div>
                    {!n.read && <span className="size-2 rounded-full bg-green mt-2 shrink-0" aria-label="Unread" />}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold">Communication preferences</h2>
          <div className="mt-3 space-y-3">
            <Checkbox label="Email notifications" checked={data.preferences.email} onChange={(e) => setPref('email', e.target.checked)} />
            <Checkbox label="SMS notifications" checked={data.preferences.sms} onChange={(e) => setPref('sms', e.target.checked)} />
            <p className="text-[11px] text-muted">SMS delivery is pending configuration ({data.smsStatus?.replace('_', ' ')}). We never send medical, identity or full financial details in SMS or email.</p>
          </div>
          <div className="mt-4 border-t border-line pt-3">
            <p className="text-[12px] font-semibold">In-app notifications</p>
            <p className="text-[11.5px] text-muted mt-1">Payment reminders, policy updates, claims progress, document notices and security alerts always appear here.</p>
          </div>
        </Card>
      </div>
      <div className="mt-4"><Disclaimer /></div>
    </div>
  );
}
