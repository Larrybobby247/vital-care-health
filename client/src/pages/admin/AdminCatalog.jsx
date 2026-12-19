import React, { useEffect, useState } from 'react';
import { Package, Plus, Pencil, Users, Briefcase, ShieldAlert, Check, Eye, EyeOff } from 'lucide-react';
import {
  Card, PageHeader, Button, Input, Select, Field, Textarea, Checkbox, Modal, Alert, Badge, Skeleton,
  Table, EmptyState, StatusBadge, Disclaimer
} from '../../components/ui.jsx';
import { api, money, label, date } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

const blank = {
  name: '', slug: '', positioning: '', description: '', audience: '',
  coverageMin: 100000, coverageMax: 100000, sampleCoverage: 100000, samplePremium: 50,
  benefits: '', eligibility: '', illustrative: true, approvedPricing: false, active: true, visible: true
};

export function AdminProducts() {
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blank);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { can } = useAuth();
  const writable = can('products.write');

  const load = () => api.get('/admin/products').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const openEdit = (p) => {
    setEditing(p);
    setForm({ ...blank, ...p, benefits: (p.benefits || []).join('\n'), eligibility: (p.eligibility || []).join('\n') });
  };

  const save = async () => {
    setBusy(true); setError('');
    const payload = {
      ...form,
      coverageMin: Number(form.coverageMin), coverageMax: Number(form.coverageMax),
      sampleCoverage: Number(form.sampleCoverage), samplePremium: Number(form.samplePremium),
      benefits: form.benefits.split('\n').map((s) => s.trim()).filter(Boolean),
      eligibility: form.eligibility.split('\n').map((s) => s.trim()).filter(Boolean)
    };
    try {
      const res = editing === 'new'
        ? await api.post('/admin/products', payload)
        : await api.patch(`/admin/products/${editing.id}`, payload);
      setNotice(res.message); setEditing(null); load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const quickToggle = async (p, key) => {
    try { await api.patch(`/admin/products/${p.id}`, { [key]: !p[key] }); load(); }
    catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Insurance products" sub="Configure coverage levels, sample prices, visibility and approval state."
        actions={writable && <Button onClick={() => { setEditing('new'); setForm(blank); }}><Plus size={15} /> New product</Button>} />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Alert tone="warn" className="mb-4" title="Illustrative products">These five plans come from a sample guide. Sample premiums must stay marked illustrative until approved carrier pricing is configured. Deactivating a product hides it from the request form and the public site.</Alert>
      {!data ? <Card className="p-6"><Skeleton rows={8} /></Card> : (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.products.map((p) => (
            <Card key={p.id} className="p-4">
              <div className="flex items-start gap-3">
                <span className="size-9 rounded-lg bg-navy-50 text-navy grid place-items-center shrink-0"><Package size={16} /></span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-[14px] font-extrabold">{p.name}</p>
                    {p.illustrative && <Badge tone="warn">Illustrative</Badge>}
                    {p.approvedPricing && <Badge tone="green">Approved pricing</Badge>}
                    {!p.active && <Badge tone="gray">Inactive</Badge>}
                    {p.active && !p.visible && <Badge tone="gray">Hidden</Badge>}
                  </div>
                  <p className="text-[11.5px] text-muted">{p.positioning} · /plans/{p.slug}</p>
                  <p className="text-[12.5px] mt-1.5">Sample {money(p.sampleCoverage)} coverage · {money(p.samplePremium)}/mo</p>
                  <p className="text-[11.5px] text-muted mt-1 line-clamp-2">{p.description}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
                <Button size="sm" variant="outline" onClick={() => openEdit(p)} disabled={!writable}><Pencil size={13} /> Edit</Button>
                <Button size="sm" variant="ghost" onClick={() => quickToggle(p, 'active')} disabled={!writable}>{p.active ? <EyeOff size={13} /> : <Eye size={13} />} {p.active ? 'Deactivate' : 'Activate'}</Button>
                <Button size="sm" variant="ghost" onClick={() => quickToggle(p, 'visible')} disabled={!writable}>{p.visible ? 'Hide from site' : 'Show on site'}</Button>
                <span className="ml-auto text-[10.5px] text-muted">Updated {date(p.updatedAt)}</span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Create product' : `Edit ${form.name}`} wide
        footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={save} loading={busy} disabled={!writable}>Save product</Button></>}>
        <div className="space-y-3.5">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Product name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="URL slug" hint="Leave empty to generate from the name."><Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} /></Field>
            <Field label="Positioning"><Input value={form.positioning} onChange={(e) => setForm({ ...form, positioning: e.target.value })} /></Field>
            <Field label="Intended audience"><Input value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} /></Field>
          </div>
          <Field label="Description"><Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="grid sm:grid-cols-4 gap-3">
            <Field label="Coverage min"><Input type="number" value={form.coverageMin} onChange={(e) => setForm({ ...form, coverageMin: e.target.value })} /></Field>
            <Field label="Coverage max"><Input type="number" value={form.coverageMax} onChange={(e) => setForm({ ...form, coverageMax: e.target.value })} /></Field>
            <Field label="Sample coverage"><Input type="number" value={form.sampleCoverage} onChange={(e) => setForm({ ...form, sampleCoverage: e.target.value })} /></Field>
            <Field label="Sample premium"><Input type="number" value={form.samplePremium} onChange={(e) => setForm({ ...form, samplePremium: e.target.value })} /></Field>
          </div>
          <Field label="Benefits" hint="One per line. Shown on plan pages."><Textarea value={form.benefits} onChange={(e) => setForm({ ...form, benefits: e.target.value })} /></Field>
          <Field label="Eligibility points" hint="One per line."><Textarea value={form.eligibility} onChange={(e) => setForm({ ...form, eligibility: e.target.value })} /></Field>
          <div className="grid sm:grid-cols-2 gap-2.5 rounded-xl border border-line p-3.5">
            <Checkbox label="Mark pricing as illustrative" checked={form.illustrative} onChange={(e) => setForm({ ...form, illustrative: e.target.checked })} />
            <Checkbox label="Approved carrier pricing configured" checked={form.approvedPricing} onChange={(e) => setForm({ ...form, approvedPricing: e.target.checked })} />
            <Checkbox label="Active (available for requests)" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            <Checkbox label="Visible on public website" checked={form.visible} onChange={(e) => setForm({ ...form, visible: e.target.checked })} />
          </div>
          <Alert tone="warn">Do not mark pricing as approved until the issuing insurer confirms the rates in writing. Approved pricing changes what customers see as official information.</Alert>
        </div>
      </Modal>
    </div>
  );
}

export function AdminStaff() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', role: 'customer_support', title: '', password: 'Demo!2345' });
  const { user, can } = useAuth();
  const isSuper = user?.role === 'super_admin';

  const load = () => api.get('/admin/staff').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const invite = async (e) => {
    e.preventDefault();
    try { const r = await api.post('/admin/staff', form); setNotice(r.message); setOpen(false); load(); }
    catch (err) { setError(err.message); }
  };
  const update = async (s, patch) => {
    try { await api.patch(`/admin/staff/${s.id}`, patch); setNotice('Staff access updated.'); load(); }
    catch (e) { setError(e.message); }
  };

  return (
    <div>
      <PageHeader title="Staff and permissions" sub="Role-based access with least privilege. Only a Super Admin can invite staff or change roles."
        actions={isSuper && <Button onClick={() => setOpen(true)}><Plus size={15} /> Invite staff</Button>} />
      {notice && <Alert tone="success" className="mb-3">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Card className="p-4">
        {!data ? <Skeleton rows={6} /> : (
          <Table rows={data.staff} columns={[
            { key: 'name', header: 'Staff member', render: (s) => <div><p className="font-semibold text-[12.5px]">{s.first_name} {s.last_name}</p><p className="text-[11px] text-muted">{s.email}</p></div> },
            { key: 'title', header: 'Title', render: (s) => s.title || '—' },
            { key: 'role', header: 'Role', render: (s) => (
              isSuper ? <Select className="!w-48 !py-1 !text-[12px]" value={s.role} onChange={(e) => update(s, { role: e.target.value })} aria-label={`Role for ${s.first_name}`}>
                {data.roles.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
              </Select> : <Badge tone="navy">{label(s.role)}</Badge>
            ) },
            { key: 'status', header: 'Access', render: (s) => <StatusBadge status={s.status} /> },
            { key: 'act', header: '', align: 'right', render: (s) => isSuper && s.id !== user.id ? (
              <Button size="sm" variant="outline" onClick={() => update(s, { status: s.status === 'active' ? 'suspended' : 'active' })}>{s.status === 'active' ? 'Suspend' : 'Reactivate'}</Button>
            ) : null }
          ]} />
        )}
      </Card>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
        {[['Super Admin', 'Full access, including staff and settings.'], ['Administrator', 'Operations, customers, policies, payments, claims, content.'],
          ['Claims Officer', 'Claims and related documents only.'], ['Finance Officer', 'Payments and reports only.'],
          ['Customer Support', 'Customers and support tickets.'], ['Insurance Agent', 'Assigned customers and applications.'],
          ['Content Manager', 'Website content only, no customer data.']].map(([r, d]) => (
          <Card key={r} className="p-3.5"><p className="text-[12.5px] font-bold flex items-center gap-1.5"><ShieldAlert size={14} className="text-navy" /> {r}</p><p className="text-[11px] text-muted mt-1">{d}</p></Card>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Invite a staff member"
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button><Button form="staff-form" type="submit">Create account</Button></>}>
        <form id="staff-form" onSubmit={invite} className="space-y-3.5">
          <Alert tone="warn">Email delivery is not configured. The invitation is saved to the demo outbox.</Alert>
          <div className="grid grid-cols-2 gap-3">
            <Field label="First name" required><Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} required /></Field>
            <Field label="Last name" required><Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} required /></Field>
          </div>
          <Field label="Work email" required><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role" required><Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>{['administrator', 'insurance_agent', 'claims_officer', 'finance_officer', 'customer_support', 'content_manager', 'super_admin'].map((r) => <option key={r} value={r}>{label(r)}</option>)}</Select></Field>
            <Field label="Job title"><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          </div>
          <Field label="Temporary password" hint="Share it securely. The staff member should change it at first sign-in."><Input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
        </form>
      </Modal>
    </div>
  );
}

export function AdminAgents() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/admin/agents').then(setData).catch((e) => setError(e.message)); }, []);
  return (
    <div>
      <PageHeader title="Agents" sub="Agent records and the applications assigned to them." />
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <Alert tone="warn" className="mb-4" title="Licensing">{data?.note || 'Agent licensing information must be verified.'}</Alert>
      <Card className="p-4">
        {!data ? <Skeleton rows={4} /> : data.agents.length === 0 ? <EmptyState icon={Briefcase} title="No agent records" /> : (
          <Table rows={data.agents} columns={[
            { key: 'name', header: 'Agent', render: (a) => <div><p className="font-semibold text-[12.5px]">{a.first_name} {a.last_name}</p><p className="text-[11px] text-muted">{a.email}</p></div> },
            { key: 'region', header: 'Region', render: (a) => a.region },
            { key: 'lic', header: 'Licence status', render: (a) => <Badge tone="warn">{a.license_status}</Badge> },
            { key: 'apps', header: 'Assigned applications', align: 'right', render: (a) => a.applications },
            { key: 'status', header: 'Access', render: (a) => <StatusBadge status={a.status} /> }
          ]} />
        )}
      </Card>
      <Disclaimer className="mt-4">Commission statements and agent performance figures are not shown until verified data exists.</Disclaimer>
    </div>
  );
}
