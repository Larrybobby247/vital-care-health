import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ClipboardList, ArrowLeft, Upload, FileText, CheckCircle2, Clock, CircleAlert, Download, Send
} from 'lucide-react';
import {
  Card, PageHeader, Button, LinkButton, StatusBadge, Table, Field, Input, Select, Textarea, Checkbox,
  Alert, EmptyState, Skeleton, Badge, Disclaimer, Modal
} from '../../components/ui.jsx';
import { api, date, label } from '../../lib/api.js';

const STAGES = ['submitted', 'under_review', 'documents_required', 'processing', 'approved', 'payment_processing', 'paid'];

export function PortalClaims() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/portal/claims').then(setData).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="Claims" sub="Submit and track a claim. The issuing insurer makes every claim decision."
        actions={<LinkButton to="/portal/claims/new"><ClipboardList size={15} /> Submit a claim</LinkButton>} />
      {error && <Alert tone="danger">{error}</Alert>}
      <Alert tone="info" className="mb-4" title="Important">{data?.disclaimer || 'Claims are decided by the insurer.'}</Alert>
      {!data ? <Card className="p-6"><Skeleton rows={5} /></Card> : data.claims.length === 0 ? (
        <Card><EmptyState icon={ClipboardList} title="No claims on your account" action={<LinkButton to="/portal/claims/new" size="sm">Start a claim</LinkButton>}>
          You can start a claim if the insured person has died and the policy is in force.
        </EmptyState></Card>
      ) : (
        <div className="space-y-3">
          {data.claims.map((c) => (
            <Card key={c.id} className="p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="size-9 rounded-lg bg-navy-50 text-navy grid place-items-center"><ClipboardList size={16} /></span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13.5px] font-bold">{c.reference}</p>
                    <StatusBadge status={c.status} />
                  </div>
                  <p className="text-[11.5px] text-muted mt-0.5">Policy {c.policyNumber || '—'} · Claimant {c.claimantName} · Submitted {date(c.createdAt)}</p>
                  <p className="text-[12px] text-ink/75 mt-1.5">{c.latestUpdate}</p>
                </div>
                <LinkButton to={`/portal/claims/${c.id}`} size="sm" variant="outline">View details</LinkButton>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Disclaimer className="mt-4" />
    </div>
  );
}

export function ClaimNew() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({ policyId: '', claimantName: '', relationship: '', contactEmail: '', contactPhone: '', dateOfDeath: '', notes: '', confirmTruth: false });
  const [docs, setDocs] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => { api.get('/portal/claims').then((d) => { setData(d); setForm((f) => ({ ...f, policyId: d.policies[0]?.id || '' })); }).catch((e) => setError(e.message)); }, []);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const addFiles = (e) => {
    const files = Array.from(e.target.files || []);
    setDocs((d) => [...d, ...files.map((f) => ({ name: f.name, size: f.size, category: 'Supporting document' }))].slice(0, 10));
    e.target.value = '';
  };

  const submit = async () => {
    if (!form.confirmTruth) return setError('Confirm the information is complete and accurate.');
    setBusy(true); setError('');
    try {
      const res = await api.post('/portal/claims', { ...form, documents: docs });
      navigate(`/portal/claims/${res.id}?new=1`);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  if (error && !data) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Card className="p-6"><Skeleton rows={7} /></Card>;

  return (
    <div>
      <Link to="/portal/claims" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted hover:text-navy mb-3"><ArrowLeft size={14} /> All claims</Link>
      <PageHeader title="Submit a claim" sub="Guided claim submission. You can save nothing yet — complete all steps to send." />
      <div className="grid lg:grid-cols-[1.6fr_1fr] gap-6 items-start">
        <Card className="p-5 sm:p-6">
          <ol className="flex gap-1.5 mb-5">
            {['Claim details', 'Documents', 'Review and send'].map((s, i) => (
              <li key={s} className="flex-1"><div className={`h-1.5 rounded-full ${i <= step ? 'bg-green' : 'bg-line'}`} /><p className={`mt-1.5 text-[11px] font-semibold ${i === step ? 'text-navy' : 'text-muted'}`}>{i + 1}. {s}</p></li>
            ))}
          </ol>

          {step === 0 && (
            <div className="space-y-4">
              <Field label="Policy" required><Select value={form.policyId} onChange={set('policyId')} required>
                <option value="">Choose a policy</option>
                {data.policies.map((p) => <option key={p.id} value={p.id}>{p.plan} · {p.policyNumber} ({label(p.status)})</option>)}
              </Select></Field>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Claimant full name" required><Input value={form.claimantName} onChange={set('claimantName')} /></Field>
                <Field label="Relationship to insured" required><Input value={form.relationship} onChange={set('relationship')} placeholder="Spouse, child, parent…" /></Field>
                <Field label="Contact email" required><Input type="email" value={form.contactEmail} onChange={set('contactEmail')} /></Field>
                <Field label="Contact phone"><Input type="tel" value={form.contactPhone} onChange={set('contactPhone')} /></Field>
                <Field label="Date of death" required><Input type="date" value={form.dateOfDeath} onChange={set('dateOfDeath')} max={new Date().toISOString().slice(0, 10)} /></Field>
              </div>
              <Field label="Additional information (optional)" hint="Do not include medical record numbers."><Textarea value={form.notes} onChange={set('notes')} /></Field>
              <div className="flex justify-end"><Button onClick={() => { if (!form.policyId || !form.claimantName || !form.relationship || !form.dateOfDeath) return setError('Complete the required fields.'); setError(''); setStep(1); }}>Continue</Button></div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <Alert tone="info" title="Supporting documents">The insurer usually needs a certified death certificate first. You can add more documents later. Document storage is private in production.</Alert>
              <button onClick={() => fileRef.current?.click()} className="w-full rounded-xl border-2 border-dashed border-line hover:border-green/60 hover:bg-green-50/30 p-6 text-center transition-colors">
                <Upload size={20} className="mx-auto text-navy" />
                <p className="text-[13px] font-semibold mt-2">Choose files to record</p>
                <p className="text-[11.5px] text-muted mt-0.5">Death certificate, ID, beneficiary documents. Max 10 files.</p>
              </button>
              <input ref={fileRef} type="file" multiple className="sr-only" onChange={addFiles} aria-label="Upload supporting documents" />
              {docs.length > 0 && (
                <ul className="space-y-2">
                  {docs.map((d, i) => (
                    <li key={i} className="flex items-center gap-2.5 rounded-lg border border-line p-2.5">
                      <FileText size={15} className="text-navy" />
                      <span className="text-[12.5px] flex-1 truncate">{d.name}</span>
                      <span className="text-[11px] text-muted">{Math.round(d.size / 1024)} KB</span>
                      <Select value={d.category} onChange={(e) => setDocs(docs.map((x, idx) => idx === i ? { ...x, category: e.target.value } : x))} className="!w-44 !py-1 !text-[11.5px]" aria-label={`Category for ${d.name}`}>
                        {['Death certificate', 'Identity document', 'Beneficiary documentation', 'Supporting document'].map((c) => <option key={c}>{c}</option>)}
                      </Select>
                      <button onClick={() => setDocs(docs.filter((_, idx) => idx !== i))} className="text-[11px] text-danger font-semibold" aria-label={`Remove ${d.name}`}>Remove</button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="text-[11px] text-muted">Demo note: file contents are not uploaded in this environment. Only the file name, size and category are recorded.</p>
              <div className="flex justify-between"><Button variant="outline" onClick={() => setStep(0)}>Back</Button><Button onClick={() => setStep(2)}>Continue</Button></div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-2.5">
                {[['Policy', data.policies.find((p) => String(p.id) === String(form.policyId))?.policyNumber], ['Claimant', form.claimantName],
                  ['Relationship', form.relationship], ['Date of death', form.dateOfDeath], ['Email', form.contactEmail], ['Phone', form.contactPhone || '—'],
                  ['Documents recorded', docs.length]].map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-line px-3 py-2"><p className="text-[10px] uppercase font-bold tracking-wide text-muted">{k}</p><p className="text-[12.5px]">{v || '—'}</p></div>
                ))}
              </div>
              <Checkbox checked={form.confirmTruth} onChange={set('confirmTruth')} label="I confirm the information is complete and accurate to the best of my knowledge. I understand the insurer decides the claim and that approval or payment is not guaranteed." />
              {error && <Alert tone="danger">{error}</Alert>}
              <div className="flex justify-between"><Button variant="outline" onClick={() => setStep(1)}>Back</Button><Button onClick={submit} loading={busy}>Send claim</Button></div>
            </div>
          )}
        </Card>
        <aside className="space-y-4">
          <Card className="p-5">
            <p className="text-[13px] font-bold">What happens after you send</p>
            <ol className="mt-2.5 space-y-2 text-[12px] text-muted">
              <li>1. We create a claim reference and notify the claims team.</li>
              <li>2. A claims officer reviews the documents.</li>
              <li>3. The insurer may request more information.</li>
              <li>4. The insurer records its decision.</li>
              <li>5. You receive updates in your portal.</li>
            </ol>
          </Card>
          <Alert tone="warn" title="Do not send originals">Keep original documents. Upload copies only.</Alert>
        </aside>
      </div>
    </div>
  );
}

export function ClaimDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [docs, setDocs] = useState([]);
  const [notice, setNotice] = useState('');
  const fileRef = useRef(null);

  const load = () => api.get(`/portal/claims/${id}`).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]);

  const addFiles = async () => {
    if (!docs.length) return;
    try {
      await api.post(`/portal/tickets`, { category: 'Claims', subject: `Additional documents for claim ${data.claim.reference}`, message: `Please attach the following documents, recorded in this demo: ${docs.map((d) => d.name).join(', ')}` });
      setNotice('Document names were recorded in a secure request to the claims team. File storage is pending configuration, so the files were not uploaded.');
      setOpen(false); setDocs([]);
    } catch (e) { setNotice(e.message); }
  };

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <Card className="p-6"><Skeleton rows={8} /></Card>;
  const c = data.claim;
  const stageIndex = STAGES.indexOf(c.status);

  return (
    <div>
      <Link to="/portal/claims" className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-muted hover:text-navy mb-3"><ArrowLeft size={14} /> All claims</Link>
      <PageHeader title={`Claim ${c.reference}`} sub={`Policy ${c.policyNumber || '—'} · Submitted ${date(c.createdAt)}`}
        actions={<StatusBadge status={c.status} />} />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}

      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-4">
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14.5px] font-extrabold">Claim progress</h2>
            <ol className="mt-4 grid grid-cols-7 gap-1">
              {data.stages.filter((s) => s.key !== 'paid' || c.status === 'paid').map((s, i) => {
                const reached = stageIndex >= STAGES.indexOf(s.key) && !['declined', 'denied'].includes(c.status);
                const isNow = s.key === c.status;
                return (
                  <li key={s.key} className="text-center">
                    <div className={`mx-auto size-7 rounded-full grid place-items-center text-[10px] font-bold border-2 ${isNow ? 'border-green bg-green text-white' : reached ? 'border-green bg-green-50 text-green-dark' : 'border-line bg-white text-muted'}`}>
                      {reached ? <CheckCircle2 size={14} /> : i + 1}
                    </div>
                    <p className={`mt-1 text-[9.5px] leading-tight ${isNow ? 'font-bold text-navy' : 'text-muted'}`}>{s.label}</p>
                  </li>
                );
              })}
            </ol>
            {['declined', 'denied'].includes(c.status) && <Alert tone="danger" className="mt-4" title="Claim not approved">The insurer did not approve this claim. Contact support if you have questions about the decision.</Alert>}
            {c.latestUpdate && <div className="mt-4 rounded-xl bg-soft p-3.5"><p className="text-[11px] font-bold uppercase tracking-wide text-muted">Latest update</p><p className="text-[13px] mt-1">{c.latestUpdate}</p><p className="text-[11px] text-muted mt-1">{date(c.updatedAt, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</p></div>}
          </Card>

          <Card className="p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14.5px] font-extrabold">Documents</h2>
              <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Upload size={14} /> Add documents</Button>
            </div>
            {data.documents.length === 0 ? <p className="text-[13px] text-muted mt-2">No documents recorded yet.</p> : (
              <ul className="mt-3 space-y-2">
                {data.documents.map((d) => (
                  <li key={d.id} className="flex items-center gap-2.5 rounded-lg border border-line p-2.5">
                    <FileText size={15} className="text-navy" />
                    <div className="flex-1 min-w-0"><p className="text-[12.5px] font-medium truncate">{d.name}</p><p className="text-[11px] text-muted">{d.category} · {date(d.uploaded_at)}</p></div>
                    <Badge tone="gray">Demo</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-[14.5px] font-extrabold">Activity timeline</h2>
            {data.timeline.length === 0 ? <p className="text-[13px] text-muted mt-2">No recorded activity yet.</p> : (
              <ol className="mt-3 space-y-3">
                {data.timeline.map((t, i) => (
                  <li key={i} className="flex gap-3"><span className="mt-1 size-2 rounded-full bg-green shrink-0" /><div><p className="text-[12.5px] font-medium">{label(t.action)}</p><p className="text-[11.5px] text-muted">{t.details}</p><p className="text-[11px] text-muted">{date(t.date, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</p></div></li>
                ))}
              </ol>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14.5px] font-extrabold">Claim information</h2>
            <dl className="mt-3 space-y-2 text-[12.5px]">
              {[['Reference', c.reference], ['Policy', c.policyNumber || '—'], ['Claimant', c.claimantName], ['Relationship', c.relationship],
                ['Date of death', date(c.dateOfDeath)], ['Contact email', c.contactEmail], ['Contact phone', c.contactPhone || '—'],
                ['Claims officer', c.officer || 'Not yet assigned'], ['Insurer decision', c.insurerDecision || 'Awaiting insurer']].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 border-b border-line/60 pb-1.5"><dt className="text-muted">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>
              ))}
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="text-[14px] font-extrabold">Need help?</h2>
            <p className="text-[12.5px] text-muted mt-1.5">Send a secure message to our support team about this claim.</p>
            <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => setOpen(true)}><Send size={14} /> Contact claims team</Button>
          </Card>
          <Alert tone="warn" title="Decision source">Only the insurer can approve a claim or pay a benefit. This page tracks your claim and records the insurer’s decision.</Alert>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Add claim documents"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button onClick={addFiles}>Record documents</Button></>}>
        <div className="space-y-3">
          <Alert tone="info">File storage is pending configuration. In this demo we record file names and notify the claims team; the files themselves are not uploaded.</Alert>
          <button onClick={() => fileRef.current?.click()} className="w-full rounded-xl border-2 border-dashed border-line p-5 text-center hover:border-green/60">
            <Upload size={18} className="mx-auto text-navy" /><p className="text-[12.5px] font-semibold mt-1.5">Choose files</p>
          </button>
          <input ref={fileRef} type="file" multiple className="sr-only" onChange={(e) => { setDocs(Array.from(e.target.files || []).map((f) => ({ name: f.name, size: f.size }))); e.target.value = ''; }} aria-label="Choose claim documents" />
          {docs.length > 0 && <ul className="space-y-1.5 text-[12.5px]">{docs.map((d) => <li key={d.name} className="flex items-center gap-2 rounded-lg bg-soft px-2.5 py-1.5"><FileText size={14} />{d.name}</li>)}</ul>}
        </div>
      </Modal>
    </div>
  );
}
