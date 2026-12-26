import { Router } from 'express';
import { one, many, add, audit, getSetting, REF, ah } from '../db.js';
import { sendEmail } from '../mailer.js';
import { COMPANY, integrations } from '../config.js';

const router = Router();

const parse = (s, fallback = []) => { try { return JSON.parse(s); } catch { return fallback; } };

function mapProduct(p) {
  return {
    id: p.id, slug: p.slug, name: p.name, positioning: p.positioning, description: p.description,
    audience: p.audience,
    coverageMin: p.coverage_min, coverageMax: p.coverage_max,
    sampleCoverage: p.sample_coverage, samplePremium: p.sample_premium,
    benefits: parse(p.benefits), riders: parse(p.riders), eligibility: parse(p.eligibility),
    illustrative: !!p.illustrative, approvedPricing: !!p.approved_pricing,
    active: !!p.active, visible: !!p.visible
  };
}

router.get('/products', ah(async (req, res) => {
  const rows = await many('products', { visible: 1 }, { sort: { sort_order: 1 } });
  res.json({ products: rows.map(mapProduct) });
}));

router.get('/products/:slug', ah(async (req, res) => {
  const row = await one('products', { slug: req.params.slug, visible: 1 });
  if (!row) return res.status(404).json({ error: 'Plan not found.' });
  res.json({ product: mapProduct(row), riders: parse(row.riders) });
}));

router.get('/faqs', ah(async (req, res) => {
  const q = (req.query.q || '').toString().toLowerCase();
  let rows = await many('faqs', { published: 1 }, { sort: { sort_order: 1 } });
  if (q) rows = rows.filter((f) => `${f.question} ${f.answer} ${f.category}`.toLowerCase().includes(q));
  res.json({ faqs: rows });
}));

router.get('/posts', ah(async (req, res) => {
  const { q, category, featured } = req.query;
  let rows = await many('blog_posts', { status: 'published' }, {
    sort: { published_at: -1 },
    projection: { id: 1, slug: 1, title: 1, excerpt: 1, category: 1, author: 1, image: 1, read_minutes: 1, published_at: 1 }
  });
  if (q) rows = rows.filter((p) => `${p.title} ${p.excerpt} ${p.category}`.toLowerCase().includes(String(q).toLowerCase()));
  if (category && category !== 'All') rows = rows.filter((p) => p.category === category);
  if (featured) rows = rows.slice(0, Number(featured) || 3);
  const all = await many('blog_posts', { status: 'published' }, { projection: { category: 1 } });
  const categories = [...new Set(all.map((r) => r.category))];
  res.json({ posts: rows, categories });
}));

router.get('/posts/:slug', ah(async (req, res) => {
  const post = await one('blog_posts', { slug: req.params.slug, status: 'published' });
  if (!post) return res.status(404).json({ error: 'Article not found.' });
  const related = await many('blog_posts', { status: 'published', slug: { $ne: req.params.slug } }, {
    sort: { published_at: -1 }, limit: 3,
    projection: { id: 1, slug: 1, title: 1, excerpt: 1, category: 1, published_at: 1, image: 1 }
  });
  res.json({ post, related });
}));

router.get('/content/:key', ah(async (req, res) => {
  const row = await one('content_pages', { key: req.params.key, status: 'published' });
  if (!row) return res.status(404).json({ error: 'Content not found.' });
  const body = parse(row.body, {});
  res.json({ page: { key: row.key, title: row.title, ...body } });
}));

router.get('/company', ah(async (req, res) => {
  const [name, email, phone, address, hours, membership] = await Promise.all([
    getSetting('company_name', COMPANY.name),
    getSetting('company_email', COMPANY.email),
    getSetting('company_phone', COMPANY.phone),
    getSetting('company_address', ''),
    getSetting('company_hours', 'Monday to Friday, 9:00 AM to 6:00 PM ET'),
    getSetting('membership_enabled', 'false')
  ]);
  res.json({
    name, email, phone, address, hours,
    domain: COMPANY.domain,
    membershipEnabled: membership === 'true',
    integrations: integrations()
  });
}));

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

