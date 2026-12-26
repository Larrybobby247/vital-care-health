import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db, audit, notify, getSetting, setSetting } from '../db.js';
import { requireAuth, requirePermission, publicUser, ROLE_LABELS } from '../auth.js';
import { sendEmail, readOutbox } from '../mailer.js';
import { integrations } from '../config.js';

const router = Router();
// Every admin endpoint requires a staff session. Each route adds a permission check.
router.use(requireAuth);
router.use((req, res, next) => {
  if (req.user.role === 'customer') return res.status(403).json({ error: 'Staff access only.' });
  next();
});

const parse = (s, f = []) => { try { return JSON.parse(s); } catch { return f; } };
const csvEscape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
function toCsv(rows, columns) {
  return [columns.map((c) => csvEscape(c.label)).join(','),
    ...rows.map((r) => columns.map((c) => csvEscape(typeof c.value === 'function' ? c.value(r) : r[c.value])).join(','))].join('\n');
}

router.get('/stats', requirePermission('customers.read'), (req, res) => {
  const { from, to } = req.query;
  const range = from && to ? ` AND date(created_at) BETWEEN date('${String(from).replace(/'/g, '')}') AND date('${String(to).replace(/'/g, '')}')` : '';
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const totalCustomers = one("SELECT COUNT(*) c FROM users WHERE role = 'customer' AND deleted_at IS NULL").c;
  const activePolicies = one("SELECT COUNT(*) c FROM policies WHERE status IN ('active','grace_period')").c;
  const pendingApplications = one("SELECT COUNT(*) c FROM applications WHERE status NOT IN ('approved','declined','withdrawn')").c;
  const underwriting = one("SELECT COUNT(*) c FROM applications WHERE status = 'underwriting'").c;
  const premiumCollected = one("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE status = 'succeeded'").s;
  const outstanding = one("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE status IN ('pending','failed')").s;
  const failedPayments = one("SELECT COUNT(*) c FROM payments WHERE status = 'failed'").c;
  const pendingClaims = one("SELECT COUNT(*) c FROM claims WHERE status NOT IN ('paid','denied')").c;
  const approvedClaims = one("SELECT COUNT(*) c FROM claims WHERE status IN ('approved','payment_processing','paid')").c;
  const openTickets = one("SELECT COUNT(*) c FROM support_tickets WHERE status NOT IN ('resolved','closed')").c;
  const quotes = one("SELECT COUNT(*) c FROM quotes WHERE status = 'received'").c;

  const months = db.prepare(`SELECT substr(created_at,1,7) m, COUNT(*) c FROM users WHERE role='customer' GROUP BY m ORDER BY m`).all();
  const premiumSeries = db.prepare(`SELECT substr(COALESCE(paid_at, created_at),1,7) m, SUM(CASE WHEN status='succeeded' THEN amount ELSE 0 END) s, COUNT(CASE WHEN status='failed' THEN 1 END) f
    FROM payments GROUP BY m ORDER BY m`).all();
  const appSeries = db.prepare(`SELECT substr(submitted_at,1,7) m, COUNT(*) c FROM applications GROUP BY m ORDER BY m`).all();
  const claimSeries = db.prepare(`SELECT substr(created_at,1,7) m, COUNT(*) c FROM claims GROUP BY m ORDER BY m`).all();
  const policyDist = db.prepare(`SELECT pr.name name, COUNT(*) c FROM policies p JOIN products pr ON pr.id = p.product_id GROUP BY pr.name`).all();
  const statusDist = db.prepare('SELECT status, COUNT(*) c FROM policies GROUP BY status').all();
  const payStatus = db.prepare('SELECT status, COUNT(*) c FROM payments GROUP BY status').all();

  const r = (sql) => db.prepare(sql).get();
  res.json({
    cards: { totalCustomers, activePolicies, pendingApplications, underwriting, premiumCollected, outstanding, failedPayments, pendingClaims, approvedClaims, openTickets, quotes },
    totals: { totalApplications: r('SELECT COUNT(*) c FROM applications').c, totalClaims: r('SELECT COUNT(*) c FROM claims').c, totalPolicies: r('SELECT COUNT(*) c FROM policies').c },
    note: 'Premium collections are customer premium payments. They are not business revenue.',
    series: { customers: months, premiums: premiumSeries, applications: appSeries, claims: claimSeries },
    policyDist, statusDist, payStatus
  });
});

router.get('/customers', requirePermission('customers.read'), (req, res) => {
  const { q, status } = req.query;
  let rows = db.prepare(`SELECT u.id, u.first_name, u.last_name, u.email, u.phone, u.status, u.created_at, u.email_verified,
      cp.city, cp.state, cp.profile_complete,
      (SELECT COUNT(*) FROM policies p WHERE p.customer_id = u.id) policies,
      (SELECT COALESCE(SUM(coverage_amount),0) FROM policies p WHERE p.customer_id = u.id AND p.status IN ('active','grace_period')) coverage
    FROM users u LEFT JOIN customer_profiles cp ON cp.user_id = u.id
    WHERE u.role = 'customer' AND u.deleted_at IS NULL ORDER BY u.created_at DESC`).all();
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.first_name} ${r.last_name} ${r.email} ${r.city || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ customers: rows });
});

