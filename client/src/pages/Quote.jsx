import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, ShieldCheck, ClipboardCheck, Info, CircleCheck, Save } from 'lucide-react';
import { Button, Field, Input, Select, Textarea, Checkbox, Card, Alert, Disclaimer, Badge, LinkButton } from '../components/ui.jsx';
import { api, money } from '../lib/api.js';

const STEPS = ['Your details', 'Coverage preferences', 'Eligibility questions', 'Review and submit'];
const KEY = 'vch_quote_draft';

export default function Quote() {
  const [params] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState('');
  const [result, setResult] = useState(null);
  const [savedAt, setSavedAt] = useState('');
  const [form, setForm] = useState(() => {
    const base = {
      firstName: '', lastName: '', email: '', phone: '', dateOfBirth: '', address: '', city: '', state: 'NY', zip: '',
      productId: '', desiredCoverage: '', paymentFrequency: 'monthly', hasDependents: 'no',
      beneficiaryName: '', beneficiaryRelationship: '', tobacco: 'no', healthNotes: '', occupation: '', consent: false
    };
    try {
      const draft = JSON.parse(localStorage.getItem(KEY) || 'null');
      return draft ? { ...base, ...draft, consent: false } : base;
    } catch { return base; }
  });

  useEffect(() => {
    api.get('/public/products').then((d) => {
      setProducts(d.products.filter((p) => p.active));
      const slug = params.get('plan');
      if (slug) {
        const p = d.products.find((x) => x.slug === slug);
        if (p) setForm((f) => ({ ...f, productId: String(p.id), desiredCoverage: f.desiredCoverage || String(p.sampleCoverage) }));
      }
    }).catch(() => {});
  }, [params]);

  const set = (k) => (e) => {
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setForm((f) => {
      const next = { ...f, [k]: v };
      if (k === 'productId') {
        const p = products.find((x) => String(x.id) === v);
        if (p) next.desiredCoverage = String(p.sampleCoverage);
      }
      return next;
    });
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const selectedProduct = products.find((p) => String(p.id) === form.productId);
  const validations = useMemo(() => ([
    () => {
      const e = {};
      if (!form.firstName.trim()) e.firstName = 'Enter your first name.';
      if (!form.lastName.trim()) e.lastName = 'Enter your last name.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) e.email = 'Enter a valid email address.';
      if (!form.phone.trim()) e.phone = 'Enter a phone number.';
      if (!form.dateOfBirth) e.dateOfBirth = 'Enter your date of birth.';
      if (!form.address.trim()) e.address = 'Enter your street address.';
      if (!form.city.trim()) e.city = 'Enter your city.';
      if (!/^\d{5}$/.test(form.zip)) e.zip = 'Enter a 5-digit ZIP code.';
      return e;
    },
    () => {
      const e = {};
      if (!form.productId) e.productId = 'Choose a coverage level.';
      if (!form.desiredCoverage || Number(form.desiredCoverage) < 10000) e.desiredCoverage = 'Enter a coverage amount of at least $10,000.';
      return e;
    },
    () => ({})
  ]), [form]);

  const next = () => {
    const e = validations[step] ? validations[step]() : {};
    setErrors(e);
    if (Object.keys(e).length) { document.querySelector('[aria-invalid="true"]')?.focus(); return; }
    setStep((s) => Math.min(s + 1, 3));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveDraft = () => {
    localStorage.setItem(KEY, JSON.stringify(form));
    setSavedAt(new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }));
  };

  const submit = async () => {
    if (!form.consent) { setErrors({ consent: 'Please confirm your details are correct.' }); return; }
    setBusy(true); setServerError('');
    try {
      const data = await api.post('/public/quotes', { ...form, productName: selectedProduct?.name });
      localStorage.removeItem(KEY);
      setResult(data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { setServerError(e.message); } finally { setBusy(false); }
  };

  if (result) {
    return (
      <div className="container-page py-12 max-w-3xl">
        <Card className="p-7 sm:p-9 text-center">
          <span className="mx-auto size-14 rounded-full bg-green-50 text-green-dark grid place-items-center"><CircleCheck size={26} /></span>
          <h1 className="text-[26px] font-extrabold mt-4">Your request is recorded</h1>
          <p className="text-muted mt-2 text-sm">Reference <span className="font-bold text-navy">{result.reference}</span></p>
          <p className="text-sm text-muted mt-4 max-w-lg mx-auto leading-relaxed">
            A team member will contact you at {form.email} to confirm your details and explain the next steps. Your request does not start coverage.
          </p>
          <Alert tone="info" className="mt-6 text-left" title="Plan pricing">
            {result.pricingNote}
          </Alert>
          <div className="mt-6 text-left rounded-xl border border-line p-4">
            <p className="text-[12px] font-bold uppercase tracking-wide text-muted">What happens next</p>
            <ol className="mt-2.5 space-y-2">
              {result.nextSteps.map((s, i) => <li key={s} className="flex gap-2.5 text-[13px] text-ink/80"><span className="size-5 shrink-0 rounded-full bg-navy text-white text-[10px] font-bold grid place-items-center">{i + 1}</span>{s}</li>)}
            </ol>
          </div>
          <div className="mt-6 grid sm:grid-cols-2 gap-2.5 text-left">
            {Object.entries({ Name: `${form.firstName} ${form.lastName}`, Email: form.email, Phone: form.phone, Plan: selectedProduct?.name || 'Not selected', 'Coverage requested': money(form.desiredCoverage), 'Payment preference': form.paymentFrequency }).map(([k, v]) => (
              <div key={k} className="rounded-lg bg-soft px-3 py-2"><p className="text-[10.5px] uppercase tracking-wide text-muted font-semibold">{k}</p><p className="text-[13px] font-medium">{v}</p></div>
            ))}
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-2.5">
            <LinkButton to={selectedProduct ? `/register?plan=${selectedProduct.slug}` : '/register'}>Create an account</LinkButton>
            <LinkButton to="/plans" variant="outline">Back to plans</LinkButton>
          </div>
          <Disclaimer className="mt-6" />
        </Card>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-soft border-b border-line">
        <div className="container-page py-9">
          <Badge tone="green">Request information</Badge>
          <h1 className="text-[30px] sm:text-[38px] font-extrabold mt-2.5">Tell us what you need</h1>
          <p className="text-muted mt-2 text-[14.5px] max-w-2xl">Four short steps. We use this information to contact you and explain the options. It is not an application and it does not start coverage.</p>
        </div>
      </section>

      <div className="container-page py-8 grid lg:grid-cols-[1.7fr_0.9fr] gap-8 items-start">
        <div>
          <ol className="flex items-center gap-1.5 mb-6" aria-label="Form progress">
            {STEPS.map((s, i) => (
              <li key={s} className="flex-1">
                <div className={`h-1.5 rounded-full ${i <= step ? 'bg-green' : 'bg-line'}`} />
                <p className={`mt-1.5 text-[10.5px] sm:text-[11.5px] font-semibold ${i === step ? 'text-navy' : i < step ? 'text-green-dark' : 'text-muted'}`}>
                  <span className="hidden sm:inline">{i + 1}. </span>{s}
                </p>
              </li>
            ))}
          </ol>

          <Card className="p-5 sm:p-7">
            {step === 0 && (
              <div className="space-y-4">
                <h2 className="text-[18px] font-extrabold">Your details</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="First name" required error={errors.firstName}><Input value={form.firstName} onChange={set('firstName')} autoComplete="given-name" /></Field>
                  <Field label="Last name" required error={errors.lastName}><Input value={form.lastName} onChange={set('lastName')} autoComplete="family-name" /></Field>
                  <Field label="Email address" required error={errors.email}><Input type="email" value={form.email} onChange={set('email')} autoComplete="email" /></Field>
                  <Field label="Phone number" required error={errors.phone}><Input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></Field>
                  <Field label="Date of birth" required error={errors.dateOfBirth}><Input type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} max="2008-12-31" /></Field>
                  <Field label="Occupation" hint="Used for eligibility screening only if the product requires it."><Input value={form.occupation} onChange={set('occupation')} /></Field>
                </div>
                <Field label="Residential address" required error={errors.address}><Input value={form.address} onChange={set('address')} autoComplete="street-address" /></Field>
                <div className="grid sm:grid-cols-3 gap-4">
                  <Field label="City" required error={errors.city}><Input value={form.city} onChange={set('city')} autoComplete="address-level2" /></Field>
                  <Field label="State" required><Select value={form.state} onChange={set('state')} autoComplete="address-level1">
                    {['NY', 'NJ', 'CT', 'PA', 'MA', 'Other'].map((s) => <option key={s} value={s}>{s}</option>)}
                  </Select></Field>
                  <Field label="ZIP code" required error={errors.zip}><Input value={form.zip} onChange={set('zip')} inputMode="numeric" maxLength={5} autoComplete="postal-code" /></Field>
                </div>
                <p className="text-[11.5px] text-muted">We focus on New York at launch. Requests from other states are recorded and reviewed.</p>
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <h2 className="text-[18px] font-extrabold">Coverage preferences</h2>
                <Field label="Preferred plan level" required error={errors.productId}>
                  <Select value={form.productId} onChange={set('productId')}>
                    <option value="">Choose a level</option>
                    {products.map((p) => <option key={p.id} value={p.id}>{p.name} — {money(p.sampleCoverage)} coverage</option>)}
                  </Select>
                </Field>
                {selectedProduct && (
                  <div className="rounded-xl bg-soft p-3.5 text-[12.5px] text-muted">
                    <span className="font-semibold text-navy">{selectedProduct.name}:</span> {money(selectedProduct.sampleCoverage)} coverage at {money(selectedProduct.samplePremium)} per month. You can pay for this plan online after you create your account.
                  </div>
                )}
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="Desired coverage amount (USD)" required error={errors.desiredCoverage} hint="This is a preference, not a confirmed amount.">
                    <Input type="number" min="10000" step="10000" value={form.desiredCoverage} onChange={set('desiredCoverage')} />
                  </Field>
                  <Field label="Preferred payment frequency"><Select value={form.paymentFrequency} onChange={set('paymentFrequency')}>
                    <option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annually</option>
                  </Select></Field>
                </div>
                <Field label="Do you have dependents?"><Select value={form.hasDependents} onChange={set('hasDependents')}>
                  <option value="no">No</option><option value="yes">Yes</option><option value="prefer_not">Prefer not to say</option>
                </Select></Field>
                <div className="rounded-xl border border-line p-4">
                  <p className="text-[13px] font-semibold text-navy">Intended beneficiary (optional)</p>
                  <p className="text-[11.5px] text-muted mt-0.5">You can add or change beneficiaries later. Formal designations go to the insurer.</p>
                  <div className="grid sm:grid-cols-2 gap-4 mt-3">
                    <Field label="Beneficiary name"><Input value={form.beneficiaryName} onChange={set('beneficiaryName')} /></Field>
                    <Field label="Relationship"><Input value={form.beneficiaryRelationship} onChange={set('beneficiaryRelationship')} placeholder="Spouse, child, parent…" /></Field>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <h2 className="text-[18px] font-extrabold">Preliminary eligibility</h2>
                <Alert tone="info" title="Why we ask">
                  Insurers use this information to decide eligibility. We keep it to the minimum. We do not collect detailed medical records here. The insurer may request more during underwriting.
                </Alert>
                <Field label="Do you use tobacco or nicotine products?"><Select value={form.tobacco} onChange={set('tobacco')}>
                  <option value="no">No</option><option value="yes">Yes</option><option value="prefer_not">Prefer not to say</option>
                </Select></Field>
                <Field label="General health note (optional)" hint="Short notes only. Do not include medical record numbers or detailed diagnoses.">
                  <Textarea value={form.healthNotes} onChange={set('healthNotes')} placeholder="For example: no current conditions." maxLength={500} />
                </Field>
                <div className="rounded-xl bg-soft p-3.5 text-[12px] text-muted leading-relaxed">
                  These answers help our team prepare your request. They do not decide your eligibility. Only the insurer can do that.
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <h2 className="text-[18px] font-extrabold">Review and submit</h2>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {[['Name', `${form.firstName} ${form.lastName}`], ['Email', form.email], ['Phone', form.phone], ['Date of birth', form.dateOfBirth],
                    ['Address', `${form.address}, ${form.city}, ${form.state} ${form.zip}`], ['Plan level', selectedProduct?.name || '—'],
                    ['Coverage preference', money(form.desiredCoverage)], ['Payment preference', form.paymentFrequency],
                    ['Dependents', form.hasDependents === 'prefer_not' ? 'Prefer not to say' : form.hasDependents], ['Occupation', form.occupation || '—'],
                    ['Tobacco or nicotine', form.tobacco === 'prefer_not' ? 'Prefer not to say' : form.tobacco],
                    ['Beneficiary', form.beneficiaryName ? `${form.beneficiaryName} (${form.beneficiaryRelationship || 'relationship not given'})` : 'Not provided']].map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-line px-3 py-2">
                      <p className="text-[10px] uppercase tracking-wide text-muted font-bold">{k}</p>
                      <p className="text-[12.5px] break-words">{v || '—'}</p>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl border border-line p-4 space-y-3">
                  <Checkbox checked={form.consent} onChange={set('consent')}
                    label="I confirm that the details I entered are correct. I understand that Vital Care Health will contact me about this request, and that final eligibility and policy issue are decided by the issuing insurer after underwriting." />
                  {errors.consent && <p className="text-xs text-danger">{errors.consent}</p>}
                  <p className="text-[11.5px] text-muted">By sending this form you agree to our <Link to="/privacy-policy" className="underline">Privacy Policy</Link> and <Link to="/terms" className="underline">Terms</Link>.</p>
                </div>
                {serverError && <Alert tone="danger">{serverError}</Alert>}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-2 justify-between border-t border-line pt-4">
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}><ChevronLeft size={15} /> Back</Button>
                <Button variant="ghost" size="sm" onClick={saveDraft}><Save size={14} /> Save draft</Button>
              </div>
              {savedAt && <span className="text-[11px] text-muted">Draft saved at {savedAt}</span>}
              {step < 3
                ? <Button onClick={next}>Continue <ChevronRight size={15} /></Button>
                : <Button onClick={submit} loading={busy}>Submit request <Check size={15} /></Button>}
            </div>
          </Card>
          <p className="text-[11px] text-muted mt-3">Your draft stays in this browser until you submit it. Nothing is sent until you press Submit.</p>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="p-5">
            <p className="text-[13px] font-bold flex items-center gap-2"><ShieldCheck size={16} className="text-green" /> What we do with this</p>
            <ul className="mt-2.5 space-y-2 text-[12px] text-muted">
              <li>• Record your request in our system.</li>
              <li>• Contact you to confirm the details.</li>
              <li>• Explain the approved products when available.</li>
              <li>• Never promise an approval or a price.</li>
            </ul>
          </Card>
          <Card className="p-5">
            <p className="text-[13px] font-bold flex items-center gap-2"><ClipboardCheck size={16} className="text-navy" /> Already a customer?</p>
            <p className="text-[12px] text-muted mt-1.5">Sign in to view your policies, payments and documents.</p>
            <LinkButton to="/login" variant="outline" size="sm" className="mt-3 w-full">Customer login</LinkButton>
          </Card>
          <Alert tone="info" title="Pricing note"><Info size={0} /> This form cannot calculate a personalized premium. No real carrier rates are configured, so a team member must provide an official quote.</Alert>
        </aside>
      </div>
    </div>
  );
}
