import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, HeartHandshake, Home, GraduationCap, Wallet, Users, Landmark, BadgeCheck, CheckCircle2, Mail, Phone, MapPin, Clock, Send
} from 'lucide-react';
import { Card, LinkButton, SectionHeading, Accordion, Disclaimer, Alert, Field, Input, Select, Textarea, Badge, Skeleton, SearchBox } from '../components/ui.jsx';
import { api } from '../lib/api.js';

function useContent(key) {
  const [page, setPage] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setPage(null); setError('');
    api.get(`/public/content/${key}`).then((d) => setPage(d.page)).catch((e) => setError(e.message));
  }, [key]);
  return { page, error };
}

export function About() {
  const { page, error } = useContent('about');
  if (error) return <div className="container-page py-20 text-center text-muted">{error}</div>;
  if (!page) return <div className="container-page py-16"><Card className="p-8"><Skeleton rows={8} /></Card></div>;
  return (
    <div>
      <section className="bg-soft border-b border-line">
        <div className="container-page py-12 sm:py-16 grid lg:grid-cols-[1.1fr_0.9fr] gap-10 items-center">
          <div>
            <Badge tone="green">About us</Badge>
            <h1 className="mt-3 text-[34px] sm:text-[44px] leading-[1.08] font-extrabold">{page.title}</h1>
            <p className="mt-4 text-[15.5px] text-muted leading-relaxed max-w-xl">{page.intro}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <LinkButton to="/plans">Explore plans</LinkButton>
              <LinkButton to="/contact" variant="outline">Contact us</LinkButton>
            </div>
          </div>
          <img src="https://images.unsplash.com/photo-1543269865-cbf427effbad?auto=format&fit=crop&w=1000&q=80"
            alt="A small group of people in a friendly conversation around a table" className="rounded-2xl w-full h-64 sm:h-72 object-cover shadow-md" loading="lazy" />
        </div>
      </section>

      <section className="container-page py-14 grid lg:grid-cols-2 gap-8">
        {[['Our mission', page.mission], ['Our vision', page.vision]].map(([t, b]) => (
          <Card key={t} className="p-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-green">{t}</p>
            <p className="mt-2.5 text-[15px] leading-relaxed text-ink/85">{b}</p>
          </Card>
        ))}
      </section>

      <section className="bg-soft py-14">
        <div className="container-page">
          <SectionHeading eyebrow="Core values" title="What guides our work" />
          <div className="mt-7 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {(page.values || []).map((v, i) => {
              const [name, ...rest] = v.split(':');
              return (
                <Card key={v} className="p-5 card-hover">
                  <span className="size-8 rounded-lg bg-navy text-white grid place-items-center text-[12px] font-bold">{i + 1}</span>
                  <p className="font-bold text-[14px] mt-3 text-navy">{name}</p>
                  <p className="text-[12.5px] text-muted mt-1.5 leading-relaxed">{rest.join(':').trim()}</p>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      <section className="container-page py-14 grid lg:grid-cols-2 gap-8">
        <div>
          <h2 className="text-[24px] font-extrabold">Our commitment to customers</h2>
          <p className="mt-3 text-[14px] text-muted leading-relaxed">{page.commitment}</p>
          <h3 className="text-[18px] font-extrabold mt-8">Our approach to life insurance</h3>
          <p className="mt-2 text-[14px] text-muted leading-relaxed">{page.approach}</p>
        </div>
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="font-bold text-[15px] flex items-center gap-2"><Users size={17} className="text-green" /> Company leadership</h3>
            <p className="text-[13px] text-muted mt-2 leading-relaxed">{page.leadership_note}</p>
          </Card>
          <Card className="p-5">
            <h3 className="font-bold text-[15px] flex items-center gap-2"><BadgeCheck size={17} className="text-green" /> Licensing and carrier disclosures</h3>
            <p className="text-[13px] text-muted mt-2 leading-relaxed">{page.licensing_note}</p>
            <Link to="/disclosures" className="text-[12.5px] font-semibold text-green-dark mt-2 inline-block">Read the full disclosures →</Link>
          </Card>
          <Card className="p-5">
            <h3 className="font-bold text-[15px] flex items-center gap-2"><Mail size={17} className="text-green" /> Contact information</h3>
            <ul className="mt-2.5 space-y-1.5 text-[13px] text-muted">
              <li>Email: hello@vitalcare.example (placeholder)</li>
              <li>Phone: (555) 010-0140 (placeholder)</li>
              <li>New York, NY — full address to be confirmed</li>
              <li>Mon–Fri, 9:00 AM–6:00 PM ET</li>
            </ul>
          </Card>
        </div>
      </section>
      <div className="container-page pb-12"><Disclaimer /></div>
    </div>
  );
}

const JOURNEY = [
  ['Explore insurance products', 'Compare the sample coverage levels and learn what each one is designed for.', 'Browse the plan pages and our benefits guide.'],
  ['Select a coverage preference', 'Choose the level that fits your situation. It is a preference, not a commitment.', 'Nothing is binding at this step.'],
  ['Submit an enquiry or application', 'Send us your details through the request form, or apply once an approved product is live.', 'You receive a reference number by email.'],
  ['Provide the required information', 'Answer the insurer’s questions about health, lifestyle and occupation.', 'Keep it accurate — it affects the decision.'],
  ['Complete underwriting', 'The insurer reviews your information and may ask for more details.', 'This is the insurer’s process, not ours.'],
  ['Receive an insurance decision', 'The insurer approves, declines, or offers different terms. We explain the decision.', 'Applying is not a guarantee of approval.'],
  ['Accept the approved policy', 'Review the approved terms and price. Accept only if they suit you.', 'Coverage starts only when the insurer confirms it.'],
  ['Access your policy online', 'Use the customer portal to see policy details, documents and status.', 'Everything is in one secure place.'],
  ['Manage premiums and policy details', 'Pay premiums, control automatic payments, request changes and track claims.', 'Changes go to the insurer for approval.']
];

export function HowItWorks() {
  return (
    <div>
      <section className="bg-navy text-white">
        <div className="container-page py-12 sm:py-16 max-w-3xl">
          <Badge tone="green">How it works</Badge>
          <h1 className="mt-3 text-[34px] sm:text-[44px] leading-[1.08] font-extrabold !text-white">From first question to active policy</h1>
          <p className="mt-4 text-[15.5px] text-white/75 leading-relaxed">Buying life insurance should feel clear. Here is the full journey, step by step, including who decides what.</p>
        </div>
      </section>
      <section className="container-page py-12 grid lg:grid-cols-[1.5fr_0.9fr] gap-10 items-start">
        <ol className="space-y-0">
          {JOURNEY.map(([t, d, note], i) => (
            <li key={t} className="relative pl-12 pb-7 border-l-2 border-line last:border-transparent ml-4">
              <span className="absolute -left-[17px] top-0 size-8 rounded-full bg-navy text-white text-[12px] font-bold grid place-items-center ring-4 ring-white">{i + 1}</span>
              <h2 className="text-[17px] font-extrabold">{t}</h2>
              <p className="text-[13.5px] text-muted mt-1 leading-relaxed max-w-xl">{d}</p>
              <p className="mt-2 text-[12px] text-green-dark font-medium flex items-center gap-1.5"><CheckCircle2 size={13} /> {note}</p>
            </li>
          ))}
        </ol>
        <aside className="space-y-4 lg:sticky lg:top-24">
          <Card className="p-5">
            <p className="font-bold text-[14px]">Ready to begin?</p>
            <p className="text-[12.5px] text-muted mt-1.5">Request information and we will guide you through the first steps.</p>
            <LinkButton to="/get-a-quote" className="w-full mt-4">Get started <ArrowRight size={15} /></LinkButton>
            <LinkButton to="/plans" variant="outline" className="w-full mt-2">Compare plans</LinkButton>
          </Card>
          <Alert tone="warn" title="What we cannot promise">
            We cannot promise approval, a specific price, or a claim payment. Those decisions belong to the issuing insurer. This page explains the process, not a guaranteed outcome.
          </Alert>
          <Card className="p-5">
            <p className="text-[13px] font-bold">Questions along the way?</p>
            <p className="text-[12px] text-muted mt-1">Call (555) 010-0140 or send a message.</p>
            <Link to="/contact" className="text-[12.5px] font-semibold text-green-dark mt-2 inline-block">Contact page →</Link>
          </Card>
        </aside>
      </section>
    </div>
  );
}

const BENEFITS = [
  { icon: HeartHandshake, title: 'Financial protection for loved ones', text: 'A death benefit can give your family money to manage the period after your death, if the insurer approves a claim.' },
  { icon: Wallet, title: 'Income replacement', text: 'Families often use a benefit to replace part of the income that stops. The right amount depends on how long your family would need support.' },
  { icon: Home, title: 'Mortgage and debt obligations', text: 'A benefit can help pay a mortgage, car loans, or other debts so your family is not forced to make quick decisions.' },
  { icon: GraduationCap, title: 'Education expenses', text: 'Some families plan for future tuition or training costs. A benefit can contribute toward those goals.' },
  { icon: Landmark, title: 'Household expenses', text: 'Rent, utilities, groceries and childcare continue. Life insurance can help cover everyday costs.' },
  { icon: Users, title: 'Beneficiary support', text: 'You choose who receives the benefit and in what shares. This helps ensure the money goes where you intend.' },
  { icon: BadgeCheck, title: 'Long-term family planning', text: 'Coverage is one part of a wider plan alongside savings, retirement accounts and estate documents.' },
  { icon: CheckCircle2, title: 'Optional policy riders', text: 'Riders can add specific benefits, such as an accelerated death benefit or child term coverage, when the insurer offers them.' }
];

export function Benefits() {
  return (
    <div>
      <section className="bg-soft border-b border-line">
        <div className="container-page py-12 sm:py-16 max-w-3xl">
          <Badge tone="green">Education</Badge>
          <h1 className="mt-3 text-[34px] sm:text-[44px] leading-[1.08] font-extrabold">What life insurance can help with</h1>
          <p className="mt-4 text-[15.5px] text-muted leading-relaxed">
            This page explains general possibilities. It is educational information, not a promise of payment or a description of a specific policy. Actual benefits depend on the policy the insurer issues.
          </p>
        </div>
      </section>

      <section className="container-page py-12 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {BENEFITS.map((b) => (
          <Card key={b.title} className="p-5 card-hover">
            <span className="size-10 rounded-xl bg-navy-50 text-navy grid place-items-center"><b.icon size={19} /></span>
            <h2 className="text-[14.5px] font-bold mt-3">{b.title}</h2>
            <p className="text-[12.5px] text-muted mt-1.5 leading-relaxed">{b.text}</p>
          </Card>
        ))}
      </section>

      <section className="bg-navy py-12">
        <div className="container-page grid lg:grid-cols-2 gap-8 items-center">
          <div>
            <h2 className="text-[26px] font-extrabold !text-white leading-snug">Education, not guarantees</h2>
            <p className="text-white/75 text-[14.5px] mt-3 leading-relaxed">
              Life insurance pays a benefit only when a claim is valid under the policy. The insurer decides whether a claim is payable and how much. Nothing on this page changes a policy’s terms.
            </p>
            <p className="text-white/60 text-[12.5px] mt-3">Read the sample coverage levels to see how the concepts connect to plan options.</p>
          </div>
          <div className="flex flex-wrap gap-3 lg:justify-end">
            <LinkButton to="/plans" size="lg">Explore plans</LinkButton>
            <LinkButton to="/resources" variant="outline" size="lg" className="!bg-white/10 !text-white !border-white/30 hover:!bg-white/20">Read guides</LinkButton>
          </div>
        </div>
      </section>
      <div className="container-page py-10"><Disclaimer /></div>
    </div>
  );
}

