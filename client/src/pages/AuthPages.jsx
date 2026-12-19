import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff, CircleCheck, KeyRound, Mail, Info } from 'lucide-react';
import { Logo, Button, Field, Input, Checkbox, Alert, Card } from '../components/ui.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';

const DEMO = [
  ['customer@vitalcare.demo', 'Customer'],
  ['admin@vitalcare.demo', 'Super Admin'],
  ['administrator@vitalcare.demo', 'Administrator'],
  ['agent@vitalcare.demo', 'Insurance Agent'],
  ['claims@vitalcare.demo', 'Claims Officer'],
  ['finance@vitalcare.demo', 'Finance Officer']
];

function AuthShell({ title, sub, children, aside }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      <div className="flex flex-col px-5 sm:px-10 py-8">
        <Link to="/" aria-label="Vital Care Health home"><Logo size={34} withText /></Link>
        <div className="flex-1 flex items-center justify-center py-10">
          <div className="w-full max-w-[420px]">
            <h1 className="text-[28px] font-extrabold leading-tight">{title}</h1>
            {sub && <p className="text-sm text-muted mt-1.5">{sub}</p>}
            <div className="mt-7">{children}</div>
          </div>
        </div>
        <p className="text-[11px] text-muted text-center">© {new Date().getFullYear()} Vital Care Health · Demo environment with fictional data</p>
      </div>
      <div className="hidden lg:block relative">
        <img src="https://images.unsplash.com/photo-1543269865-cbf427effbad?auto=format&fit=crop&w=1400&q=80"
          alt="Four people in a friendly, relaxed conversation at a table" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-navy/90 via-navy/40 to-navy/10" />
        <div className="relative h-full flex flex-col justify-end p-10 text-white">
          <ShieldCheck size={26} className="text-green-300" />
          <p className="text-[26px] leading-snug font-extrabold !text-white mt-3 max-w-sm">Insurance for a Healthier Tomorrow.</p>
          <p className="text-white/75 text-[13.5px] mt-2 max-w-sm">{aside || 'Manage your policies, payments, documents and beneficiaries in one secure place.'}</p>
          <div className="mt-6 flex flex-wrap gap-x-5 gap-y-1.5 text-[11.5px] text-white/60">
            <span>Secure sessions</span><span>Role-based access</span><span>Private documents</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function DemoBox() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-6 rounded-xl border border-dashed border-amber-300 bg-amber-50/70 p-3.5">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 text-[12px] font-bold text-amber-800" aria-expanded={open}>
        <Info size={14} /> Demo accounts (password: Demo!2345)
      </button>
      {open && (
        <ul className="mt-2 space-y-1 text-[11.5px] text-amber-900">
          {DEMO.map(([email, role]) => <li key={email} className="flex justify-between gap-2"><code className="font-mono">{email}</code><span>{role}</span></li>)}
        </ul>
      )}
    </div>
  );
}

