import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, ShieldCheck, HeartHandshake, Users, Wallet, HeadphonesIcon, FileText, BadgeCheck,
  CheckCircle2, CreditCard, Sparkles, Quote as QuoteIcon
} from 'lucide-react';
import { Button, LinkButton, SectionHeading, Card, Disclaimer, Badge, Accordion, Skeleton } from '../components/ui.jsx';
import { api, money, date } from '../lib/api.js';

const STEPS = [
  ['Explore available coverage', 'Compare the sample levels and the benefits each one describes.'],
  ['Request information or a quote', 'Tell us what you need. We contact you to confirm the details.'],
  ['Complete an application', 'Answer the questions the insurer requires, in a guided form.'],
  ['Complete underwriting', 'The insurer reviews your information and decides.'],
  ['Receive a decision', 'The insurer’s decision is recorded and explained to you.'],
  ['Accept approved coverage', 'Review the approved terms before anything starts.'],
  ['Manage your policy online', 'Track documents, payments and beneficiaries in your portal.']
];

const FEATURES = [
  { icon: HeartHandshake, title: 'Family financial protection', text: 'Help your loved ones manage household costs when your income is no longer there.' },
  { icon: Users, title: 'Beneficiary support', text: 'Name the people who matter and keep their details current with a tracked change process.' },
  { icon: ShieldCheck, title: 'Flexible coverage options', text: 'Compare sample coverage levels and choose a direction to discuss with our team.' },
  { icon: FileText, title: 'Digital policy documents', text: 'Find policy records, statements and correspondence in one secure place.' },
  { icon: CreditCard, title: 'Payment management', text: 'See what is due, pay premiums and control automatic payments in your portal.' },
  { icon: HeadphonesIcon, title: 'Accessible customer support', text: 'Send a message, track your ticket, and read replies in your account.' }
];

