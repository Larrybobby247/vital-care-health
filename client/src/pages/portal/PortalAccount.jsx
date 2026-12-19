import React, { useEffect, useState } from 'react';
import { User, Lock, Settings, ShieldCheck, Monitor, LogOut, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  Card, PageHeader, Button, Field, Input, Select, Checkbox, Alert, Skeleton, Badge, Disclaimer, Modal, Textarea
} from '../../components/ui.jsx';
import { api, dateTime, date } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

export function PortalProfile() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { refresh } = useAuth();

  useEffect(() => {
    api.get('/portal/profile').then((d) => {
      setData(d);
      setForm({
        firstName: d.user.firstName, lastName: d.user.lastName, phone: d.user.phone || '',
        dateOfBirth: d.profile?.date_of_birth || '', address: d.profile?.address || '', city: d.profile?.city || '',
        state: d.profile?.state || 'NY', zip: d.profile?.zip || ''
      });
    }).catch((e) => setError(e.message));
  }, []);

  const save = async (e) => {
    e.preventDefault(); setBusy(true); setMsg(''); setError('');
    try { const r = await api.patch('/auth/profile', form); setMsg(r.message); await refresh(); api.get('/portal/profile').then(setData); }
    catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (!data || !form) return <Card className="p-6"><Skeleton rows={7} /></Card>;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div>
      <PageHeader title="Profile" sub="Your personal details. Sensitive changes need extra verification." />
      {!data.user.emailVerified && <Alert tone="warn" className="mb-4" title="Email not verified">Verify your email in <a href="/portal/security" className="underline font-semibold">Security</a> to unlock all account features.</Alert>}
      {msg && <Alert tone="success" className="mb-4">{msg}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-4 items-start">
        <Card className="p-5">
          <form onSubmit={save} className="space-y-4">
            <h2 className="text-[14.5px] font-extrabold">Personal details</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="First name" required><Input value={form.firstName} onChange={set('firstName')} /></Field>
              <Field label="Last name" required><Input value={form.lastName} onChange={set('lastName')} /></Field>
              <Field label="Email" hint="Change this in Security, with verification."><Input value={data.user.email} disabled /></Field>
              <Field label="Phone number" required><Input value={form.phone} onChange={set('phone')} /></Field>
              <Field label="Date of birth"><Input type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} /></Field>
              <Field label="State"><Select value={form.state} onChange={set('state')}>{['NY', 'NJ', 'CT', 'PA', 'MA', 'Other'].map((s) => <option key={s}>{s}</option>)}</Select></Field>
            </div>
            <Field label="Residential address"><Input value={form.address} onChange={set('address')} /></Field>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="City"><Input value={form.city} onChange={set('city')} /></Field>
              <Field label="ZIP code"><Input value={form.zip} onChange={set('zip')} maxLength={5} /></Field>
            </div>
            <Button type="submit" loading={busy}>Save changes</Button>
          </form>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14px] font-extrabold">Account</h2>
            <dl className="mt-2.5 space-y-2 text-[12.5px]">
              <div className="flex justify-between"><dt className="text-muted">Customer since</dt><dd className="font-semibold">{date(data.user.createdAt)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Email verified</dt><dd className="font-semibold">{data.user.emailVerified ? 'Yes' : 'No'}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Profile complete</dt><dd className="font-semibold">{data.profile?.profile_complete ? 'Yes' : 'Not yet'}</dd></div>
            </dl>
          </Card>
          <Card className="p-5">
            <h2 className="text-[14px] font-extrabold">Consent records</h2>
            <ul className="mt-2 space-y-2">
              {data.consents.map((c) => (
                <li key={c.id} className="flex items-start gap-2 text-[12px]"><CheckCircle2 size={14} className="text-green mt-0.5" /><div><p className="font-semibold">{c.kind.replace(/_/g, ' ')}</p><p className="text-muted text-[11px]">Accepted {date(c.accepted_at)} · version {c.version}</p></div></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function PortalSecurity() {
  const [data, setData] = useState(null);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [email, setEmail] = useState('');
  const [emailPw, setEmailPw] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [emailOpen, setEmailOpen] = useState(false);
  const { refresh, user } = useAuth();

  const load = () => api.get('/auth/security').then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const changePw = async (e) => {
    e.preventDefault(); setError(''); setNotice('');
    if (pw.newPassword !== pw.confirm) return setError('The new passwords do not match.');
    try { const r = await api.post('/auth/change-password', { currentPassword: pw.currentPassword, newPassword: pw.newPassword }); setNotice(r.message); setPw({ currentPassword: '', newPassword: '', confirm: '' }); }
    catch (err) { setError(err.message); }
  };

  const changeEmail = async (e) => {
    e.preventDefault(); setError(''); setNotice('');
    try {
      const r = await api.post('/auth/change-email', { email, password: emailPw });
      setNotice(r.demoLink ? `${r.message} Demo verification link: ${r.demoLink}` : r.message);
      setEmailOpen(false); setEmail(''); setEmailPw(''); refresh();
    } catch (err) { setError(err.message); }
  };

  const toggleMfa = async () => {
    const r = await api.post('/auth/mfa', { enabled: !data.mfaEnabled });
    setNotice(r.message); load();
  };

  if (!data) return <Card className="p-6"><Skeleton rows={6} /></Card>;

  return (
    <div>
      <PageHeader title="Security" sub="Password, sessions and account protection." />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <h2 className="text-[14.5px] font-extrabold flex items-center gap-2"><Lock size={16} className="text-green" /> Change password</h2>
          <form onSubmit={changePw} className="mt-3 space-y-3">
            <Field label="Current password" required><Input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} autoComplete="current-password" /></Field>
            <Field label="New password" required hint="At least 10 characters with upper case, lower case, a number and a symbol."><Input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} autoComplete="new-password" /></Field>
            <Field label="Confirm new password" required><Input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} autoComplete="new-password" /></Field>
            <Button type="submit" size="sm">Update password</Button>
          </form>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[14.5px] font-extrabold flex items-center gap-2"><ShieldCheck size={16} className="text-green" /> Email and phone</h2>
            <p className="text-[12.5px] text-muted mt-1.5">{user?.email} · {user?.emailVerified ? 'Verified' : 'Not verified'}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setEmailOpen(true)}>Change email</Button>
              {!user?.emailVerified && <Button variant="outline" size="sm" onClick={async () => { const r = await api.post('/auth/resend-verification'); setNotice(r.demoLink ? `Verification link: ${r.demoLink}` : r.message); }}>Resend verification</Button>}
            </div>
            <p className="text-[11px] text-muted mt-2">Phone changes use the same verification flow. SMS delivery is pending configuration.</p>
          </Card>

          <Card className="p-5">
            <h2 className="text-[14.5px] font-extrabold flex items-center gap-2"><ShieldCheck size={16} className="text-green" /> Multi-factor authentication</h2>
            <p className="text-[12.5px] text-muted mt-1.5">Add a second step at sign-in. Status: <Badge tone={data.mfaEnabled ? 'green' : 'gray'}>{data.mfaEnabled ? 'Preference on' : 'Off'}</Badge></p>
            <p className="text-[11px] text-amber-700 bg-amber-50 rounded-md p-2 mt-2">A multi-factor provider is not configured ({data.mfaIntegration.replace('_', ' ')}). The preference is saved, but codes are not sent yet.</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={toggleMfa}>{data.mfaEnabled ? 'Turn off preference' : 'Turn on preference'}</Button>
          </Card>
        </div>

        <Card className="p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[14.5px] font-extrabold flex items-center gap-2"><Monitor size={16} className="text-green" /> Active sessions</h2>
            <Button variant="outline" size="sm" onClick={async () => { await api.post('/auth/sessions/revoke-others', {}); setNotice('Other sessions signed out.'); load(); }}><LogOut size={14} /> Sign out other sessions</Button>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {data.sessions.map((s) => (
              <li key={s.id} className="py-2.5 flex flex-wrap items-center gap-2 justify-between text-[12px]">
                <div><p className="font-semibold">{s.user_agent?.slice(0, 70) || 'Unknown device'}</p><p className="text-muted text-[11px]">IP {s.ip} · started {dateTime(s.created_at)} · last seen {dateTime(s.last_seen)}</p></div>
                <Badge tone="gray">Active</Badge>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Modal open={emailOpen} onClose={() => setEmailOpen(false)} title="Change your email address"
        footer={<><Button variant="ghost" onClick={() => setEmailOpen(false)}>Cancel</Button><Button form="email-form" type="submit">Send verification</Button></>}>
        <form id="email-form" onSubmit={changeEmail} className="space-y-3.5">
          <Alert tone="info">The new address must be verified before it becomes your sign-in email.</Alert>
          <Field label="New email address" required><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
          <Field label="Current password" required><Input type="password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} required /></Field>
        </form>
      </Modal>
    </div>
  );
}

export function PortalSettings() {
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [closeOpen, setCloseOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [prefs, setPrefs] = useState({ email: true, sms: false });

  useEffect(() => {
    api.get('/portal/profile').then((d) => { setData(d); setPrefs(d.preferences); }).catch((e) => setError(e.message));
  }, []);

  const savePrefs = async (next) => {
    setPrefs(next);
    await api.patch('/portal/preferences', next);
    setNotice('Preferences saved.');
  };

  const requestClose = async () => {
    try {
      const r = await api.post('/auth/close-request', { reason });
      setNotice(`${r.message} Reference: ${r.reference}`);
      setCloseOpen(false); setReason('');
    } catch (e) { setError(e.message); }
  };

  if (!data) return <Card className="p-6"><Skeleton rows={5} /></Card>;

  return (
    <div>
      <PageHeader title="Settings" sub="Communication, privacy and account preferences." />
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {error && <Alert tone="danger" className="mb-4">{error}</Alert>}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card className="p-5">
          <h2 className="text-[14.5px] font-extrabold flex items-center gap-2"><Settings size={16} className="text-green" /> Communication</h2>
          <div className="mt-3 space-y-3">
            <Checkbox label="Send me email notifications about my account" checked={prefs.email} onChange={(e) => savePrefs({ ...prefs, email: e.target.checked })} />
            <Checkbox label="Send me SMS notifications where available" checked={prefs.sms} onChange={(e) => savePrefs({ ...prefs, sms: e.target.checked })} />
          </div>
          <p className="text-[11px] text-muted mt-3">Email and SMS delivery are pending configuration. In-app notifications always work.</p>
        </Card>
        <Card className="p-5">
          <h2 className="text-[14.5px] font-extrabold flex items-center gap-2"><User size={16} className="text-green" /> Privacy preferences</h2>
          <ul className="mt-3 space-y-2 text-[12px] text-muted">
            <li>• Your documents are private and available only to you and authorised staff.</li>
            <li>• We keep audit records of access to sensitive records.</li>
            <li>• <a href="/privacy-policy" className="underline font-semibold">Read the Privacy Policy</a></li>
          </ul>
        </Card>
        <Card className="p-5 lg:col-span-2 border-red-200">
          <h2 className="text-[14.5px] font-extrabold flex items-center gap-2 text-danger"><AlertTriangle size={16} /> Account closure</h2>
          <p className="text-[12.5px] text-muted mt-1.5">A closure request creates a support ticket. We contact you before anything changes, because policy records and legal retention rules may require your account to stay open.</p>
          <Button variant="danger" size="sm" className="mt-3" onClick={() => setCloseOpen(true)}>Request account closure</Button>
        </Card>
      </div>

      <Modal open={closeOpen} onClose={() => setCloseOpen(false)} title="Request account closure"
        footer={<><Button variant="ghost" onClick={() => setCloseOpen(false)}>Cancel</Button><Button variant="danger" onClick={requestClose}>Send request</Button></>}>
        <Field label="Reason (optional)"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <p className="text-[11.5px] text-muted mt-2">Your account is not closed automatically. Support reviews the request with you first.</p>
      </Modal>
      <Disclaimer className="mt-4">Demo environment. No request creates a real legal obligation.</Disclaimer>
    </div>
  );
}