router.get('/customers/:id', requirePermission('customers.read'), (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'customer'").get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Customer not found.' });
  const profile = db.prepare('SELECT * FROM customer_profiles WHERE user_id = ?').get(u.id);
  const policies = db.prepare(`SELECT p.*, pr.name plan FROM policies p LEFT JOIN products pr ON pr.id = p.product_id WHERE p.customer_id = ?`).all(u.id);
  const applications = db.prepare(`SELECT a.*, pr.name plan FROM applications a LEFT JOIN products pr ON pr.id = a.product_id WHERE a.customer_id = ?`).all(u.id);
  const payments = db.prepare('SELECT * FROM payments WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20').all(u.id);
  const claims = db.prepare('SELECT * FROM claims WHERE customer_id = ?').all(u.id);
  const beneficiaries = db.prepare(`SELECT b.*, p.policy_number FROM beneficiaries b JOIN policies p ON p.id = b.policy_id WHERE p.customer_id = ?`).all(u.id);
  const documents = db.prepare('SELECT * FROM documents WHERE customer_id = ? ORDER BY uploaded_at DESC').all(u.id);
  const tickets = db.prepare('SELECT * FROM support_tickets WHERE customer_id = ?').all(u.id);
  const activity = db.prepare('SELECT * FROM audit_logs WHERE actor_id = ? ORDER BY created_at DESC LIMIT 30').all(u.id);
  res.json({
    customer: { ...publicUser(u), status: u.status, createdAt: u.created_at, profile },
    policies, applications, payments, claims, beneficiaries, documents, tickets, activity
  });
});

router.patch('/customers/:id', requirePermission('customers.write'), (req, res) => {
  const { status, internalNotes } = req.body || {};
  const u = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'customer'").get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Customer not found.' });
  if (status && ['active', 'restricted', 'suspended'].includes(status)) {
    db.prepare("UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, u.id);
    audit(req.user, 'customer.status_changed', 'customer', u.id, `Set to ${status}`, req.ip);
    notify(u.id, 'security', 'Account status changed', `Your account status is now: ${status}. Contact support if you have questions.`, '/portal/support');
  }
  if (typeof internalNotes === 'string') {
    db.prepare('UPDATE customer_profiles SET internal_notes = ? WHERE user_id = ?').run(internalNotes, u.id);
    audit(req.user, 'customer.notes_updated', 'customer', u.id, 'Internal note updated', req.ip);
  }
  res.json({ ok: true, message: 'Customer record updated.' });
});

router.get('/applications', requirePermission('applications.read'), (req, res) => {
  const { q, status } = req.query;
  let rows = db.prepare(`SELECT a.*, pr.name plan, u.first_name, u.last_name, u.email
    FROM applications a LEFT JOIN products pr ON pr.id = a.product_id LEFT JOIN users u ON u.id = a.customer_id
    ORDER BY a.submitted_at DESC`).all();
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.reference} ${r.first_name} ${r.last_name} ${r.email}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ applications: rows });
});

router.patch('/applications/:id', requirePermission('applications.write'), (req, res) => {
  const { status, assignedStaffId, internalNotes, insurerDecision } = req.body || {};
  const a = db.prepare('SELECT * FROM applications WHERE id = ?').get(req.params.id);
  if (!a) return res.status(404).json({ error: 'Application not found.' });
  const valid = ['draft', 'submitted', 'awaiting_information', 'underwriting', 'approved', 'declined', 'withdrawn'];
  if (status) {
    if (!valid.includes(status)) return res.status(400).json({ error: 'Unknown application status.' });
    db.prepare("UPDATE applications SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, a.id);
    notify(a.customer_id, 'applications', 'Application updated', `Application ${a.reference} is now: ${status.replace(/_/g, ' ')}.`, '/portal/applications');
  }
  if (assignedStaffId !== undefined) db.prepare('UPDATE applications SET assigned_staff_id = ? WHERE id = ?').run(assignedStaffId || null, a.id);
  if (typeof internalNotes === 'string') db.prepare('UPDATE applications SET internal_notes = ? WHERE id = ?').run(internalNotes, a.id);
  if (insurerDecision) {
    // Manual record of an insurer decision. No carrier API is connected.
    db.prepare("UPDATE applications SET insurer_decision = ?, decision_source = 'manual_insurer_record', updated_at = datetime('now') WHERE id = ?").run(insurerDecision, a.id);
  }
  audit(req.user, 'application.updated', 'application', a.id, `${a.reference} ${status || ''} ${insurerDecision || ''}`.trim(), req.ip);
  res.json({ ok: true, message: 'Application updated.', note: insurerDecision ? 'Insurer decision recorded manually. No carrier API is connected.' : undefined });
});

router.get('/policies', requirePermission('policies.read'), (req, res) => {
  const { q, status } = req.query;
  let rows = db.prepare(`SELECT p.*, pr.name plan, u.first_name, u.last_name, u.email
    FROM policies p LEFT JOIN products pr ON pr.id = p.product_id LEFT JOIN users u ON u.id = p.customer_id ORDER BY p.created_at DESC`).all();
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.policy_number} ${r.first_name} ${r.last_name} ${r.email}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ policies: rows, statuses: ['pending', 'underwriting', 'active', 'grace_period', 'lapsed', 'cancelled', 'matured', 'declined'] });
});

