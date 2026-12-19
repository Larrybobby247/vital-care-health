import { Router } from 'express';
import { db, audit, notify, getSetting, REF } from '../db.js';
import { sendEmail } from '../mailer.js';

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

router.get('/products', (req, res) => {
  const rows = db.prepare('SELECT * FROM products WHERE visible = 1 ORDER BY sort_order').all();
  res.json({ products: rows.map(mapProduct), illustrativeNotice: 'Sample coverage amounts and premiums are illustrative examples only. They are not offers, quotes, or guaranteed rates.' });
});

router.get('/products/:slug', (req, res) => {
  const row = db.prepare('SELECT * FROM products WHERE slug = ? AND visible = 1').get(req.params.slug);
  if (!row) return res.status(404).json({ error: 'Plan not found.' });
  res.json({ product: mapProduct(row), riders: parse(row.riders) });
});

router.get('/faqs', (req, res) => {
  const q = (req.query.q || '').toString().toLowerCase();
  let rows = db.prepare('SELECT * FROM faqs WHERE published = 1 ORDER BY sort_order').all();
  if (q) rows = rows.filter((f) => `${f.question} ${f.answer} ${f.category}`.toLowerCase().includes(q));
  res.json({ faqs: rows });
});

router.get('/posts', (req, res) => {
  const { q, category, featured } = req.query;
  let rows = db.prepare("SELECT id, slug, title, excerpt, category, author, image, read_minutes, published_at FROM blog_posts WHERE status = 'published' ORDER BY published_at DESC").all();
  if (q) rows = rows.filter((p) => `${p.title} ${p.excerpt} ${p.category}`.toLowerCase().includes(String(q).toLowerCase()));
  if (category && category !== 'All') rows = rows.filter((p) => p.category === category);
  if (featured) rows = rows.slice(0, Number(featured) || 3);
  const categories = [...new Set(db.prepare("SELECT category FROM blog_posts WHERE status = 'published'").all().map((r) => r.category))];
  res.json({ posts: rows, categories });
});

router.get('/posts/:slug', (req, res) => {
  const post = db.prepare("SELECT * FROM blog_posts WHERE slug = ? AND status = 'published'").get(req.params.slug);
  if (!post) return res.status(404).json({ error: 'Article not found.' });
  const related = db.prepare("SELECT id, slug, title, excerpt, category, published_at, image FROM blog_posts WHERE status = 'published' AND slug != ? ORDER BY published_at DESC LIMIT 3").all(req.params.slug);
  res.json({ post, related });
});

router.get('/content/:key', (req, res) => {
  const row = db.prepare("SELECT * FROM content_pages WHERE key = ? AND status = 'published'").get(req.params.key);
  if (!row) return res.status(404).json({ error: 'Content not found.' });
  const body = parse(row.body, {});
  res.json({ page: { key: row.key, title: row.title, ...body } });
});

router.get('/company', (req, res) => {
  res.json({
    name: getSetting('company_name', 'Vital Care Health'),
    email: getSetting('company_email', ''),
    phone: getSetting('company_phone', ''),
    address: getSetting('company_address', ''),
    hours: getSetting('company_hours', ''),
    membershipEnabled: getSetting('membership_enabled', 'false') === 'true',
    integrations: {
      payments: 'pending_configuration',
      email: 'pending_configuration',
      sms: 'pending_configuration',
      storage: 'pending_configuration',
      esignature: 'pending_configuration',
      carrier: 'pending_configuration'
    }
  });
});

const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

router.post('/quotes', (req, res) => {
  const b = req.body || {};
  if (!b.firstName?.trim() || !b.lastName?.trim()) return res.status(400).json({ error: 'Enter your first and last name.' });
  if (!emailRe.test(b.email || '')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!b.phone?.trim()) return res.status(400).json({ error: 'Enter a phone number.' });
  if (!b.consent) return res.status(400).json({ error: 'Please confirm you understand that this is not an offer of insurance.' });
  const reference = REF('VCH-QUO');
  const info = db.prepare(
    `INSERT INTO quotes (reference, first_name, last_name, email, phone, date_of_birth, address, city, state, zip,
      product_id, desired_coverage, payment_frequency, has_dependents, beneficiary_name, beneficiary_relationship,
      tobacco, health_notes, occupation, status)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run(reference, b.firstName.trim(), b.lastName.trim(), b.email, b.phone, b.dateOfBirth || null,
    b.address || null, b.city || null, b.state || null, b.zip || null,
    b.productId || null, Number(b.desiredCoverage) || null, b.paymentFrequency || 'monthly',
    b.hasDependents || null, b.beneficiaryName || null, b.beneficiaryRelationship || null,
    b.tobacco || null, b.healthNotes || null, b.occupation || null, 'received');

  sendEmail({
    to: getSetting('company_email', 'hello@example.com'),
    subject: `New quote request ${reference}`,
    body: `${b.firstName} ${b.lastName} requested information about ${b.productName || 'coverage'} (${b.desiredCoverage || 'not specified'}). Email: ${b.email}. Phone: ${b.phone}.`
  });
  sendEmail({
    to: b.email,
    subject: 'We received your Vital Care Health request',
    body: `Hello ${b.firstName}, thank you for your request (${reference}). A team member will contact you. This is not an offer of insurance and no price is confirmed.`
  });
  audit(null, 'quote.created', 'quote', info.lastInsertRowid, `${reference} from ${b.email}`, req.ip);

  const product = b.productId ? db.prepare('SELECT * FROM products WHERE id = ?').get(b.productId) : null;
  res.status(201).json({
    reference,
    quote: { id: Number(info.lastInsertRowid), ...b, reference, status: 'received' },
    indicativePricing: null,
    pricingNote: product && product.approved_pricing
      ? 'Approved pricing is available for this product.'
      : 'Official pricing is not configured for this product. A team member must provide an official quote. No price shown on this site is a quote.',
    nextSteps: [
      'A team member reviews your request.',
      'We contact you to confirm your details.',
      'You complete an application if you wish to continue.',
      'The insurer completes underwriting and makes the decision.'
    ],
    contact: { email: getSetting('company_email', ''), phone: getSetting('company_phone', '') }
  });
});

router.post('/contact', (req, res) => {
  const b = req.body || {};
  if (!b.fullName?.trim()) return res.status(400).json({ error: 'Enter your full name.' });
  if (!emailRe.test(b.email || '')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!b.message?.trim() || b.message.trim().length < 10) return res.status(400).json({ error: 'Write a message of at least 10 characters.' });
  const reference = REF('VCH-MSG');
  const info = db.prepare('INSERT INTO quotes (reference, first_name, last_name, email, phone, status) VALUES (?,?,?,?,?,?)')
    .run(reference, b.fullName.split(' ')[0], b.fullName.split(' ').slice(1).join(' ') || '', b.email, b.phone || null, 'contact_message');
  sendEmail({
    to: getSetting('company_email', 'hello@example.com'),
    subject: `Contact message: ${b.category || 'General'} (${reference})`,
    body: `${b.fullName} <${b.email}> wrote: ${b.message}`
  });
  audit(null, 'contact.message', 'contact', info.lastInsertRowid, `${b.category || 'General'} / ${reference}`, req.ip);
  res.status(201).json({ ok: true, reference, message: 'Thank you. Your message is recorded and our team will reply.' });
});

export default router;