export function FAQsPage() {
  const [faqs, setFaqs] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api.get('/public/faqs').then((d) => setFaqs(d.faqs)).catch(() => {}).finally(() => setLoading(false));
  }, []);
  const filtered = faqs.filter((f) => `${f.question} ${f.answer} ${f.category}`.toLowerCase().includes(q.toLowerCase()));
  const groups = [...new Set(filtered.map((f) => f.category))];
  return (
    <div>
      <section className="bg-soft border-b border-line">
        <div className="container-page py-12 sm:py-16 max-w-3xl">
          <Badge tone="green">Help centre</Badge>
          <h1 className="mt-3 text-[34px] sm:text-[44px] leading-[1.08] font-extrabold">Frequently asked questions</h1>
          <p className="mt-3 text-[15px] text-muted">Search answers about coverage, beneficiaries, payments and claims.</p>
          <SearchBox className="mt-5 max-w-md" value={q} onChange={setQ} placeholder="Search questions, for example: beneficiary" />
        </div>
      </section>
      <section className="container-page py-10 max-w-3xl">
        {loading ? <Card className="p-6"><Skeleton rows={6} /></Card> : filtered.length === 0 ? (
          <Card className="p-10 text-center"><p className="font-semibold">No questions match your search.</p><p className="text-sm text-muted mt-1">Try another word, or <Link to="/contact" className="text-green-dark underline">contact our team</Link>.</p></Card>
        ) : groups.map((g) => (
          <div key={g} className="mb-8">
            <h2 className="text-[15px] font-extrabold mb-3 flex items-center gap-2">{g}<span className="text-[11px] font-semibold text-muted">({filtered.filter((f) => f.category === g).length})</span></h2>
            <Accordion items={filtered.filter((f) => f.category === g).map((f) => ({ q: f.question, a: f.answer }))} />
          </div>
        ))}
        <div className="mt-10 rounded-2xl bg-soft p-6 text-center">
          <p className="font-bold text-navy">Still have a question?</p>
          <p className="text-sm text-muted mt-1">Our team can explain any answer in more detail.</p>
          <LinkButton to="/contact" className="mt-4">Contact us</LinkButton>
        </div>
        <Disclaimer className="mt-6" />
      </section>
    </div>
  );
}