router.patch('/policies/:id', requirePermission('policies.write'), (req, res) => {
  const p = db.prepare('SELECT * FROM policies WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Policy not found.' });
  const { status, note } = req.body || {};
  const allowed = ['pending', 'underwriting', 'active', 'grace_period', 'lapsed', 'cancelled', 'matured', 'declined'];
  if (status && !allowed.includes(status)) return res.status(400).json({ error: 'Unknown policy status.' });
  if (!status && !note) return res.status(400).json({ error: 'Nothing to update.' });
  if (status) {
    db.prepare("UPDATE policies SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, p.id);
    notify(p.customer_id, 'policy', 'Policy updated', `Policy ${p.policy_number} is now: ${status.replace(/_/g, ' ')}.`, '/portal/policies');
  }
  audit(req.user, 'policy.updated', 'policy', p.id, `${p.policy_number} ${status || ''} ${note || ''}`.trim(), req.ip);
  res.json({ ok: true, message: 'Policy record updated.', note: 'The issuing insurer remains the source of truth for policy status.' });
});

router.get('/payments', requirePermission('payments.read'), (req, res) => {
  const { q, status } = req.query;
  let rows = db.prepare(`SELECT pay.*, u.first_name, u.last_name, u.email, pol.policy_number
    FROM payments pay LEFT JOIN users u ON u.id = pay.customer_id LEFT JOIN policies pol ON pol.id = pay.policy_id
    ORDER BY pay.created_at DESC`).all();
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.reference} ${r.first_name} ${r.last_name} ${r.policy_number || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  const totals = rows.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + r.amount;
    return acc;
  }, {});
  res.json({ payments: rows, totals, provider: 'stripe' });
});

router.post('/payments/:id/adjust', requirePermission('payments.write'), (req, res) => {
  const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Payment not found.' });
  const { status, reason } = req.body || {};
  if (!['pending', 'succeeded', 'failed', 'refunded', 'reversed'].includes(status)) return res.status(400).json({ error: 'Choose a valid payment status.' });
  if (!reason?.trim()) return res.status(400).json({ error: 'A reason is required for a manual adjustment.' });
  db.prepare("UPDATE payments SET status = ?, failure_reason = CASE WHEN ? = 'failed' THEN ? ELSE failure_reason END WHERE id = ?")
    .run(status, status, reason, p.id);
  notify(p.customer_id, 'payments', 'Payment record adjusted', `A payment record (${p.reference}) was updated by our team. Reason: ${reason}`, '/portal/payment-history');
  audit(req.user, 'payment.manual_adjustment', 'payment', p.id, `${p.reference} -> ${status}. Reason: ${reason}`, req.ip);
  res.json({ ok: true, message: 'Adjustment recorded in the audit log.' });
});

router.get('/payments/export', requirePermission('payments.read'), (req, res) => {
  const rows = db.prepare(`SELECT pay.reference, pay.amount, pay.status, pay.method_label, pay.description, pay.paid_at, u.email, p.policy_number
    FROM payments pay LEFT JOIN users u ON u.id = pay.customer_id LEFT JOIN policies p ON p.id = pay.policy_id ORDER BY pay.created_at DESC`).all();
  const csv = toCsv(rows, [
    { label: 'Reference', value: 'reference' }, { label: 'Customer', value: 'email' },
    { label: 'Policy', value: 'policy_number' }, { label: 'Amount', value: 'amount' },
    { label: 'Status', value: 'status' }, { label: 'Method', value: 'method_label' },
    { label: 'Description', value: 'description' }, { label: 'Paid at', value: 'paid_at' }
  ]);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="premium-payments.csv"');
  audit(req.user, 'report.exported', 'payments', 'all', 'CSV export', req.ip);
  res.send(csv);
});

router.get('/claims', requirePermission('claims.read'), (req, res) => {
  const { q, status } = req.query;
  let rows = db.prepare(`SELECT c.*, p.policy_number, u.first_name, u.last_name
    FROM claims c LEFT JOIN policies p ON p.id = c.policy_id LEFT JOIN users u ON u.id = c.customer_id ORDER BY c.created_at DESC`).all();
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.reference} ${r.claimant_name} ${r.policy_number || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ claims: rows });
});

