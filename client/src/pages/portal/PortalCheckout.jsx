import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { CreditCard, ShieldCheck, CheckCircle2, Lock } from 'lucide-react';
import { Card, Button, Badge, Alert, Skeleton, Logo, Disclaimer } from '../../components/ui.jsx';
import { api, money } from '../../lib/api.js';
import { useAuth } from '../../lib/auth.jsx';

function CheckoutShell({ children }) {
  return (
    <div className="min-h-screen bg-soft">
      <header className="bg-white border-b border-line">
        <div className="container-page h-[70px] flex items-center justify-between">
          <Link to="/" aria-label="Vital Care Health home"><Logo size={34} withText /></Link>
          <Link to="/portal/support" className="text-[13px] font-semibold text-green-dark">Need help?</Link>
        </div>
      </header>
      <main className="container-page py-10 max-w-3xl">{children}</main>
    </div>
  );
}

export function PlanCheckout() {
  const { user, refresh } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const planFromUrl = params.get('plan') || '';
  const canceled = params.get('canceled') === '1';
  const [products, setProducts] = useState([]);
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(planFromUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/public/products'), api.get('/billing/status')])
      .then(([p, s]) => {
        setProducts(p.products);
        setStatus(s);
        if (!selected && p.products[0]) setSelected(p.products[0].slug);
        if (s.activePlan) refresh();
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (status?.activePlan) navigate('/portal/dashboard', { replace: true });
  }, [status, navigate]);

  const plan = products.find((p) => p.slug === selected);
  const pay = async () => {
    if (!plan) return;
    setBusy(true); setError('');
    try {
      const res = await api.post('/billing/checkout', { planSlug: plan.slug });
      if (res.url) window.location.href = res.url;
      else setError('Could not start checkout. Please try again.');
    } catch (e) { setError(e.message); setBusy(false); }
  };

  if (loading) return <CheckoutShell><Card className="p-8"><Skeleton rows={8} /></Card></CheckoutShell>;

  return (
    <CheckoutShell>
      <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-green"><ShieldCheck size={15} /> Secure checkout</div>
      <h1 className="text-[30px] font-extrabold mt-2">Activate your plan</h1>
      <p className="text-muted text-sm mt-1.5">
        Hello {user?.firstName}. {user?.emailVerified ? 'Your email is verified.' : 'Your email is not verified yet.'} Choose a plan and pay your first monthly premium to unlock your customer dashboard.
      </p>
      {canceled && <Alert tone="warn" className="mt-4">Checkout was cancelled. No payment was taken. Choose your plan again when you are ready.</Alert>}
      {!status?.configured && (
        <Alert tone="danger" className="mt-4" title="Payments are not connected yet">
          Card payments are not available right now. Please contact support at info@vitalcareh.com or +1 (640) 279-5573.
        </Alert>
      )}
      <div className="mt-6 grid gap-3">
        {products.map((p) => (
          <button key={p.id} type="button" onClick={() => setSelected(p.slug)} disabled={busy}
            className={`text-left rounded-2xl border bg-white p-5 transition-colors ${selected === p.slug ? 'border-green ring-2 ring-green/30' : 'border-line hover:border-green/50'}`}>
            <div className="flex flex-wrap items-center gap-3">
              <span className={`size-5 rounded-full border-2 grid place-items-center ${selected === p.slug ? 'border-green' : 'border-line'}`}>
                {selected === p.slug && <span className="size-2.5 rounded-full bg-green" />}
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-[17px] font-extrabold text-navy">{p.name} <span className="text-[12px] font-semibold text-green ml-1">{p.positioning}</span></p>
                <p className="text-[12.5px] text-muted mt-0.5">{money(p.sampleCoverage)} coverage · {p.audience}</p>
              </div>
              <div className="text-right">
                <p className="text-[22px] font-extrabold text-navy leading-none">{money(p.samplePremium)}<span className="text-[12px] font-normal text-muted"> / month</span></p>
              </div>
            </div>
          </button>
        ))}
      </div>

      {plan && (
        <Card className="p-5 mt-4">
          <h2 className="text-[14.5px] font-extrabold">Order summary</h2>
          <dl className="mt-3 space-y-1.5 text-[13px]">
            <div className="flex justify-between"><dt className="text-muted">{plan.name} plan — monthly premium</dt><dd className="font-bold">{money(plan.samplePremium)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Coverage amount</dt><dd className="font-semibold">{money(plan.sampleCoverage)}</dd></div>
            <div className="flex justify-between border-t border-line pt-2 mt-2"><dt className="font-bold">Due today</dt><dd className="font-extrabold text-navy">{money(plan.samplePremium)}</dd></div>
          </dl>
          <Button className="w-full mt-4" size="lg" loading={busy} onClick={pay} disabled={!status?.configured}>
            <Lock size={15} /> Pay {money(plan.samplePremium)} with Stripe
          </Button>
          <p className="text-[11.5px] text-muted mt-2 text-center">You will be taken to Stripe's secure checkout page. Your subscription renews monthly until cancelled.</p>
          {error && <Alert tone="danger" className="mt-3">{error}</Alert>}
        </Card>
      )}
      <Disclaimer className="mt-4">Card details are entered on Stripe and are never stored on Vital Care Health servers. Coverage is subject to the policy terms and insurer approval.</Disclaimer>
    </CheckoutShell>
  );
}

export function PlanCheckoutSuccess() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [state, setState] = useState({ status: 'working', message: 'Confirming your payment with Stripe…' });

  useEffect(() => {
    const sessionId = params.get('session_id');
    if (!sessionId) { setState({ status: 'error', message: 'Missing payment reference.' }); return; }
    api.post(`/billing/checkout/${encodeURIComponent(sessionId)}/confirm`)
      .then(async (r) => {
        await refresh();
        if (r.active) {
          setState({ status: 'ok', message: 'Your payment is confirmed and your plan is active.' });
          setTimeout(() => navigate('/portal/dashboard', { replace: true }), 1200);
        } else {
          setState({ status: 'waiting', message: 'Your payment has not completed yet. If you paid, refresh this page in a moment.' });
        }
      })
      .catch((e) => setState({ status: 'error', message: e.message }));
  }, [params, navigate, refresh]);

  return (
    <CheckoutShell>
      <Card className="p-8 text-center">
        {state.status === 'working' && <><span className="mx-auto size-12 rounded-full bg-navy-50 text-navy grid place-items-center"><CreditCard size={22} /></span><h1 className="text-[22px] font-extrabold mt-4">Confirming payment</h1><p className="text-sm text-muted mt-2">{state.message}</p></>}
        {state.status === 'ok' && <><span className="mx-auto size-12 rounded-full bg-green-50 text-green-dark grid place-items-center"><CheckCircle2 size={24} /></span><h1 className="text-[22px] font-extrabold mt-4">Payment confirmed</h1><p className="text-sm text-muted mt-2">{state.message} Opening your dashboard…</p></>}
        {(state.status === 'error' || state.status === 'waiting') && <><h1 className="text-[22px] font-extrabold">{state.status === 'waiting' ? 'Payment pending' : 'We could not confirm your payment'}</h1><p className="text-sm text-muted mt-2">{state.message}</p><div className="mt-5 flex justify-center gap-2"><Button onClick={() => navigate('/portal/checkout')}>Back to plans</Button><Button variant="outline" onClick={() => window.location.reload()}>Refresh</Button></div></>}
      </Card>
    </CheckoutShell>
  );
}
