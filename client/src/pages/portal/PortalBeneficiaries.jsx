import React, { useEffect, useState } from 'react';
import { Users, Plus, Trash2, Info } from 'lucide-react';
import {
  Card, PageHeader, Button, StatusBadge, Badge, Table, Field, Input, Select, Textarea, Modal, Alert,
  EmptyState, Skeleton, Disclaimer, Card as C
} from '../../components/ui.jsx';
import { api, date, label } from '../../lib/api.js';

const emptyRow = { name: '', relationship: '', type: 'primary', allocation: '' };

export default function PortalBeneficiaries() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ policyId: '', changeType: 'allocation_change', details: '', rows: [{ ...emptyRow, allocation: 100 }] });

  const load = () => api.get('/portal/beneficiaries').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const setRow = (i, k, v) => setForm((f) => ({ ...f, rows: f.rows.map((r, idx) => idx === i ? { ...r, [k]: v } : r) }));

  const totals = ['primary', 'contingent'].map((type) => ({
    type, total: form.rows.filter((r) => r.type === type).reduce((s, r) => s + Number(r.allocation || 0), 0)
  }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await api.post('/portal/beneficiary-requests', {
        policyId: Number(form.policyId), changeType: form.changeType, details: form.details,
        allocations: form.rows.filter((r) => r.name.trim()).map((r) => ({ ...r, allocation: Number(r.allocation || 0) }))
      });
      setOpen(false); setNotice(`Request ${res.reference} is recorded and sent for review.`); setForm({ policyId: '', changeType: 'allocation_change', details: '', rows: [{ ...emptyRow, allocation: 100 }] });
      load();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (!data) return <Card className="p-6"><Skeleton rows={6} /></Card>;

  return (
    <div>
      <PageHeader title="Beneficiaries" sub="The people you have named to receive a benefit, and every change request." actions={<Button onClick={() => { setOpen(true); setForm((f) => ({ ...f, policyId: f.policyId || data.policies[0]?.id || '' })); }}><Plus size={15} /> Request a change</Button>} />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}

      <Alert tone="info" className="mb-4" title="How beneficiary changes work">
        {data.rule} Existing records stay in place until the insurer approves the change. We keep a full history, so nothing is overwritten.
      </Alert>

      {data.beneficiaries.length === 0 ? (
        <Card><EmptyState icon={Users} title="No beneficiaries recorded" action={<Button size="sm" onClick={() => setOpen(true)}>Request a designation</Button>}>Beneficiary details appear after the insurer records them.</EmptyState></Card>
      ) : (
        <div className="space-y-3">
          {data.policies.map((p) => {
            const list = data.beneficiaries.filter((b) => b.policyId === p.id);
            if (!list.length) return null;
            const primaryTotal = list.filter((b) => b.type === 'primary').reduce((s, b) => s + b.allocation, 0);
            return (
              <Card key={p.id} className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[14.5px] font-extrabold">{p.plan} · {p.policyNumber}</h2>
                  <Badge tone={primaryTotal === 100 ? 'green' : 'warn'}>Primary total {primaryTotal}%</Badge>
                </div>
                <div className="mt-3">
                  <Table rows={list} columns={[
                    { key: 'name', header: 'Name', render: (b) => <span className="font-semibold">{b.fullName}</span> },
                    { key: 'rel', header: 'Relationship', render: (b) => b.relationship || '—' },
                    { key: 'type', header: 'Type', render: (b) => <Badge tone={b.type === 'primary' ? 'green' : 'gray'}>{label(b.type)}</Badge> },
                    { key: 'alloc', header: 'Allocation', align: 'right', render: (b) => `${b.allocation}%` },
                    { key: 'date', header: 'Designated', render: (b) => date(b.designationDate) },
                    { key: 'status', header: 'Status', render: (b) => <StatusBadge status={b.status} /> }
                  ]} />
                </div>
                <button onClick={() => { setForm((f) => ({ ...f, policyId: p.id })); setOpen(true); }} className="mt-3 text-[12px] font-semibold text-green-dark hover:underline">Request a change for this policy</button>
              </Card>
            );
          })}
        </div>
      )}

      <Card className="p-5 mt-4">
        <h2 className="text-[14.5px] font-extrabold">Change requests</h2>
        {data.requests.length === 0 ? <p className="text-[13px] text-muted mt-2">No change requests yet.</p> : (
          <div className="mt-3 space-y-2.5">
            {data.requests.map((r) => (
              <div key={r.id} className="rounded-xl border border-line p-3.5">
                <div className="flex flex-wrap items-center gap-2 justify-between">
                  <p className="text-[13px] font-bold">{label(r.changeType)} · {r.reference}</p>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-[12px] text-muted mt-1">{r.details}</p>
                <p className="text-[11px] text-muted mt-1">{r.policyNumber} · submitted {date(r.createdAt)}</p>
                {r.allocations?.length > 0 && (
                  <ul className="mt-2 flex flex-wrap gap-1.5">
                    {r.allocations.map((a, i) => <li key={i} className="rounded-md bg-soft px-2 py-1 text-[11px]">{a.name} · {a.type} · {a.allocation}%</li>)}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-muted mt-3">Statuses: submitted, insurer_review, documents_required, approved, declined.</p>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Request a beneficiary change" wide
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button form="ben-form" type="submit" loading={busy}>Submit request</Button></>}>
        <form id="ben-form" onSubmit={submit} className="space-y-3.5">
          <p className="text-[12.5px] text-muted">Your request is sent to the insurer for review. Nothing changes until the insurer approves it, and the current designations stay active in the meantime.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Policy" required><Select value={form.policyId} onChange={(e) => setForm({ ...form, policyId: e.target.value })} required>
              <option value="">Choose a policy</option>{data.policies.map((p) => <option key={p.id} value={p.id}>{p.plan} · {p.policyNumber}</option>)}
            </Select></Field>
            <Field label="Change type"><Select value={form.changeType} onChange={(e) => setForm({ ...form, changeType: e.target.value })}>
              <option value="allocation_change">Change allocations</option>
              <option value="add_beneficiary">Add a beneficiary</option>
              <option value="remove_beneficiary">Remove a beneficiary</option>
              <option value="details_correction">Correct personal details</option>
            </Select></Field>
          </div>
          <Field label="What should change?" required><Textarea value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} placeholder="For example: add my son as a 25% primary beneficiary." required /></Field>
          <div>
            <div className="flex items-center justify-between">
              <p className="text-[13px] font-semibold">Proposed allocations</p>
              <button type="button" onClick={() => setForm((f) => ({ ...f, rows: [...f.rows, { ...emptyRow, allocation: '' }] }))} className="text-[12px] font-semibold text-green-dark inline-flex items-center gap-1"><Plus size={13} /> Add person</button>
            </div>
            <div className="mt-2 space-y-2">
              {form.rows.map((r, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-end">
                  <div className="col-span-5"><Input placeholder="Full name" value={r.name} onChange={(e) => setRow(i, 'name', e.target.value)} aria-label={`Beneficiary ${i + 1} name`} /></div>
                  <div className="col-span-3"><Input placeholder="Relationship" value={r.relationship} onChange={(e) => setRow(i, 'relationship', e.target.value)} aria-label={`Beneficiary ${i + 1} relationship`} /></div>
                  <div className="col-span-2"><Select value={r.type} onChange={(e) => setRow(i, 'type', e.target.value)} aria-label={`Beneficiary ${i + 1} type`}><option value="primary">Primary</option><option value="contingent">Contingent</option></Select></div>
                  <div className="col-span-1"><Input type="number" min="0" max="100" value={r.allocation} onChange={(e) => setRow(i, 'allocation', e.target.value)} aria-label={`Beneficiary ${i + 1} percentage`} /></div>
                  <button type="button" onClick={() => setForm((f) => ({ ...f, rows: f.rows.filter((_, idx) => idx !== i) }))} className="col-span-1 pb-2.5 text-muted hover:text-danger" aria-label={`Remove row ${i + 1}`}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-3 text-[11.5px]">
              {totals.filter((t) => t.total > 0).map((t) => (
                <span key={t.type} className={t.total === 100 ? 'text-green-dark font-semibold' : 'text-warn font-semibold'}>{label(t.type)} total: {t.total}% {t.total !== 100 && '(must total 100%)'}</span>
              ))}
            </div>
          </div>
          <div className="flex gap-2 rounded-lg bg-soft p-2.5 text-[11.5px] text-muted"><Info size={14} className="shrink-0 mt-0.5" /> The insurer may ask for identification or a signed form before it records a change.</div>
        </form>
      </Modal>
      <Disclaimer className="mt-4">Beneficiary rules depend on the insurer and applicable state law. The insurer confirms every beneficiary change.</Disclaimer>
    </div>
  );
}