const CATEGORIES = ['General enquiries', 'Insurance plans', 'Quote requests', 'Existing policies', 'Payments', 'Claims', 'Technical support'];

export function Contact() {
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', category: CATEGORIES[0], subject: '', message: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const [err, setErr] = useState('');

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };
  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!form.fullName.trim()) er.fullName = 'Enter your full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) er.email = 'Enter a valid email address.';
    if (form.message.trim().length < 10) er.message = 'Write a message of at least 10 characters.';
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true); setErr('');
    try {
      const data = await api.post('/public/contact', form);
      setDone(data.reference);
      setForm({ fullName: '', email: '', phone: '', category: CATEGORIES[0], subject: '', message: '' });
    } catch (e2) { setErr(e2.message); } finally { setBusy(false); }
  };

  return (
    <div>
      <section className="bg-soft border-b border-line">
        <div className="container-page py-12">
          <Badge tone="green">Contact</Badge>
          <h1 className="mt-3 text-[34px] sm:text-[44px] leading-[1.08] font-extrabold">We are here to help</h1>
          <p className="mt-3 text-[15px] text-muted max-w-2xl">Send a message and our team will reply. Existing customers can also use the secure support centre in the portal.</p>
        </div>
      </section>
      <section className="container-page py-12 grid lg:grid-cols-[1.4fr_0.9fr] gap-8 items-start">
        <Card className="p-6">
          {done ? (
            <div className="text-center py-8">
              <span className="mx-auto size-12 rounded-full bg-green-50 text-green-dark grid place-items-center"><CheckCircle2 size={24} /></span>
              <h2 className="text-xl font-extrabold mt-3">Message received</h2>
              <p className="text-sm text-muted mt-2">Your reference is <span className="font-bold text-navy">{done}</span>. We will reply to the email address you gave.</p>
              <button className="text-sm font-semibold text-green-dark mt-4 underline" onClick={() => setDone(null)}>Send another message</button>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="space-y-4">
              <h2 className="text-[18px] font-extrabold">Send us a message</h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Full name" required error={errors.fullName}><Input value={form.fullName} onChange={set('fullName')} autoComplete="name" /></Field>
                <Field label="Email" required error={errors.email}><Input type="email" value={form.email} onChange={set('email')} autoComplete="email" /></Field>
                <Field label="Phone number"><Input type="tel" value={form.phone} onChange={set('phone')} autoComplete="tel" /></Field>
                <Field label="Enquiry category" required><Select value={form.category} onChange={set('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
              </div>
              <Field label="Subject"><Input value={form.subject} onChange={set('subject')} /></Field>
              <Field label="Message" required error={errors.message}><Textarea value={form.message} onChange={set('message')} /></Field>
              {err && <Alert tone="danger">{err}</Alert>}
              <div className="flex items-center gap-3">
                <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-dark disabled:opacity-60">
                  <Send size={15} /> {busy ? 'Sending…' : 'Send message'}
                </button>
                <p className="text-[11.5px] text-muted">Please do not include medical details or account passwords.</p>
              </div>
            </form>
          )}
        </Card>
        <aside className="space-y-4">
          <Card className="p-5">
            <h2 className="font-bold text-[15px]">Contact details</h2>
            <p className="text-[11px] text-amber-700 bg-amber-50 rounded-md px-2 py-1 mt-2 inline-block">Placeholders — to be confirmed by the company</p>
            <ul className="mt-3 space-y-3 text-[13px] text-muted">
              <li className="flex gap-2.5"><Mail size={16} className="text-navy mt-0.5" /> hello@vitalcare.example</li>
              <li className="flex gap-2.5"><Phone size={16} className="text-navy mt-0.5" /> (555) 010-0140</li>
              <li className="flex gap-2.5"><MapPin size={16} className="text-navy mt-0.5" /> New York, NY — full address to be confirmed</li>
              <li className="flex gap-2.5"><Clock size={16} className="text-navy mt-0.5" /> Monday to Friday, 9:00 AM to 6:00 PM ET</li>
            </ul>
          </Card>
          <Card className="p-5">
            <h2 className="font-bold text-[15px]">Existing customer?</h2>
            <p className="text-[12.5px] text-muted mt-1.5">Sign in and open the support centre for a secure conversation about your policy.</p>
            <LinkButton to="/login" variant="outline" size="sm" className="mt-3 w-full">Customer login</LinkButton>
          </Card>
          <Alert tone="warn" title="Do not send sensitive documents by email">Use the portal to upload documents securely. Document storage is private in production.</Alert>
        </aside>
      </section>
    </div>
  );
}

export function LegalPage({ contentKey }) {
  const { page, error } = useContent(contentKey);
  if (error) return <div className="container-page py-20 text-center text-muted">{error}</div>;
  if (!page) return <div className="container-page py-16 max-w-3xl"><Card className="p-8"><Skeleton rows={7} /></Card></div>;
  return (
    <div className="container-page py-12 max-w-3xl">
      <Badge tone="gray">Template — requires legal review</Badge>
      <h1 className="mt-3 text-[32px] sm:text-[40px] font-extrabold leading-tight">{page.title}</h1>
      {page.intro && <p className="mt-4 text-[15px] text-muted leading-relaxed">{page.intro}</p>}
      <Alert tone="warn" className="mt-5" title="Not legal advice">This page is a configurable template. Vital Care Health’s compliance and legal professionals must review and approve it before production use.</Alert>
      <div className="mt-8 space-y-6">
        {(page.sections || []).map(([title, body]) => (
          <section key={title}>
            <h2 className="text-[18px] font-extrabold">{title}</h2>
            <p className="mt-2 text-[14px] text-ink/80 leading-relaxed">{body}</p>
          </section>
        ))}
      </div>
      <p className="mt-10 text-[11.5px] text-muted">Last updated: December 2026. Content is editable in the admin content manager.</p>
    </div>
  );
}