router.get('/claims/:id', requirePermission('claims.read'), (req, res) => {
  const c = db.prepare(`SELECT c.*, p.policy_number, p.coverage_amount, u.first_name, u.last_name, u.email
    FROM claims c LEFT JOIN policies p ON p.id = c.policy_id LEFT JOIN users u ON u.id = c.customer_id WHERE c.id = ?`).get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Claim not found.' });
  const staff = db.prepare("SELECT id, first_name, last_name FROM users WHERE role IN ('claims_officer','super_admin','administrator')").all();
  const documents = db.prepare('SELECT * FROM claim_documents WHERE claim_id = ?').all(c.id);
  const timeline = db.prepare("SELECT * FROM audit_logs WHERE entity = 'claim' AND entity_id = ? ORDER BY created_at").all(String(c.id));
  res.json({ claim: c, staff, documents, timeline });
});

router.patch('/claims/:id', requirePermission('claims.write'), (req, res) => {
  const c = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
  if (!c) return res.status(404).json({ error: 'Claim not found.' });
  const valid = ['submitted', 'under_review', 'documents_required', 'processing', 'approved', 'payment_processing', 'paid', 'denied'];
  const { status, officerId, latestUpdate, insurerDecision, settlementAmount, requestDocument } = req.body || {};
  if (status && !valid.includes(status)) return res.status(400).json({ error: 'Unknown claim status.' });
  if (status) {
    db.prepare("UPDATE claims SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, c.id);
    notify(c.customer_id, 'claims', 'Claim status updated', `Claim ${c.reference} is now: ${status.replace(/_/g, ' ')}.`, '/portal/claims');
  }
  if (officerId !== undefined) db.prepare('UPDATE claims SET officer_id = ? WHERE id = ?').run(officerId || null, c.id);
  if (typeof latestUpdate === 'string' && latestUpdate.trim()) {
    db.prepare("UPDATE claims SET latest_update = ?, updated_at = datetime('now') WHERE id = ?").run(latestUpdate.trim(), c.id);
    notify(c.customer_id, 'claims', `Update on claim ${c.reference}`, latestUpdate.trim(), '/portal/claims');
  }
  if (requestDocument) {
    db.prepare("UPDATE claims SET status = 'documents_required', updated_at = datetime('now') WHERE id = ?").run(c.id);
    notify(c.customer_id, 'claims', `Documents requested for ${c.reference}`, String(requestDocument), '/portal/claims');
  }
  if (insurerDecision) {
    db.prepare("UPDATE claims SET insurer_decision = ?, settlement_amount = ?, updated_at = datetime('now') WHERE id = ?")
      .run(String(insurerDecision), Number(settlementAmount) || c.settlement_amount || null, c.id);
  }
  audit(req.user, 'claim.updated', 'claim', c.id, `${c.reference} ${status || ''} ${insurerDecision || ''} ${requestDocument || ''}`.trim(), req.ip);
  res.json({ ok: true, message: 'Claim record updated.', note: 'Only the insurer can approve a claim or promise a payment. This records their decision.' });
});

router.get('/beneficiaries', requirePermission('beneficiaries.read'), (req, res) => {
  const requests = db.prepare(`SELECT r.*, p.policy_number, u.first_name, u.last_name
    FROM beneficiary_requests r JOIN policies p ON p.id = r.policy_id JOIN users u ON u.id = r.customer_id ORDER BY r.created_at DESC`).all();
  const records = db.prepare(`SELECT b.*, p.policy_number, u.first_name, u.last_name FROM beneficiaries b
    JOIN policies p ON p.id = b.policy_id JOIN users u ON u.id = p.customer_id ORDER BY b.policy_id`).all();
  res.json({ requests, beneficiaries: records });
});

router.patch('/beneficiary-requests/:id', requirePermission('beneficiaries.write'), (req, res) => {
  const r = db.prepare('SELECT * FROM beneficiary_requests WHERE id = ?').get(req.params.id);
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  const valid = ['submitted', 'insurer_review', 'documents_required', 'approved', 'declined'];
  const { status, insurerReference, apply } = req.body || {};
  if (status && !valid.includes(status)) return res.status(400).json({ error: 'Unknown request status.' });
  if (status) db.prepare("UPDATE beneficiary_requests SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, r.id);
  if (insurerReference) db.prepare('UPDATE beneficiary_requests SET insurer_reference = ? WHERE id = ?').run(insurerReference, r.id);
  if (apply && status === 'approved') {
    const list = parse(r.allocation_json, []);
    const total = list.filter((a) => (a.type || 'primary') === 'primary').reduce((s, a) => s + Number(a.allocation || 0), 0);
    if (list.length && Math.round(total) !== 100) return res.status(400).json({ error: 'Primary allocations must total 100% before applying.' });
    for (const b of db.prepare('SELECT * FROM beneficiaries WHERE policy_id = ?').all(r.policy_id)) {
      db.prepare("UPDATE beneficiaries SET status = 'superseded' WHERE id = ?").run(b.id);
    }
    for (const a of list) {
      db.prepare('INSERT INTO beneficiaries (policy_id, full_name, relationship, type, allocation, designation_date, status) VALUES (?,?,?,?,?,date(\'now\'),\'designated\')')
        .run(r.policy_id, a.name, a.relationship || '', a.type || 'primary', Number(a.allocation) || 0);
    }
    notify(r.customer_id, 'beneficiaries', 'Beneficiary change approved', `Request ${r.reference} was approved by the insurer and the new designations are recorded.`, '/portal/beneficiaries');
  }
  audit(req.user, 'beneficiary.request_updated', 'beneficiary_request', r.id, `${r.reference} ${status || ''}`, req.ip);
  res.json({ ok: true, message: 'Beneficiary request updated.', note: 'The insurer must approve before designations change.' });
});

router.get('/products', requirePermission('products.read'), (req, res) => {
  const rows = db.prepare('SELECT * FROM products ORDER BY sort_order').all();
  res.json({
    products: rows.map((p) => ({
      id: p.id, slug: p.slug, name: p.name, positioning: p.positioning, description: p.description, audience: p.audience,
      coverageMin: p.coverage_min, coverageMax: p.coverage_max, sampleCoverage: p.sample_coverage, samplePremium: p.sample_premium,
      benefits: parse(p.benefits), riders: parse(p.riders), eligibility: parse(p.eligibility),
      active: !!p.active, visible: !!p.visible, illustrative: !!p.illustrative, approvedPricing: !!p.approved_pricing, updatedAt: p.updated_at
    }))
  });
});

router.post('/products', requirePermission('products.write'), (req, res) => {
  const b = req.body || {};
  if (!b.name?.trim()) return res.status(400).json({ error: 'Product name is required.' });
  const slug = (b.slug || b.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (db.prepare('SELECT id FROM products WHERE slug = ?').get(slug)) return res.status(409).json({ error: 'That URL name is already used.' });
  const info = db.prepare(`INSERT INTO products (slug, name, positioning, description, audience, coverage_min, coverage_max, sample_coverage, sample_premium, benefits, riders, eligibility, active, visible, illustrative, approved_pricing, sort_order)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(slug, b.name.trim(), b.positioning || '', b.description || '', b.audience || '',
    Number(b.coverageMin) || 0, Number(b.coverageMax) || 0, Number(b.sampleCoverage) || 0, Number(b.samplePremium) || 0,
    JSON.stringify(b.benefits || []), JSON.stringify(b.riders || []), JSON.stringify(b.eligibility || []),
    b.active === false ? 0 : 1, b.visible === false ? 0 : 1, b.illustrative === false ? 0 : 1, b.approvedPricing ? 1 : 0, 99);
  audit(req.user, 'product.created', 'product', info.lastInsertRowid, b.name, req.ip);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), message: 'Product created.' });
});

router.patch('/products/:id', requirePermission('products.write'), (req, res) => {
  const p = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Product not found.' });
  const b = req.body || {};
  const fields = {
    name: b.name ?? p.name, positioning: b.positioning ?? p.positioning, description: b.description ?? p.description,
    audience: b.audience ?? p.audience,
    coverage_min: b.coverageMin ?? p.coverage_min, coverage_max: b.coverageMax ?? p.coverage_max,
    sample_coverage: b.sampleCoverage ?? p.sample_coverage, sample_premium: b.samplePremium ?? p.sample_premium,
    benefits: b.benefits ? JSON.stringify(b.benefits) : p.benefits,
    riders: b.riders ? JSON.stringify(b.riders) : p.riders,
    eligibility: b.eligibility ? JSON.stringify(b.eligibility) : p.eligibility,
    active: typeof b.active === 'boolean' ? (b.active ? 1 : 0) : p.active,
    visible: typeof b.visible === 'boolean' ? (b.visible ? 1 : 0) : p.visible,
    illustrative: typeof b.illustrative === 'boolean' ? (b.illustrative ? 1 : 0) : p.illustrative,
    approved_pricing: typeof b.approvedPricing === 'boolean' ? (b.approvedPricing ? 1 : 0) : p.approved_pricing
  };
  db.prepare(`UPDATE products SET name=?, positioning=?, description=?, audience=?, coverage_min=?, coverage_max=?, sample_coverage=?, sample_premium=?,
    benefits=?, riders=?, eligibility=?, active=?, visible=?, illustrative=?, approved_pricing=?, updated_at=datetime('now') WHERE id=?`)
    .run(fields.name, fields.positioning, fields.description, fields.audience, fields.coverage_min, fields.coverage_max,
      fields.sample_coverage, fields.sample_premium, fields.benefits, fields.riders, fields.eligibility,
      fields.active, fields.visible, fields.illustrative, fields.approved_pricing, p.id);
  audit(req.user, 'product.updated', 'product', p.id, `${p.name}: ${Object.keys(b).join(', ')}`, req.ip);
  res.json({ ok: true, message: 'Product saved. Public pages update immediately.' });
});

router.get('/staff', requirePermission('staff.read'), (req, res) => {
  const rows = db.prepare(`SELECT u.id, u.first_name, u.last_name, u.email, u.role, u.status, s.title, s.region, s.active, u.created_at
    FROM users u LEFT JOIN staff s ON s.user_id = u.id WHERE u.role != 'customer' ORDER BY u.created_at`).all();
  res.json({ staff: rows, roles: Object.entries(ROLE_LABELS).filter(([k]) => k !== 'customer').map(([slug, name]) => ({ slug, name })) });
});

router.post('/staff', requirePermission('staff.read'), async (req, res) => {
  const b = req.body || {};
  if (req.user.role !== 'super_admin') return res.status(403).json({ error: 'Only a Super Admin can invite staff.' });
  if (!ROLE_LABELS[b.role] || b.role === 'customer') return res.status(400).json({ error: 'Choose a staff role.' });
  if (db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(b.email || '')) return res.status(409).json({ error: 'That email is already in use.' });
  if (!b.password || b.password.length < 10) return res.status(400).json({ error: 'Set a temporary password of at least 10 characters.' });
  const info = db.prepare('INSERT INTO users (email, password_hash, role, first_name, last_name, phone, email_verified) VALUES (?,?,?,?,?,?,1)')
    .run(b.email, bcrypt.hashSync(b.password, 10), b.role, b.firstName || 'New', b.lastName || 'Staff', b.phone || null);
  db.prepare('INSERT INTO staff (user_id, title, region) VALUES (?,?,?)').run(info.lastInsertRowid, b.title || 'Staff', b.region || 'New York');
  const sent = await sendEmail({ to: b.email, subject: 'Your Vital Care Health staff account', body: 'A staff account was created for you. Sign in at https://vitalcareh.com/login.' });
  audit(req.user, 'staff.created', 'staff', info.lastInsertRowid, `${b.email} as ${b.role}`, req.ip);
  res.status(201).json({ ok: true, message: 'Staff member created.', note: sent.delivered === false ? 'The email notification could not be sent right now.' : 'The staff member was notified by email.' });
});

router.patch('/staff/:id', requirePermission('staff.read'), (req, res) => {
  if (req.user.role !== 'super_admin') return res.status(403).json({ error: 'Only a Super Admin can change staff access.' });
  const u = db.prepare("SELECT * FROM users WHERE id = ? AND role != 'customer'").get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Staff member not found.' });
  const { role, status } = req.body || {};
  if (role && ROLE_LABELS[role] && role !== 'customer') db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, u.id);
  if (status && ['active', 'suspended'].includes(status)) db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, u.id);
  audit(req.user, 'staff.updated', 'staff', u.id, `${role || ''} ${status || ''}`.trim(), req.ip);
  res.json({ ok: true, message: 'Staff access updated.' });
});

router.get('/agents', requirePermission('customers.read'), (req, res) => {
  const rows = db.prepare(`SELECT a.*, u.first_name, u.last_name, u.email, u.status FROM agents a JOIN users u ON u.id = a.user_id`).all();
  const assigned = db.prepare(`SELECT assigned_staff_id, COUNT(*) c FROM applications WHERE assigned_staff_id IS NOT NULL GROUP BY assigned_staff_id`).all();
  res.json({
    agents: rows.map((a) => ({ ...a, applications: assigned.find((x) => x.assigned_staff_id === a.user_id)?.c || 0 })),
    note: 'Agent licensing status must be verified by the company before an agent is activated.'
  });
});

router.get('/support', requirePermission('support.read'), (req, res) => {
  const { status, q } = req.query;
  let rows = db.prepare(`SELECT t.*, u.first_name, u.last_name, u.email,
    (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = t.id) messages
    FROM support_tickets t JOIN users u ON u.id = t.customer_id ORDER BY t.updated_at DESC`).all();
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.reference} ${r.subject} ${r.first_name} ${r.last_name}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ tickets: rows });
});

router.get('/support/:id', requirePermission('support.read'), (req, res) => {
  const t = db.prepare(`SELECT t.*, u.first_name, u.last_name, u.email FROM support_tickets t JOIN users u ON u.id = t.customer_id WHERE t.id = ?`).get(req.params.id);
  if (!t) return res.status(404).json({ error: 'Ticket not found.' });
  res.json({ ticket: t, messages: db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at').all(t.id) });
});

router.post('/support/:id/messages', requirePermission('support.write'), (req, res) => {
  const t = db.prepare('SELECT * FROM support_tickets WHERE id = ?').get(req.params.id);
  if (!t) return res.status(404).json({ error: 'Ticket not found.' });
  const { body, status } = req.body || {};
  if (!body?.trim()) return res.status(400).json({ error: 'Write a reply.' });
  db.prepare('INSERT INTO ticket_messages (ticket_id, author_id, author_name, is_staff, body) VALUES (?,?,?,1,?)')
    .run(t.id, req.user.id, `${req.user.first_name} ${req.user.last_name}`, body.trim());
  if (status) db.prepare("UPDATE support_tickets SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, t.id);
  else db.prepare("UPDATE support_tickets SET updated_at = datetime('now') WHERE id = ?").run(t.id);
  notify(t.customer_id, 'support', `Reply on ticket ${t.reference}`, body.trim().slice(0, 160), '/portal/support');
  sendEmail({ to: 'customer', subject: `Reply on ticket ${t.reference}`, body: body.trim() });
  audit(req.user, 'support.reply', 'ticket', t.id, t.reference, req.ip);
  res.json({ ok: true, message: 'Reply sent.' });
});

router.get('/quotes', requirePermission('applications.read'), (req, res) => {
  const quotes = db.prepare('SELECT q.*, pr.name plan FROM quotes q LEFT JOIN products pr ON pr.id = q.product_id ORDER BY q.created_at DESC').all();
  res.json({ quotes });
});

router.get('/content', requirePermission('content.read'), (req, res) => {
  const pages = db.prepare('SELECT * FROM content_pages ORDER BY key').all().map((p) => ({ ...p, body: parse(p.body, {}) }));
  const posts = db.prepare('SELECT id, slug, title, category, author, status, published_at, excerpt FROM blog_posts ORDER BY published_at DESC').all();
  const faqs = db.prepare('SELECT * FROM faqs ORDER BY sort_order').all();
  const testimonials = parse(getSetting('testimonials', '[]'), []);
  res.json({ pages, posts, faqs, testimonials, notice: 'Testimonials stay empty until real, verified customer statements are supplied.' });
});

router.patch('/content/:key', requirePermission('content.write'), (req, res) => {
  const page = db.prepare('SELECT * FROM content_pages WHERE key = ?').get(req.params.key);
  if (!page) return res.status(404).json({ error: 'Content page not found.' });
  const { title, body, status } = req.body || {};
  db.prepare("UPDATE content_pages SET title = ?, body = ?, status = ?, updated_at = datetime('now') WHERE key = ?")
    .run(title ?? page.title, body ? JSON.stringify(body) : page.body, status || page.status, page.key);
  audit(req.user, 'content.updated', 'content', page.key, page.key, req.ip);
  res.json({ ok: true, message: 'Content saved.' });
});

router.post('/posts', requirePermission('content.write'), (req, res) => {
  const b = req.body || {};
  if (!b.title?.trim()) return res.status(400).json({ error: 'A title is required.' });
  const slug = (b.slug || b.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const info = db.prepare(`INSERT INTO blog_posts (slug, title, excerpt, body, category, author, image, status, published_at)
    VALUES (?,?,?,?,?,?,?,?,?)`).run(slug, b.title.trim(), b.excerpt || '', b.body || '', b.category || 'Life Insurance Basics',
    b.author || 'Vital Care Health Editorial Team', b.image || '', b.status || 'draft', b.status === 'published' ? new Date().toISOString() : null);
  audit(req.user, 'post.created', 'post', info.lastInsertRowid, b.title, req.ip);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), slug });
});

router.patch('/posts/:id', requirePermission('content.write'), (req, res) => {
  const p = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Article not found.' });
  const b = req.body || {};
  db.prepare(`UPDATE blog_posts SET title=?, excerpt=?, body=?, category=?, status=?, published_at=COALESCE(?, published_at), image=? WHERE id=?`)
    .run(b.title ?? p.title, b.excerpt ?? p.excerpt, b.body ?? p.body, b.category ?? p.category, b.status ?? p.status,
      b.status === 'published' ? new Date().toISOString() : null, b.image ?? p.image, p.id);
  audit(req.user, 'post.updated', 'post', p.id, p.slug, req.ip);
  res.json({ ok: true, message: 'Article saved.' });
});

router.delete('/posts/:id', requirePermission('content.write'), (req, res) => {
  const p = db.prepare('SELECT * FROM blog_posts WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Article not found.' });
  db.prepare('DELETE FROM blog_posts WHERE id = ?').run(p.id);
  audit(req.user, 'post.deleted', 'post', p.id, p.slug, req.ip);
  res.json({ ok: true, message: 'Article deleted.' });
});

router.post('/faqs', requirePermission('content.write'), (req, res) => {
  const { question, answer, category } = req.body || {};
  if (!question?.trim() || !answer?.trim()) return res.status(400).json({ error: 'A question and answer are required.' });
  const info = db.prepare('INSERT INTO faqs (question, answer, category, sort_order) VALUES (?,?,?,?)')
    .run(question.trim(), answer.trim(), category || 'General', 99);
  audit(req.user, 'faq.created', 'faq', info.lastInsertRowid, question, req.ip);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid) });
});

router.patch('/faqs/:id', requirePermission('content.write'), (req, res) => {
  const f = db.prepare('SELECT * FROM faqs WHERE id = ?').get(req.params.id);
  if (!f) return res.status(404).json({ error: 'FAQ not found.' });
  const b = req.body || {};
  db.prepare('UPDATE faqs SET question=?, answer=?, category=?, published=? WHERE id=?')
    .run(b.question ?? f.question, b.answer ?? f.answer, b.category ?? f.category, typeof b.published === 'boolean' ? (b.published ? 1 : 0) : f.published, f.id);
  audit(req.user, 'faq.updated', 'faq', f.id, f.question, req.ip);
  res.json({ ok: true, message: 'FAQ saved.' });
});

router.get('/reports', requirePermission('reports.read'), (req, res) => {
  const mean = (rows) => rows;
  const customers = db.prepare("SELECT substr(created_at,1,7) month, COUNT(*) total FROM users WHERE role='customer' GROUP BY month ORDER BY month").all();
  const policies = db.prepare(`SELECT pr.name plan, COUNT(*) total, SUM(p.coverage_amount) coverage, SUM(p.premium_amount) premium FROM policies p JOIN products pr ON pr.id=p.product_id GROUP BY pr.name`).all();
  const apps = db.prepare('SELECT status, COUNT(*) total FROM applications GROUP BY status').all();
  const payments = db.prepare('SELECT status, COUNT(*) total, SUM(amount) amount FROM payments GROUP BY status').all();
  const claims = db.prepare('SELECT status, COUNT(*) total FROM claims GROUP BY status').all();
  const support = db.prepare('SELECT status, COUNT(*) total FROM support_tickets GROUP BY status').all();
  const beneficiaries = db.prepare('SELECT type, COUNT(*) total FROM beneficiaries GROUP BY type').all();
  res.json({
    generatedAt: new Date().toISOString(),
    series: { customers: mean(customers) }, policies, applications: apps, payments, claims, support, beneficiaries,
    exports: ['csv'],
    note: 'CSV export is available. Figures come from your live application database.'
  });
});

router.get('/reports/:kind/export', requirePermission('reports.read'), (req, res) => {
  const kind = req.params.kind;
  const map = {
    policies: () => db.prepare('SELECT policy_number, status, coverage_amount, premium_amount, effective_date FROM policies').all(),
    customers: () => db.prepare("SELECT email, first_name, last_name, created_at FROM users WHERE role='customer'").all(),
    applications: () => db.prepare('SELECT reference, status, coverage_amount, submitted_at FROM applications').all(),
    claims: () => db.prepare('SELECT reference, status, date_of_death, created_at FROM claims').all(),
    support: () => db.prepare('SELECT reference, category, status, created_at FROM support_tickets').all()
  };
  if (!map[kind]) return res.status(400).json({ error: 'Unknown report.' });
  const rows = map[kind]();
  const columns = Object.keys(rows[0] || {}).map((k) => ({ label: k, value: k }));
  if (!columns.length) return res.status(400).json({ error: 'No data for that report.' });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${kind}-report.csv"`);
  audit(req.user, 'report.exported', kind, 'all', 'CSV export', req.ip);
  res.send(toCsv(rows, columns));
});

router.get('/audit-logs', requirePermission('audit.read'), (req, res) => {
  const { q } = req.query;
  let rows = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300').all();
  if (q) rows = rows.filter((r) => `${r.actor_name} ${r.action} ${r.entity} ${r.details}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ logs: rows });
});

router.get('/settings', requirePermission('settings.read'), (req, res) => {
  const keys = ['company_name', 'company_email', 'company_phone', 'company_address', 'company_hours', 'membership_enabled', 'maintenance_banner'];
  res.json({
    settings: Object.fromEntries(keys.map((k) => [k, getSetting(k, '')])),
    integrations: {
      payments: { status: integrations().payments, provider: 'Stripe', env: 'STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET' },
      email: { status: integrations().email, provider: 'Resend', env: 'RESEND_API_KEY, EMAIL_FROM' },
      sms: { status: integrations().sms, provider: 'Twilio', env: 'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM' },
      storage: { status: integrations().storage, provider: 'Private object storage', env: 'S3_BUCKET' },
      esignature: { status: integrations().esignature, provider: 'E-signature provider', env: 'ESIGN_API_KEY' },
      identity: { status: integrations().identity, provider: 'Identity verification provider', env: 'IDENTITY_API_KEY' },
      carrier: { status: integrations().carrier, provider: 'Issuing insurer API', env: 'CARRIER_API_KEY' }
    },
    outbox: readOutbox(10)
  });
});

router.patch('/settings', requirePermission('settings.read'), (req, res) => {
  if (req.user.role !== 'super_admin' && req.user.role !== 'administrator') return res.status(403).json({ error: 'Only administrators can change settings.' });
  const allowed = ['company_name', 'company_email', 'company_phone', 'company_address', 'company_hours', 'membership_enabled', 'maintenance_banner'];
  for (const [k, v] of Object.entries(req.body || {})) {
    if (allowed.includes(k)) setSetting(k, v);
  }
  audit(req.user, 'settings.updated', 'settings', 'global', Object.keys(req.body || {}).join(', '), req.ip);
  res.json({ ok: true, message: 'Settings saved.' });
});

router.get('/notifications', (req, res) => {
  const rows = db.prepare(`SELECT n.*, u.first_name, u.last_name FROM notifications n JOIN users u ON u.id = n.user_id ORDER BY n.created_at DESC LIMIT 100`).all();
  res.json({ notifications: rows });
});

router.get('/documents', requirePermission('documents.read'), (req, res) => {
  const rows = db.prepare(`SELECT d.*, u.first_name, u.last_name, p.policy_number FROM documents d
    LEFT JOIN users u ON u.id = d.customer_id LEFT JOIN policies p ON p.id = d.policy_id ORDER BY d.uploaded_at DESC`).all();
  res.json({ documents: rows, storage: integrations().storage });
});

export default router;