router.post('/quotes', ah(async (req, res) => {
  const b = req.body || {};
  if (!b.firstName?.trim() || !b.lastName?.trim()) return res.status(400).json({ error: 'Enter your first and last name.' });
  if (!emailRe.test(b.email || '')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!b.phone?.trim()) return res.status(400).json({ error: 'Enter a phone number.' });
  if (!b.consent) return res.status(400).json({ error: 'Please confirm that your details are correct.' });
  const reference = REF('VCH-QUO');
  const quote = await add('quotes', {
    reference, first_name: b.firstName.trim(), last_name: b.lastName.trim(), email: b.email, phone: b.phone,
    date_of_birth: b.dateOfBirth || null, address: b.address || null, city: b.city || null, state: b.state || null, zip: b.zip || null,
    product_id: b.productId || null, desired_coverage: Number(b.desiredCoverage) || null, payment_frequency: b.paymentFrequency || 'monthly',
    has_dependents: b.hasDependents || null, beneficiary_name: b.beneficiaryName || null, beneficiary_relationship: b.beneficiaryRelationship || null,
    tobacco: b.tobacco || null, health_notes: b.healthNotes || null, occupation: b.occupation || null, status: 'received'
  });

  const companyEmail = await getSetting('company_email', COMPANY.email);
  sendEmail({
    to: companyEmail,
    subject: `New quote request ${reference}`,
    body: `${b.firstName} ${b.lastName} requested information about ${b.productName || 'coverage'} (${b.desiredCoverage || 'not specified'}). Email: ${b.email}. Phone: ${b.phone}.`
  });
  sendEmail({
    to: b.email,
    subject: 'We received your Vital Care Health request',
    body: `Hello ${b.firstName}, thank you for your request (${reference}). A member of our team will contact you about the next steps.`
  });
  await audit(null, 'quote.created', 'quote', quote.id, `${reference} from ${b.email}`, req.ip);

  const product = b.productId ? await one('products', { id: Number(b.productId) }) : null;
  const [contactEmail, contactPhone] = await Promise.all([
    getSetting('company_email', ''), getSetting('company_phone', '')
  ]);
  res.status(201).json({
    reference,
    quote: { id: quote.id, ...b, reference, status: 'received' },
    indicativePricing: product ? {
      plan: product.name,
      monthlyPremium: product.sample_premium,
      coverageAmount: product.sample_coverage
    } : null,
    pricingNote: product
      ? `You selected the ${product.name} plan: $${Number(product.sample_premium).toFixed(2)} per month for ${Number(product.sample_coverage).toLocaleString('en-US')} USD of coverage. You can also choose this plan and pay online to activate your account right away.`
      : 'Choose a plan to see its monthly premium and start cover.',
    nextSteps: [
      'A team member reviews your request.',
      'We contact you to confirm your details.',
      'You complete an application if you wish to continue.',
      'The insurer completes underwriting and makes the decision.'
    ],
    contact: { email: contactEmail, phone: contactPhone }
  });
}));

router.post('/contact', ah(async (req, res) => {
  const b = req.body || {};
  if (!b.fullName?.trim()) return res.status(400).json({ error: 'Enter your full name.' });
  if (!emailRe.test(b.email || '')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!b.message?.trim() || b.message.trim().length < 10) return res.status(400).json({ error: 'Write a message of at least 10 characters.' });
  const reference = REF('VCH-MSG');
  const quote = await add('quotes', {
    reference, first_name: b.fullName.split(' ')[0], last_name: b.fullName.split(' ').slice(1).join(' ') || '',
    email: b.email, phone: b.phone || null, status: 'contact_message'
  });
  const companyEmail = await getSetting('company_email', COMPANY.email);
  sendEmail({
    to: companyEmail,
    subject: `Contact message: ${b.category || 'General'} (${reference})`,
    body: `${b.fullName} <${b.email}> wrote: ${b.message}`
  });
  await audit(null, 'contact.message', 'contact', quote.id, `${b.category || 'General'} / ${reference}`, req.ip);
  res.status(201).json({ ok: true, reference, message: 'Thank you. Your message is recorded and our team will reply.' });
}));

export default router;