export function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '', remember: true });
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) navigate(user.role === 'customer' ? '/portal/dashboard' : user.role === 'insurance_agent' ? '/agent/dashboard' : '/admin/dashboard', { replace: true });
  }, [user, navigate]);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const u = await login(form.email, form.password);
      const target = location.state?.from || (u.role === 'customer' ? '/portal/dashboard' : u.role === 'insurance_agent' ? '/agent/dashboard' : '/admin/dashboard');
      navigate(target, { replace: true });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  return (
    <AuthShell title="Welcome back" sub="Sign in to manage your coverage and account.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Email address" required><Input type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        <Field label="Password" required>
          <div className="relative">
            <Input type={show ? 'text' : 'password'} autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="pr-10" />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
          </div>
        </Field>
        <div className="flex items-center justify-between">
          <Checkbox label="Remember me" checked={form.remember} onChange={(e) => setForm({ ...form, remember: e.target.checked })} />
          <Link to="/forgot-password" className="text-[12.5px] font-semibold text-green-dark">Forgot password?</Link>
        </div>
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" className="w-full" size="lg" loading={busy}>Sign in</Button>
        <p className="text-center text-[13px] text-muted">New to Vital Care Health? <Link to="/register" className="font-semibold text-green-dark">Create an account</Link></p>
      </form>
      <DemoBox />
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ firstName: '', lastName: '', email: '', phone: '', password: '', confirmPassword: '', acceptTerms: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [show, setShow] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const strength = ['length', 'lower', 'upper', 'number', 'symbol'].filter((r) => {
    const v = form.password;
    return { length: v.length >= 10, lower: /[a-z]/.test(v), upper: /[A-Z]/.test(v), number: /\d/.test(v), symbol: /[^A-Za-z0-9]/.test(v) }[r];
  }).length;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const data = await register(form);
      setResult(data);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  if (result) {
    return (
      <AuthShell title="Check your email" sub="One more step to finish your account.">
        <div className="space-y-4">
          <Alert tone="success" title="Account created">We sent a verification message to {form.email}.</Alert>
          {result.verification?.demoLink && (
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">Demo environment</p>
              <p className="text-[12.5px] text-muted mt-1">Email delivery is not configured. Use this link to verify now:</p>
              <Link to={result.verification.demoLink} className="mt-2 inline-block text-[12.5px] font-semibold text-green-dark underline break-all">{result.verification.demoLink}</Link>
            </Card>
          )}
          <Button onClick={() => navigate('/portal/dashboard')} className="w-full" size="lg">Continue to portal</Button>
          <p className="text-[11.5px] text-muted text-center">You can use your account now. Some actions need a verified email address.</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create your account" sub="Apply for coverage, track requests, and manage your policy online."
      aside="Create an account to request information, view documents, and manage payments securely.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" required><Input value={form.firstName} onChange={set('firstName')} autoComplete="given-name" /></Field>
          <Field label="Last name" required><Input value={form.lastName} onChange={set('lastName')} autoComplete="family-name" /></Field>
        </div>
        <Field label="Email address" required><Input type="email" value={form.email} onChange={set('email')} autoComplete="email" /></Field>
        <Field label="Phone number" required><Input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></Field>
        <Field label="Password" required hint="At least 10 characters with upper case, lower case, a number and a symbol.">
          <div className="relative">
            <Input type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete="new-password" className="pr-10" />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted" aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
          </div>
        </Field>
        <div className="flex gap-1" aria-hidden="true">
          {Array.from({ length: 5 }).map((_, i) => <span key={i} className={`h-1 flex-1 rounded-full ${i < strength ? (strength >= 4 ? 'bg-green' : 'bg-amber-400') : 'bg-line'}`} />)}
        </div>
        <Field label="Confirm password" required><Input type={show ? 'text' : 'password'} value={form.confirmPassword} onChange={set('confirmPassword')} autoComplete="new-password" /></Field>
        <Checkbox checked={form.acceptTerms} onChange={set('acceptTerms')}
          label={<span>I accept the <Link to="/terms" className="underline text-green-dark">Terms and Conditions</Link> and <Link to="/privacy-policy" className="underline text-green-dark">Privacy Policy</Link>.</span>} />
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" className="w-full" size="lg" loading={busy}>Create account</Button>
        <p className="text-center text-[13px] text-muted">Already have an account? <Link to="/login" className="font-semibold text-green-dark">Sign in</Link></p>
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try { setSent(await api.post('/auth/forgot-password', { email })); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Reset your password" sub="Enter your email and we will create a reset link.">
      {sent ? (
        <div className="space-y-4">
          <Alert tone="success" title="Check your email">{sent.message}</Alert>
          {sent.token && (
            <Card className="p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">Demo environment</p>
              <p className="text-[12.5px] text-muted mt-1">No email provider is configured. Continue with this link:</p>
              <Link to={sent.demoLink} className="mt-2 inline-block text-[12.5px] font-semibold text-green-dark underline">Set a new password</Link>
            </Card>
          )}
          <Link to="/login" className="block text-center text-[13px] font-semibold text-green-dark">Back to sign in</Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="Email address" required><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" className="w-full" size="lg" loading={busy}>Send reset link</Button>
          <Link to="/login" className="block text-center text-[13px] font-semibold text-green-dark">Back to sign in</Link>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const token = params.get('token') || '';
  const submit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirm) { setError('The passwords do not match.'); return; }
    setBusy(true); setError('');
    try { await api.post('/auth/reset-password', { token, password: form.password }); setDone(true); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <AuthShell title="Set a new password" sub="Choose a strong password you do not use elsewhere.">
      {done ? (
        <div className="space-y-4">
          <Alert tone="success" title="Password changed">Sign in with your new password.</Alert>
          <Button onClick={() => navigate('/login')} className="w-full" size="lg">Go to sign in</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <Field label="New password" required hint="At least 10 characters with upper case, lower case, a number and a symbol."><Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" /></Field>
          <Field label="Confirm new password" required><Input type="password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} autoComplete="new-password" /></Field>
          {!token && <Alert tone="warn">This page needs a reset link. <Link to="/forgot-password" className="underline font-semibold">Request a new one</Link>.</Alert>}
          {error && <Alert tone="danger">{error}</Alert>}
          <Button type="submit" className="w-full" size="lg" loading={busy} disabled={!token}>Update password</Button>
        </form>
      )}
    </AuthShell>
  );
}

export function VerifyEmail() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [state, setState] = useState({ status: 'working', message: '' });

  useEffect(() => {
    if (!token) { setState({ status: 'error', message: 'This link has no verification code.' }); return; }
    api.post('/auth/verify-email', { token })
      .then((d) => setState({ status: 'ok', message: d.message }))
      .catch((e) => setState({ status: 'error', message: e.message }));
  }, [token]);

  return (
    <AuthShell title="Email verification" sub="Confirming your address.">
      {state.status === 'working' && <Alert tone="info">Checking your link…</Alert>}
      {state.status === 'ok' && (
        <div className="space-y-4">
          <Alert tone="success" title="Verified">{state.message}</Alert>
          <Button onClick={() => navigate('/portal/dashboard')} className="w-full" size="lg">Go to my portal</Button>
        </div>
      )}
      {state.status === 'error' && (
        <div className="space-y-4">
          <Alert tone="danger" title="We could not verify this link">{state.message}</Alert>
          <p className="text-[12.5px] text-muted">Sign in and use “Resend verification” in Security settings.</p>
          <Button onClick={() => navigate('/login')} variant="outline" className="w-full">Sign in</Button>
        </div>
      )}
    </AuthShell>
  );
}