export default function Home() {
  const [products, setProducts] = useState([]);
  const [posts, setPosts] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/public/products'), api.get('/public/posts?featured=3'), api.get('/public/faqs')])
      .then(([p, b, f]) => { setProducts(p.products); setPosts(b.posts); setFaqs(f.faqs.slice(0, 5)); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      {/* HERO */}
      <section className="relative overflow-hidden bg-soft">
        <div className="absolute inset-x-0 top-0 h-[420px] bg-gradient-to-b from-[#EAF1FA] to-transparent" aria-hidden="true" />
        <div className="container-page relative grid lg:grid-cols-[1.05fr_0.95fr] gap-10 lg:gap-14 items-center py-12 lg:py-20">
          <div className="reveal">
            <span className="inline-flex items-center gap-2 rounded-full bg-white border border-line px-3 py-1.5 text-[12px] font-semibold text-navy shadow-sm">
              <Sparkles size={13} className="text-green" /> Life insurance for US families
            </span>
            <h1 className="mt-5 text-[38px] sm:text-[50px] lg:text-[56px] leading-[1.06] font-extrabold tracking-tight">
              Protect Today.<br /><span className="text-green">Secure Tomorrow.</span>
            </h1>
            <p className="mt-5 text-[16px] sm:text-[17px] leading-relaxed text-muted max-w-xl">
              Helping you plan ahead with life insurance solutions designed around the people who matter most.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <LinkButton to="/plans" size="lg">Explore Plans <ArrowRight size={16} /></LinkButton>
              <LinkButton to="/get-a-quote" variant="outline" size="lg">Get a Quote</LinkButton>
            </div>
            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-muted">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-green" /> Clear, plain-language information</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-green" /> No obligation to apply</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-green" /> Secure online account</span>
            </div>
          </div>
          <div className="relative reveal" style={{ animationDelay: '120ms' }}>
            <div className="absolute -inset-3 rounded-[32px] bg-gradient-to-br from-[#DCEAF7] via-[#E8F5EA] to-[#EAF1FA]" aria-hidden="true" />
            <img
              src="https://images.unsplash.com/photo-1609220136736-443140cffec6?auto=format&fit=crop&w=1200&q=80"
              alt="A father holding his young daughter and son outdoors"
              className="relative rounded-[26px] w-full h-[300px] sm:h-[400px] lg:h-[440px] object-cover shadow-lg"
              loading="eager"
            />
            <div className="absolute -bottom-5 left-4 sm:left-6 right-4 sm:right-auto sm:max-w-[290px] rounded-2xl bg-white p-3.5 shadow-xl border border-line flex items-center gap-3">
              <span className="size-10 shrink-0 rounded-xl bg-green-50 text-green-dark grid place-items-center"><ShieldCheck size={19} /></span>
              <div>
                <p className="text-[12.5px] font-bold text-navy">Illustrative coverage from $100,000</p>
                <p className="text-[11px] text-muted">Sample plan · not a quote or guaranteed rate</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* TRUST */}
      <section className="border-y border-line bg-white" aria-label="Trust and company information">
        <div className="container-page py-7 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: BadgeCheck, title: 'Company credentials', text: 'Licensing and registration details appear here once verified.' },
            { icon: ShieldCheck, title: 'Insurance carrier details', text: 'Carrier names are added only after an official agreement.' },
            { icon: Users, title: 'Customer satisfaction', text: 'We publish verified figures only. No invented statistics.' },
            { icon: FileText, title: 'Clear documentation', text: 'Every policy record and statement lives in your account.' }
          ].map((t) => (
            <div key={t.title} className="flex gap-3">
              <span className="size-9 shrink-0 rounded-lg bg-navy-50 text-navy grid place-items-center"><t.icon size={17} /></span>
              <div>
                <p className="text-[13px] font-bold text-navy">{t.title}</p>
                <p className="text-[12px] text-muted mt-0.5 leading-relaxed">{t.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* PLANS */}
      <section className="py-16 sm:py-20" id="plans">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading eyebrow="Coverage levels" title="Five sample plans, one clear starting point"
              sub="These levels come from our sample benefits guide. Use them to start a conversation — real products, prices and eligibility are set by the issuing insurer." />
            <Link to="/plans" className="text-sm font-semibold text-green-dark inline-flex items-center gap-1.5 hover:gap-2.5 transition-all">
              Compare all plans <ArrowRight size={15} />
            </Link>
          </div>
          {loading ? (
            <div className="mt-9 grid gap-4 md:grid-cols-2 lg:grid-cols-5">{Array.from({ length: 5 }).map((_, i) => <Card key={i} className="p-5"><Skeleton rows={5} /></Card>)}</div>
          ) : (
            <div className="mt-9 grid gap-4 md:grid-cols-2 lg:grid-cols-5 items-stretch">
              {products.filter((p) => p.active).map((p, idx) => {
                const featured = p.slug === 'platinum';
                return (
                  <Card key={p.id} style={featured ? { background: '#002D6B', borderColor: '#002D6B' } : undefined}
                    className={`p-5 flex flex-col card-hover ${featured ? 'text-white lg:-mt-3 lg:mb-3 shadow-xl' : ''}`}>
                    <div className="flex items-center justify-between">
                      <h3 className={`text-[17px] font-extrabold ${featured ? '!text-white' : ''}`}>{p.name}</h3>
                      {featured && <span className="text-[10px] font-bold uppercase tracking-wide bg-green/20 text-green-200 px-2 py-0.5 rounded">Top level</span>}
                      {!featured && idx === 2 && <Badge tone="green">Popular</Badge>}
                    </div>
                    <p className={`text-[11.5px] font-semibold mt-0.5 ${featured ? 'text-green-200' : 'text-green'}`}>{p.positioning}</p>
                    <div className={`mt-4 pb-4 border-b ${featured ? 'border-white/15' : 'border-line'}`}>
                      <p className={`text-[26px] font-extrabold leading-none ${featured ? '!text-white' : 'text-navy'}`}>{money(p.sampleCoverage)}</p>
                      <p className={`text-[11px] mt-1 ${featured ? 'text-white/60' : 'text-muted'}`}>sample coverage</p>
                      <p className={`mt-2.5 text-[13px] font-semibold ${featured ? 'text-white' : 'text-ink'}`}>{money(p.samplePremium)}<span className={`font-normal ${featured ? 'text-white/60' : 'text-muted'}`}> / month sample</span></p>
                    </div>
                    <p className={`text-[12px] leading-relaxed mt-3 flex-1 ${featured ? 'text-white/70' : 'text-muted'}`}>{p.description}</p>
                    <ul className="mt-3 space-y-1.5">
                      {p.benefits.slice(0, 2).map((b) => (
                        <li key={b} className={`flex gap-1.5 text-[11.5px] ${featured ? 'text-white/80' : 'text-ink/75'}`}>
                          <CheckCircle2 size={13} className={featured ? 'text-green-300 shrink-0 mt-0.5' : 'text-green shrink-0 mt-0.5'} /><span>{b}</span>
                        </li>
                      ))}
                    </ul>
                    <LinkButton to={`/plans/${p.slug}`} variant={featured ? 'primary' : 'outline'} size="sm" className="mt-5 w-full">View Plan</LinkButton>
                  </Card>
                );
              })}
            </div>
          )}
          <p className="mt-5 text-[11.5px] text-muted">Illustrative amounts only. Sample premiums are not guaranteed rates and the plans cannot be purchased until approved products are configured.</p>
        </div>
      </section>

      {/* WHY US */}
      <section className="bg-soft py-16 sm:py-20">
        <div className="container-page grid lg:grid-cols-[0.9fr_1.1fr] gap-10 lg:gap-16 items-start">
          <div className="lg:sticky lg:top-24">
            <SectionHeading eyebrow="Why Vital Care Health" title="Careful guidance, clear information, no pressure"
              sub="We built this platform around the questions people actually ask about life insurance — and around honest answers." />
            <div className="mt-7 rounded-2xl overflow-hidden">
              <img src="https://images.unsplash.com/photo-1554224155-6726b3ff858f?auto=format&fit=crop&w=900&q=80"
                alt="Household financial papers and a phone on a table" className="w-full h-56 object-cover" loading="lazy" />
            </div>
            <LinkButton to="/about" variant="outline" className="mt-5">About our approach</LinkButton>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {FEATURES.map((f) => (
              <Card key={f.title} className="p-5 card-hover">
                <span className="size-10 rounded-xl bg-green-50 text-green-dark grid place-items-center"><f.icon size={19} /></span>
                <h3 className="text-[14.5px] font-bold mt-3">{f.title}</h3>
                <p className="text-[12.5px] text-muted mt-1.5 leading-relaxed">{f.text}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="py-16 sm:py-20">
        <div className="container-page">
          <SectionHeading align="center" eyebrow="How it works" title="A clear path from question to coverage"
            sub="Seven steps, no surprises. You stay in control at every stage, and the insurer makes the final decision." />
          <ol className="mt-10 hidden lg:grid grid-cols-7 gap-3 relative">
            <div className="absolute left-[7%] right-[7%] top-5 h-px bg-line" aria-hidden="true" />
            {STEPS.map(([t, d], i) => (
              <li key={t} className="relative text-center">
                <span className="relative z-10 mx-auto size-10 rounded-full bg-white border-2 border-green text-navy font-extrabold grid place-items-center text-[13px] shadow-sm">{i + 1}</span>
                <p className="mt-3 text-[12.5px] font-bold text-navy leading-snug">{t}</p>
                <p className="mt-1 text-[11px] text-muted leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
          <ol className="mt-8 space-y-0 lg:hidden">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="relative pl-11 pb-5 border-l-2 border-line last:border-transparent ml-4">
                <span className="absolute -left-[15px] top-0 size-7 rounded-full bg-white border-2 border-green text-navy font-bold grid place-items-center text-[11px]">{i + 1}</span>
                <p className="text-[13.5px] font-bold text-navy">{t}</p>
                <p className="text-[12.5px] text-muted mt-0.5 leading-relaxed">{d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 text-center"><LinkButton to="/how-it-works" variant="outline">Read the full journey</LinkButton></div>
        </div>
      </section>

      {/* FAMILY BAND */}
      <section className="relative">
        <img src="https://images.unsplash.com/photo-1476703993599-0035a21b17a9?auto=format&fit=crop&w=1800&q=80"
          alt="A mother sitting with her two young children at home" className="w-full h-[420px] sm:h-[460px] object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-r from-navy/90 via-navy/70 to-navy/20" />
        <div className="absolute inset-0 flex items-center">
          <div className="container-page">
            <div className="max-w-xl text-white">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-green-300">Planning ahead</p>
              <h2 className="mt-3 text-[28px] sm:text-[38px] leading-[1.12] font-extrabold !text-white">The people who matter most deserve a plan, not a surprise.</h2>
              <p className="mt-4 text-[15px] text-white/80 leading-relaxed">
                Life insurance is one part of financial care. It can help your family manage a mortgage, everyday costs, and future goals. It is not a guarantee, and it does not replace savings or a wider plan.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <LinkButton to="/benefits" size="lg">Understand the benefits</LinkButton>
                <LinkButton to="/get-a-quote" variant="outline" size="lg" className="!bg-white/10 !text-white !border-white/30 hover:!bg-white/20">Request information</LinkButton>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* RESOURCES */}
      <section className="py-16 sm:py-20">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <SectionHeading eyebrow="Learn" title="Guides for confident decisions" sub="Plain-language articles on coverage, beneficiaries, payments and claims." />
            <Link to="/resources" className="text-sm font-semibold text-green-dark inline-flex items-center gap-1.5">All resources <ArrowRight size={15} /></Link>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <Link key={p.slug} to={`/resources/${p.slug}`} className="card card-hover overflow-hidden group">
                <img src={p.image} alt="" className="h-40 w-full object-cover group-hover:scale-[1.02] transition-transform duration-300" loading="lazy" />
                <div className="p-4">
                  <Badge tone="green">{p.category}</Badge>
                  <h3 className="text-[15px] font-bold mt-2.5 leading-snug group-hover:text-green-dark">{p.title}</h3>
                  <p className="text-[12.5px] text-muted mt-1.5 line-clamp-2">{p.excerpt}</p>
                  <p className="text-[11px] text-muted mt-3">{date(p.published_at)} · {p.read_minutes} min read</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="bg-soft py-16 sm:py-20">
        <div className="container-page grid lg:grid-cols-[0.8fr_1.2fr] gap-10">
          <div>
            <SectionHeading eyebrow="Questions" title="Answers, before you decide" sub="Search all questions or contact us if something is still unclear." />
            <LinkButton to="/faqs" variant="outline" className="mt-5">See all FAQs</LinkButton>
          </div>
          <Accordion items={faqs.map((f) => ({ q: f.question, a: f.answer }))} />
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="py-16 sm:py-20">
        <div className="container-page">
          <div className="relative overflow-hidden rounded-[26px] bg-navy px-6 py-12 sm:px-14 sm:py-16 text-center">
            <div className="absolute -right-16 -top-20 size-72 rounded-full bg-green/20 blur-3xl" aria-hidden="true" />
            <div className="absolute -left-10 -bottom-24 size-64 rounded-full bg-[#2BA82E]/15 blur-3xl" aria-hidden="true" />
            <div className="relative max-w-2xl mx-auto">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 text-white/90 px-3 py-1.5 text-[12px] font-semibold"><ShieldCheck size={14} /> Insurance for a Healthier Tomorrow</span>
              <h2 className="mt-4 text-[28px] sm:text-[38px] leading-[1.12] font-extrabold !text-white">Start with a question. We will help with the rest.</h2>
              <p className="mt-3 text-[15px] text-white/75">Explore the coverage levels, request information, or speak with our team. There is no obligation.</p>
              <div className="mt-7 flex flex-wrap justify-center gap-3">
                <LinkButton to="/get-a-quote" size="lg">Get Started</LinkButton>
                <LinkButton to="/contact" variant="outline" size="lg" className="!bg-white/10 !text-white !border-white/30 hover:!bg-white/20">Contact us</LinkButton>
              </div>
            </div>
          </div>
          <Disclaimer className="mt-8 text-center max-w-3xl mx-auto" />
        </div>
      </section>
    </div>
  );
}
