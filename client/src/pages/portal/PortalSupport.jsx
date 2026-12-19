import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LifeBuoy, Plus, MessageCircle, Send, ArrowLeft } from 'lucide-react';
import {
  Card, PageHeader, Button, StatusBadge, Field, Input, Select, Textarea, Modal, Alert, EmptyState,
  Skeleton, Badge, Disclaimer
} from '../../components/ui.jsx';
import { api, dateTime } from '../../lib/api.js';

const CATEGORIES = ['General enquiries', 'Policy information', 'Payments', 'Beneficiary changes', 'Claims', 'Documents', 'Account access', 'Technical issues'];

export function PortalSupport() {
  const [tickets, setTickets] = useState(null);
  const [active, setActive] = useState(null);
  const [thread, setThread] = useState(null);
  const [reply, setReply] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ category: CATEGORIES[0], subject: '', message: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [params, setParams] = useSearchParams();

  const load = async () => {
    try {
      const d = await api.get('/portal/tickets');
      setTickets(d.tickets);
      const id = params.get('ticket') || active?.id;
      if (id) openThread(id);
    } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (params.get('open') === 'new') setOpen(true);
  }, [params]);

  const openThread = async (id) => {
    try {
      const d = await api.get(`/portal/tickets/${id}`);
      setActive(d.ticket); setThread(d.messages);
      setParams({ ticket: id }, { replace: true });
    } catch (e) { setError(e.message); }
  };

  const create = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/portal/tickets', form);
      setOpen(false); setNotice(`Ticket ${res.reference} created. Our team will reply here.`);
      setForm({ category: CATEGORIES[0], subject: '', message: '' });
      await load(); openThread(res.id);
    } catch (err) { setError(err.message); }
  };

  const sendReply = async (e) => {
    e.preventDefault();
    if (!reply.trim()) return;
    await api.post(`/portal/tickets/${active.id}/messages`, { body: reply });
    setReply(''); openThread(active.id); load();
  };

  return (
    <div>
      <PageHeader title="Help and support" sub="Secure conversations with our support team about your account, policies, payments and claims."
        actions={<Button onClick={() => setOpen(true)}><Plus size={15} /> New ticket</Button>} />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}

      <div className="grid lg:grid-cols-[0.85fr_1.15fr] gap-4 items-start">
        <Card className="p-3">
          <h2 className="text-[13px] font-extrabold px-2 py-1.5">Your tickets</h2>
          {!tickets ? <div className="p-3"><Skeleton rows={4} /></div> : tickets.length === 0 ? (
            <EmptyState icon={LifeBuoy} title="No tickets yet" action={<Button size="sm" onClick={() => setOpen(true)}>Create a ticket</Button>} />
          ) : (
            <ul className="divide-y divide-line">
              {tickets.map((t) => (
                <li key={t.id}>
                  <button onClick={() => openThread(t.id)} className={`w-full text-left px-2.5 py-3 rounded-lg hover:bg-soft ${active?.id === t.id ? 'bg-soft' : ''}`}>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[12.5px] font-semibold truncate">{t.subject}</p>
                      <StatusBadge status={t.status} />
                    </div>
                    <p className="text-[11px] text-muted mt-0.5">{t.reference} · {t.category}</p>
                    <p className="text-[11px] text-muted">{dateTime(t.updated_at)} · {t.message_count} message{t.message_count === 1 ? '' : 's'}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5 min-h-[380px]">
          {!active ? (
            <div className="h-full grid place-items-center text-center py-16">
              <div><MessageCircle size={26} className="mx-auto text-muted" /><p className="font-semibold mt-2">Select a conversation</p><p className="text-[12.5px] text-muted mt-1">Or create a new ticket to start one.</p></div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
                <div>
                  <h2 className="text-[15px] font-extrabold">{active.subject}</h2>
                  <p className="text-[11.5px] text-muted">{active.reference} · {active.category} · opened {dateTime(active.created_at)}</p>
                </div>
                <StatusBadge status={active.status} />
              </div>
              <div className="mt-4 space-y-3 max-h-[420px] overflow-y-auto pr-1">
                {thread?.map((m) => (
                  <div key={m.id} className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-[12.5px] ${m.is_staff ? 'bg-navy-50 mr-auto' : 'bg-green-50 ml-auto'}`}>
                    <p className="font-bold text-[11px] mb-1">{m.is_staff ? `${m.author_name} · Vital Care Health` : 'You'}</p>
                    <p className="leading-relaxed whitespace-pre-wrap">{m.body}</p>
                    <p className="text-[10px] text-muted mt-1">{dateTime(m.created_at)}</p>
                  </div>
                ))}
              </div>
              <form onSubmit={sendReply} className="mt-4 border-t border-line pt-3">
                <Field label="Reply"><Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write your reply…" className="min-h-[80px]" /></Field>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] text-muted">Do not include passwords or full card numbers.</p>
                  <Button type="submit" size="sm"><Send size={14} /> Send reply</Button>
                </div>
              </form>
            </>
          )}
        </Card>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Create a support ticket"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button form="ticket-form" type="submit">Create ticket</Button></>}>
        <form id="ticket-form" onSubmit={create} className="space-y-3.5">
          <Field label="Category" required><Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
          <Field label="Subject" required><Input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required /></Field>
          <Field label="How can we help?" required><Textarea value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required /></Field>
        </form>
      </Modal>
      <Disclaimer className="mt-4">Support replies are recorded in the portal. Email notifications about replies are saved to the demo outbox until an email provider is configured.</Disclaimer>
    </div>
  );
}

export function PortalMessages() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/portal/messages').then(setData).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="Messages" sub="Secure conversations grouped by support ticket." />
      {error && <Alert tone="danger">{error}</Alert>}
      <Alert tone="info" className="mb-4">{data?.note || 'Loading…'}</Alert>
      {!data ? <Card className="p-6"><Skeleton rows={5} /></Card> : data.conversations.length === 0 ? (
        <Card><EmptyState icon={MessageCircle} title="No messages" action={<Link to="/portal/support?open=new">Start a conversation</Link>} /></Card>
      ) : (
        <div className="space-y-2.5">
          {data.conversations.map((c) => (
            <Link key={c.id} to={`/portal/support?ticket=${c.id}`} className="card p-4 flex items-center gap-3 hover:border-green/50 block">
              <span className="size-9 rounded-full bg-navy-50 text-navy grid place-items-center shrink-0"><MessageCircle size={16} /></span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2"><p className="text-[13px] font-bold">{c.subject}</p>{c.fromStaff && <Badge tone="green">Staff reply</Badge>}</div>
                <p className="text-[11.5px] text-muted truncate">{c.preview}</p>
                <p className="text-[10.5px] text-muted mt-0.5">{c.reference} · {dateTime(c.updatedAt)}</p>
              </div>
              <StatusBadge status={c.status} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
