import React, { useEffect, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, ShieldCheck, Users, Info, X, Scale } from 'lucide-react';
import {
  Button, LinkButton, Card, SectionHeading, Badge, Disclaimer, Alert, Skeleton, Accordion, Modal
} from '../components/ui.jsx';
import { api, money } from '../lib/api.js';

export function PlansPage() {
  const [products, setProducts] = useState([]);
  const [faqs, setFaqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState([]);
  const [compare, setCompare] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/public/products'), api.get('/public/faqs')])
      .then(([p, f]) => { setProducts(p.products); setFaqs(f.faqs.slice(0, 4)); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const toggle = (slug) => setSelected((s) => s.includes(slug) ? s.filter((x) => x !== slug) : s.length >= 4 ? s : [...s, slug]);
  const chosen = products.filter((p) => selected.includes(p.slug));

  return (
    <div>
      <section className="bg-soft border-b border-line">
        <div className="container-page py-12 sm:py-16">
          <Badge tone="green">Illustrative plan guide</Badge>
          <h1 className="mt-3 text-[34px] sm:text-[44px] leading-[1.08] font-extrabold max-w-3xl">Coverage levels to start the conversation</h1>
          <p className="mt-4 text-[15.5px] text-muted max-w-2xl leading-relaxed">
            Compare five sample coverage levels from our benefits guide. Use them to understand the range of protection available. Actual products, prices and eligibility come from the issuing insurer.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <LinkButton to="/get-a-quote" size="lg">Request information</LinkButton>
            <Button variant="outline" size="lg" onClick={() => setCompare(true)} disabled={selected.length < 2}>
              <Scale size={16} /> Compare selected {selected.length > 0 && `(${selected.length})`}
            </Button>
          </div>
          <p className="mt-4 text-[12px] text-muted">Select two or more plans with the checkboxes to compare them side by side.</p>
        </div>
      </section>

      <section className="container-page py-12">
        {loading ? <div className="grid gap-5 lg:grid-cols-3"><Card className="p-6"><Skeleton rows={6} /></Card><Card className="p-6"><Skeleton rows={6} /></Card><Card className="p-6"><Skeleton rows={6} /></Card></div> : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((p) => (
              <Card key={p.id} className={`p-6 flex flex-col card-hover ${selected.includes(p.slug) ? 'ring-2 ring-green border-green' : ''}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[22px] font-extrabold">{p.name}</h2>
                    <p className="text-[12px] font-semibold text-green mt-0.5">{p.positioning}</p>
                  </div>
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-muted cursor-pointer select-none">
                    <input type="checkbox" checked={selected.includes(p.slug)} onChange={() => toggle(p.slug)} className="size-4 rounded accent-[#159B35]" aria-label={`Select ${p.name} for comparison`} />
                    Compare
                  </label>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3 rounded-xl bg-soft p-3.5">
                  <div><p className="text-[10.5px] uppercase tracking-wide text-muted font-semibold">Sample coverage</p><p className="text-[19px] font-extrabold text-navy mt-0.5">{money(p.sampleCoverage)}</p></div>
                  <div><p className="text-[10.5px] uppercase tracking-wide text-muted font-semibold">Sample monthly</p><p className="text-[19px] font-extrabold text-navy mt-0.5">{money(p.samplePremium)}</p></div>
                </div>
                <p className="text-[13px] text-muted mt-4 leading-relaxed">{p.description}</p>
                <div className="mt-4">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Potential benefits</p>
                  <ul className="mt-2 space-y-1.5">
                    {p.benefits.map((b) => <li key={b} className="flex gap-2 text-[12.5px] text-ink/80"><CheckCircle2 size={14} className="text-green shrink-0 mt-0.5" />{b}</li>)}
                  </ul>
                </div>
                <p className="mt-4 text-[12px] text-muted"><span className="font-semibold text-ink">Designed for:</span> {p.audience}</p>
                <div className="mt-auto pt-5 flex gap-2">
                  <LinkButton to={`/plans/${p.slug}`} variant="outline" size="sm" className="flex-1">View Details</LinkButton>
                  <LinkButton to={`/get-a-quote?plan=${p.slug}`} size="sm" className="flex-1">Request info</LinkButton>
                </div>
              </Card>
            ))}
          </div>
        )}
        <Disclaimer className="mt-8 border-t border-line pt-5" />
      </section>

      <section className="bg-soft py-14">
        <div className="container-page">
          <SectionHeading eyebrow="Side by side" title="Sample coverage comparison" sub="A quick view of the illustrative range. Scroll sideways on a small screen." />
          <div className="mt-6 overflow-x-auto card">
            <table className="w-full min-w-[720px] text-sm">
              <caption className="sr-only">Comparison of illustrative life insurance plans</caption>
              <thead>
                <tr className="bg-navy text-white text-left">
                  <th scope="col" className="p-3.5 font-semibold text-[12px] uppercase tracking-wide">Plan</th>
                  {products.map((p) => <th key={p.id} scope="col" className="p-3.5 font-semibold">{p.name}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {[['Sample coverage', (p) => money(p.sampleCoverage)], ['Sample monthly premium', (p) => money(p.samplePremium)],
                  ['Positioning', (p) => p.positioning], ['Designed for', (p) => p.audience],
                  ['Benefit highlights', (p) => `${p.benefits.length} listed`]].map(([label, fn]) => (
                  <tr key={label}>
                    <th scope="row" className="p-3.5 text-left font-semibold text-[12.5px] bg-soft/60">{label}</th>
                    {products.map((p) => <td key={p.id} className="p-3.5 text-[12.5px] text-ink/80">{fn(p)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="container-page py-14 grid lg:grid-cols-2 gap-10">
        <div>
          <SectionHeading eyebrow="Optional add-ons" title="Sample insurance riders" sub="Riders add specific benefits to a policy. Availability and cost depend on the insurer and the approved product." />
          <div className="mt-5 space-y-3">
            {products[0]?.riders?.map((r) => (
              <Card key={r.name} className="p-4">
                <p className="font-semibold text-[13.5px] text-navy flex items-center gap-2"><Info size={15} className="text-green" /> {r.name}</p>
                <p className="text-[12.5px] text-muted mt-1 leading-relaxed">{r.description}</p>
              </Card>
            ))}
          </div>
        </div>
        <div>
          <SectionHeading eyebrow="Eligibility" title="What the insurer will review" sub="These are general steps, not a full list of requirements. The approved product sets the real rules." />
          <Card className="mt-5 p-5">
            <ul className="space-y-2.5">
              {products[0]?.eligibility?.map((e) => (
                <li key={e} className="flex gap-2.5 text-[13px] text-ink/80"><Check size={16} className="text-green shrink-0 mt-0.5" />{e}</li>
              ))}
            </ul>
          </Card>
          <Alert tone="warn" className="mt-4" title="Nothing here is an offer">Applying does not guarantee approval, a specific price, or coverage. Only the issuing insurer can decide.</Alert>
        </div>
      </section>

      <section className="bg-soft py-14">
        <div className="container-page grid lg:grid-cols-[0.8fr_1.2fr] gap-8">
          <SectionHeading eyebrow="Questions" title="Plan questions" sub="Search the full FAQ page for more answers." />
          <Accordion items={faqs.map((f) => ({ q: f.question, a: f.answer }))} />
        </div>
      </section>

      <section className="container-page py-14 text-center">
        <h2 className="text-[26px] font-extrabold">Ready to look at the details?</h2>
        <p className="text-muted mt-2 max-w-xl mx-auto text-sm">Request information and our team will explain the next steps. No obligation.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3"><LinkButton to="/get-a-quote" size="lg">Request information</LinkButton><LinkButton to="/contact" variant="outline" size="lg">Talk to us first</LinkButton></div>
      </section>

      <Modal open={compare} onClose={() => setCompare(false)} title="Compare your selected plans" wide
        footer={<Button onClick={() => setCompare(false)}>Close</Button>}>
        {chosen.length < 2 ? <p className="text-sm text-muted">Select at least two plans.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead><tr className="text-left text-[11px] uppercase tracking-wide text-muted border-b border-line">
                <th className="py-2 pr-3">Feature</th>{chosen.map((p) => <th key={p.id} className="py-2 px-3">{p.name}</th>)}
              </tr></thead>
              <tbody className="divide-y divide-line text-[12.5px]">
                <tr><th className="py-2.5 pr-3 text-left font-semibold bg-soft/50">Sample coverage</th>{chosen.map((p) => <td key={p.id} className="py-2.5 px-3">{money(p.sampleCoverage)}</td>)}</tr>
                <tr><th className="py-2.5 pr-3 text-left font-semibold bg-soft/50">Sample premium</th>{chosen.map((p) => <td key={p.id} className="py-2.5 px-3">{money(p.samplePremium)}/mo</td>)}</tr>
                <tr><th className="py-2.5 pr-3 text-left font-semibold bg-soft/50">Designed for</th>{chosen.map((p) => <td key={p.id} className="py-2.5 px-3">{p.audience}</td>)}</tr>
                <tr><th className="py-2.5 pr-3 text-left font-semibold bg-soft/50 align-top">Benefits</th>{chosen.map((p) => <td key={p.id} className="py-2.5 px-3"><ul className="space-y-1">{p.benefits.map((b) => <li key={b}>• {b}</li>)}</ul></td>)}</tr>
              </tbody>
            </table>
            <Disclaimer className="mt-4" />
          </div>
        )}
      </Modal>
    </div>
  );
}

export function PlanDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [faqs, setFaqs] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([api.get(`/public/products/${slug}`), api.get('/public/faqs')])
      .then(([p, f]) => { setProduct(p.product); setFaqs(f.faqs.slice(0, 5)); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) return <div className="container-page py-20"><Card className="p-8"><Skeleton rows={8} /></Card></div>;
  if (error || !product) return (
    <div className="container-page py-24 text-center">
      <h1 className="text-2xl font-extrabold">Plan not found</h1>
      <p className="text-muted mt-2">{error || 'This plan may have been hidden by an administrator.'}</p>
      <LinkButton to="/plans" className="mt-5">Back to plans</LinkButton>
    </div>
  );

  return (
    <div>
      <section className="bg-navy text-white">
        <div className="container-page py-12 sm:py-14 grid lg:grid-cols-[1.2fr_0.8fr] gap-8 items-center">
          <div>
            <Link to="/plans" className="text-[12px] text-white/60 hover:text-white">← All plans</Link>
            <h1 className="mt-3 text-[36px] sm:text-[46px] font-extrabold !text-white leading-none">{product.name}</h1>
            <p className="text-green-300 font-semibold mt-2">{product.positioning}</p>
            <p className="mt-4 text-[15px] text-white/75 max-w-xl leading-relaxed">{product.description}</p>
            <p className="mt-4 text-[12.5px] text-white/60">{product.audience}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <LinkButton to={`/get-a-quote?plan=${product.slug}`} size="lg">Request Information</LinkButton>
              <Button variant="outline" size="lg" className="!bg-white/10 !text-white !border-white/30 hover:!bg-white/20" onClick={() => navigate('/contact')}>Contact us</Button>
            </div>
          </div>
          <div className="rounded-2xl bg-white p-6 text-ink shadow-xl">
            <p className="text-[11px] font-bold uppercase tracking-wide text-muted">Illustrative example</p>
            <p className="mt-2 text-[40px] leading-none font-extrabold text-navy">{money(product.sampleCoverage)}</p>
            <p className="text-[12px] text-muted mt-1">sample coverage amount</p>
            <hr className="my-4 border-line" />
            <p className="text-[26px] font-extrabold text-navy leading-none">{money(product.samplePremium)}<span className="text-[13px] font-normal text-muted"> / month</span></p>
            <p className="text-[12px] text-muted mt-1">sample monthly premium</p>
            <div className="mt-4 rounded-lg bg-amber-50 border border-amber-200 p-3 text-[11px] text-amber-800 leading-relaxed">
              Illustrative only. This is not a quote, an offer, or a guaranteed rate. Pricing depends on underwriting.
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-12 grid lg:grid-cols-[1.6fr_1fr] gap-10">
        <div>
          <h2 className="text-[22px] font-extrabold">Potential benefits</h2>
          <p className="text-sm text-muted mt-1">What this sample level is designed to help with, if the insurer approves a policy.</p>
          <ul className="mt-4 space-y-3">
            {product.benefits.map((b) => (
              <li key={b} className="flex gap-3 rounded-xl border border-line p-3.5">
                <CheckCircle2 size={18} className="text-green shrink-0 mt-0.5" />
                <span className="text-[13.5px] text-ink/85 leading-relaxed">{b}</span>
              </li>
            ))}
          </ul>

          <h2 className="text-[22px] font-extrabold mt-10">Beneficiary information</h2>
          <Card className="p-5 mt-3">
            <p className="text-[13.5px] text-ink/80 leading-relaxed">
              If a policy is issued, you name one or more beneficiaries to receive the death benefit. You can name primary beneficiaries and contingent beneficiaries, and set how the benefit is shared. Allocations must total 100%. Changes go to the issuing insurer for approval, and the portal keeps a history of every request.
            </p>
            <div className="mt-3 flex items-start gap-2 text-[12px] text-muted">
              <Users size={15} className="mt-0.5 shrink-0 text-navy" /> Beneficiary rules depend on the insurer and applicable state law.
            </div>
          </Card>

          <h2 className="text-[22px] font-extrabold mt-10">Optional rider concepts</h2>
          <div className="mt-3 grid sm:grid-cols-2 gap-3">
            {product.riders.map((r) => (
              <Card key={r.name} className="p-4">
                <p className="font-semibold text-[13px] text-navy">{r.name}</p>
                <p className="text-[12px] text-muted mt-1 leading-relaxed">{r.description}</p>
              </Card>
            ))}
          </div>

          <h2 className="text-[22px] font-extrabold mt-10">Eligibility overview</h2>
          <ul className="mt-3 space-y-2">
            {product.eligibility.map((e) => <li key={e} className="flex gap-2 text-[13px] text-ink/80"><Check size={15} className="text-green shrink-0 mt-0.5" />{e}</li>)}
          </ul>

          <h2 className="text-[22px] font-extrabold mt-10">Plan questions</h2>
          <div className="mt-3"><Accordion items={faqs.map((f) => ({ q: f.question, a: f.answer }))} /></div>
        </div>

        <aside className="space-y-4">
          <Card className="p-5">
            <p className="font-bold text-[14px] flex items-center gap-2"><ShieldCheck size={16} className="text-green" /> Next steps</p>
            <ol className="mt-3 space-y-2.5 text-[12.5px] text-muted">
              <li>1. Request information about this level.</li>
              <li>2. Our team contacts you to confirm details.</li>
              <li>3. You complete an application if you choose.</li>
              <li>4. The insurer underwrites and decides.</li>
            </ol>
            <LinkButton to={`/get-a-quote?plan=${product.slug}`} className="w-full mt-4">Request Information</LinkButton>
            <LinkButton to="/how-it-works" variant="ghost" size="sm" className="w-full mt-1.5">How it works <ArrowRight size={14} /></LinkButton>
          </Card>
          <Card className="p-5">
            <p className="font-bold text-[14px]">Important disclosures</p>
            <div className="mt-2 space-y-2.5 text-[11.5px] text-muted leading-relaxed">
              <p>Sample amounts come from a benefits guide and are illustrative examples only.</p>
              <p>This page is not an offer of insurance. Coverage, pricing and eligibility are decided by the issuing insurer after underwriting.</p>
              <p>No carrier partnership or licence number is claimed until verified.</p>
              <p>Vital Care Health does not guarantee approval, coverage, or claim payments.</p>
            </div>
          </Card>
          <Alert tone="info" title="Prefer to talk?">Call (555) 010-0140 or use the contact form. Hours: Mon–Fri, 9:00 AM–6:00 PM ET. <Link to="/contact" className="font-semibold underline">Contact page</Link></Alert>
        </aside>
      </section>
    </div>
  );
}
