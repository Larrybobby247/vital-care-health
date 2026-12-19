import { Router } from 'express';
import { db, audit, notify, getSetting, setSetting, REF } from '../db.js';
import { requireCustomer } from '../auth.js';
import { sendEmail } from '../mailer.js';

const router = Router();
router.use(requireCustomer);

const parse = (s, f = []) => { try { return JSON.parse(s); } catch { return f; } };
const money = (cents) => cents;

function myPolicy(id, userId) {
  const p = db.prepare('SELECT * FROM policies WHERE id = ? AND customer_id = ?').get(id, userId);
  if (!p) return null;
  return p;
}

function mapPolicy(p) {
  return {
    id: p.id, policyNumber: p.policy_number, plan: p.product_name || 'Plan',
    coverageAmount: p.coverage_amount, premiumAmount: p.premium_amount,
    paymentFrequency: p.payment_frequency, status: p.status,
    effectiveDate: p.effective_date, expirationDate: p.expiration_date,
    provider: p.provider, productId: p.product_id
  };
}

const policySelect = `
  SELECT p.*, pr.name AS product_name, pr.slug AS product_slug
  FROM policies p LEFT JOIN products pr ON pr.id = p.product_id`;

router.get('/summary', (req, res) => {
  const uid = req.user.id;
  const policies = db.prepare(`${policySelect} WHERE p.customer_id = ? ORDER BY p.created_at DESC`).all(uid);
  const active = policies.filter((p) => ['active', 'grace_period'].includes(p.status));
  const totalCoverage = active.reduce((s, p) => s + (p.coverage_amount || 0), 0);
  const monthlyPremium = active.reduce((s, p) => s + (p.premium_amount || 0), 0);
  const nextSchedule = db.prepare(`SELECT b.*, p.policy_number FROM billing_schedules b JOIN policies p ON p.id = b.policy_id
    WHERE b.customer_id = ? AND b.status = 'active' ORDER BY b.next_payment_date LIMIT 1`).get(uid);
  const outstanding = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE customer_id = ? AND status IN ('pending','failed')").get(uid).s;
  const pendingApps = db.prepare("SELECT COUNT(*) c FROM applications WHERE customer_id = ? AND status NOT IN ('approved','declined','withdrawn')").get(uid).c;
  const openClaims = db.prepare("SELECT COUNT(*) c FROM claims WHERE customer_id = ? AND status NOT IN ('paid','denied')").get(uid).c;
  const unread = db.prepare('SELECT COUNT(*) c FROM notifications WHERE user_id = ? AND read = 0').get(uid).c;
  const recentPayments = db.prepare(`SELECT pay.*, pol.policy_number FROM payments pay LEFT JOIN policies pol ON pol.id = pay.policy_id
    WHERE pay.customer_id = ? ORDER BY pay.created_at DESC LIMIT 5`).all(uid);
  const recentNotifications = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 5').all(uid);
  const profile = db.prepare('SELECT * FROM customer_profiles WHERE user_id = ?').get(uid);
  const beneficiaries = db.prepare('SELECT COUNT(*) c FROM beneficiaries b JOIN policies p ON p.id = b.policy_id WHERE p.customer_id = ?').get(uid).c;
  const membershipEnabled = getSetting('membership_enabled', 'false') === 'true';

  res.json({
    customer: { firstName: req.user.first_name, lastName: req.user.last_name, email: req.user.email, phone: req.user.phone, emailVerified: !!req.user.email_verified },
    profileComplete: !!profile?.profile_complete,
    profile,
    cards: {
      activePolicies: active.length, totalCoverage, monthlyPremium,
      nextPaymentDate: nextSchedule?.next_payment_date || null,
      nextPaymentAmount: nextSchedule?.amount || 0,
      outstanding, pendingApplications: pendingApps, openClaims, unread,
      beneficiaries, autoPay: !!(nextSchedule?.autopay)
    },
    policies: policies.map(mapPolicy),
    nextSchedule: nextSchedule ? {
      amount: nextSchedule.amount, dueDate: nextSchedule.next_payment_date,
      policyNumber: nextSchedule.policy_number, policyId: nextSchedule.policy_id,
      autopay: !!nextSchedule.autopay, frequency: nextSchedule.frequency
    } : null,
    recentPayments: recentPayments.map((p) => ({ id: p.id, reference: p.reference, amount: p.amount, status: p.status, date: p.paid_at || p.created_at, policyNumber: p.policy_number, simulated: !!p.simulated })),
    recentNotifications,
    membershipEnabled,
    integrations: { payments: 'demo_gateway', email: 'pending_configuration', sms: 'pending_configuration', storage: 'pending_configuration' }
  });
});

router.get('/policies', (req, res) => {
  const { q, status } = req.query;
  let rows = db.prepare(`${policySelect} WHERE p.customer_id = ? ORDER BY p.created_at DESC`).all(req.user.id);
  if (status && status !== 'all') rows = rows.filter((p) => p.status === status);
  if (q) rows = rows.filter((p) => `${p.policy_number} ${p.product_name}`.toLowerCase().includes(String(q).toLowerCase()));
  const counts = db.prepare('SELECT status, COUNT(*) c FROM policies WHERE customer_id = ? GROUP BY status').all(req.user.id);
  res.json({ policies: rows.map(mapPolicy), counts });
});

router.get('/policies/:id', (req, res) => {
  const p = db.prepare(`${policySelect} WHERE p.id = ? AND p.customer_id = ?`).get(req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Policy not found in your account.' });
  const insured = db.prepare('SELECT * FROM insured_persons WHERE policy_id = ?').all(p.id);
  const beneficiaries = db.prepare('SELECT * FROM beneficiaries WHERE policy_id = ? ORDER BY type DESC, allocation DESC').all(p.id);
  const payments = db.prepare('SELECT * FROM payments WHERE policy_id = ? ORDER BY created_at DESC LIMIT 12').all(p.id);
  const schedule = db.prepare('SELECT * FROM billing_schedules WHERE policy_id = ?').get(p.id);
  const documents = db.prepare('SELECT * FROM documents WHERE policy_id = ? AND customer_id = ? ORDER BY uploaded_at DESC').all(p.id, req.user.id);
  const requests = db.prepare('SELECT * FROM beneficiary_requests WHERE policy_id = ? AND customer_id = ? ORDER BY created_at DESC').all(p.id, req.user.id);
  const product = p.product_id ? db.prepare('SELECT * FROM products WHERE id = ?').get(p.product_id) : null;
  const activity = [
    ...payments.slice(0, 5).map((x) => ({ type: 'payment', date: x.paid_at || x.created_at, text: `${x.status === 'succeeded' ? 'Payment received' : 'Payment ' + x.status} · $${x.amount.toFixed(2)}` })),
    ...documents.slice(0, 3).map((d) => ({ type: 'document', date: d.uploaded_at, text: `Document added: ${d.title}` }))
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  res.json({
    policy: mapPolicy(p),
    insured: insured.map((i) => ({ id: i.id, fullName: i.full_name, dateOfBirth: i.date_of_birth, relationship: i.relationship, email: i.email, phone: i.phone })),
    beneficiaries, payments, schedule,
    documents, requests, product, activity
  });
});

router.get('/applications', (req, res) => {
  const rows = db.prepare(`SELECT a.*, pr.name AS product_name FROM applications a LEFT JOIN products pr ON pr.id = a.product_id
    WHERE a.customer_id = ? ORDER BY a.submitted_at DESC`).all(req.user.id);
  res.json({
    applications: rows.map((a) => ({
      id: a.id, reference: a.reference, plan: a.product_name, coverageAmount: a.coverage_amount,
      status: a.status, submittedAt: a.submitted_at, updatedAt: a.updated_at,
      decisionSource: a.decision_source, insurerDecision: a.insurer_decision
    }))
  });
});

router.get('/payments', (req, res) => {
  const uid = req.user.id;
  const due = db.prepare(`SELECT b.*, p.policy_number, pr.name AS plan FROM billing_schedules b
    JOIN policies p ON p.id = b.policy_id LEFT JOIN products pr ON pr.id = p.product_id
    WHERE b.customer_id = ? AND b.status = 'active' ORDER BY b.next_payment_date`).all(uid);
  const methods = db.prepare('SELECT * FROM payment_methods WHERE customer_id = ? ORDER BY is_default DESC, id').all(uid);
  const last = db.prepare("SELECT * FROM payments WHERE customer_id = ? AND status = 'succeeded' ORDER BY paid_at DESC LIMIT 1").get(uid);
  const failed = db.prepare("SELECT * FROM payments WHERE customer_id = ? AND status = 'failed' ORDER BY created_at DESC LIMIT 3").all(uid);
  const outstanding = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE customer_id = ? AND status IN ('pending','failed')").get(uid).s;
  const gracePolices = db.prepare("SELECT policy_number FROM policies WHERE customer_id = ? AND status = 'grace_period'").all(uid);
  res.json({
    due, methods: methods.map((m) => ({ id: m.id, brand: m.brand, last4: m.last4, methodType: m.method_type, isDefault: !!m.is_default, autopay: !!m.autopay, expMonth: m.exp_month, expYear: m.exp_year })),
    lastPayment: last ? { amount: last.amount, date: last.paid_at, reference: last.reference } : null,
    failedPayments: failed, outstanding, gracePeriodPolicies: gracePolices.map((g) => g.policy_number),
    paymentProvider: 'demo_gateway',
    providerNotice: 'Payment provider is not configured. Payments in this environment use a clearly labelled simulated gateway. No money moves.'
  });
});

router.get('/payments/history', (req, res) => {
  const { q, status, policyId, from, to, page = 1, pageSize = 10 } = req.query;
  let rows = db.prepare(`SELECT pay.*, pol.policy_number FROM payments pay LEFT JOIN policies pol ON pol.id = pay.policy_id
    WHERE pay.customer_id = ? ORDER BY pay.created_at DESC`).all(req.user.id);
  if (status && status !== 'all') rows = rows.filter((p) => p.status === status);
  if (policyId) rows = rows.filter((p) => String(p.policy_id) === String(policyId));
  if (q) rows = rows.filter((p) => `${p.reference} ${p.description} ${p.policy_number || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  if (from) rows = rows.filter((p) => (p.paid_at || p.created_at) >= from);
  if (to) rows = rows.filter((p) => (p.paid_at || p.created_at) <= `${to}T23:59:59Z`);
  const total = rows.length;
  const size = Number(pageSize) || 10;
  const start = (Number(page) - 1) * size;
  const policies = db.prepare('SELECT id, policy_number FROM policies WHERE customer_id = ?').all(req.user.id);
  res.json({ payments: rows.slice(start, start + size), total, page: Number(page), pageSize: size, policies });
});

router.get('/payments/:id/receipt', (req, res) => {
  const p = db.prepare(`SELECT pay.*, pol.policy_number FROM payments pay LEFT JOIN policies pol ON pol.id = pay.policy_id
    WHERE pay.id = ? AND pay.customer_id = ?`).get(req.params.id, req.user.id);
  if (!p) return res.status(404).json({ error: 'Receipt not found.' });
  const text = [
    'VITAL CARE HEALTH — PREMIUM PAYMENT RECEIPT',
    'DEMO RECEIPT — SIMULATED PAYMENT — NOT A REAL FINANCIAL RECORD',
    '',
    `Receipt reference: ${p.reference}`,
    `Policy: ${p.policy_number || 'n/a'}`,
    `Description: ${p.description}`,
    `Amount: $${p.amount.toFixed(2)}`,
    `Status: ${p.status}`,
    `Method: ${p.method_label || 'n/a'}`,
    `Date: ${p.paid_at || p.created_at}`,
    '',
    'This document was produced by the demonstration environment.',
    'No money moved. Premiums are collected by the issuing insurer once billing is configured.'
  ].join('\n');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="receipt-${p.reference}.txt"`);
  res.send(text);
});

router.post('/payments', (req, res) => {
  const { policyId, methodId, amount } = req.body || {};
  const policy = db.prepare('SELECT * FROM policies WHERE id = ? AND customer_id = ?').get(policyId, req.user.id);
  if (!policy) return res.status(400).json({ error: 'Choose one of your policies.' });
  const method = db.prepare('SELECT * FROM payment_methods WHERE id = ? AND customer_id = ?').get(methodId, req.user.id);
  if (!method) return res.status(400).json({ error: 'Choose a saved payment method.' });
  const value = Number(amount) || policy.premium_amount;
  if (value <= 0) return res.status(400).json({ error: 'Enter a valid payment amount.' });

  const reference = REF('VCH-PAY');
  const info = db.prepare(
    `INSERT INTO payments (reference, customer_id, policy_id, amount, status, method_type, method_label, description, due_date, simulated)
     VALUES (?,?,?,?, 'pending', ?,?,?, date('now'), 1)`
  ).run(reference, req.user.id, policy.id, value, method.method_type, `${method.brand} •••• ${method.last4}`, `Premium payment - ${policy.policy_number}`);

  // Demo gateway. The real provider must verify server-side before any status change.
  const decline = method.last4 === '0002';
  const status = decline ? 'failed' : 'succeeded';
  db.prepare("UPDATE payments SET status = ?, paid_at = ?, failure_reason = ? WHERE id = ?")
    .run(status, decline ? null : new Date().toISOString(), decline ? 'Card declined by the simulated gateway (test card).' : null, info.lastInsertRowid);
  db.prepare('INSERT INTO webhook_events (provider, event_type, payload, status, simulated) VALUES (?,?,?,?,1)')
    .run('demo_gateway', decline ? 'payment.failed' : 'payment.succeeded', JSON.stringify({ reference, amount: value, simulated: true }), 'processed');

  if (!decline) {
    const schedule = db.prepare('SELECT * FROM billing_schedules WHERE policy_id = ?').get(policy.id);
    if (schedule) {
      const next = new Date(schedule.next_payment_date || Date.now());
      const add = schedule.frequency === 'annual' ? 12 : schedule.frequency === 'quarterly' ? 3 : 1;
      next.setMonth(next.getMonth() + add);
      db.prepare('UPDATE billing_schedules SET next_payment_date = ? WHERE id = ?').run(next.toISOString().slice(0, 10), schedule.id);
    }
    if (policy.status === 'grace_period') {
      db.prepare("UPDATE policies SET status = 'active', updated_at = datetime('now') WHERE id = ?").run(policy.id);
    }
    notify(req.user.id, 'payments', 'Payment received', `We received $${value.toFixed(2)} for policy ${policy.policy_number}. Reference ${reference}.`, '/portal/payment-history');
    sendEmail({ to: req.user.email, subject: `Payment receipt ${reference}`, body: `Thank you. We received $${value.toFixed(2)} for policy ${policy.policy_number}. (Simulated demo payment.)` });
  } else {
    notify(req.user.id, 'payments', 'Payment failed', `Your payment of $${value.toFixed(2)} did not go through. You can retry or change your payment method. Your coverage is not cancelled automatically.`, '/portal/payments');
  }
  audit(req.user, 'payment.attempt', 'payment', info.lastInsertRowid, `${reference} ${status} (simulated gateway)`, req.ip);
  res.json({
    ok: status === 'succeeded', reference, status, simulated: true,
    note: 'This payment used the simulated gateway. No money moved and no carrier billing record changed.',
    message: decline
      ? 'The simulated gateway declined this payment. Try another method or retry.'
      : 'Payment recorded. Your receipt is ready to download.'
  });
});

router.get('/payment-methods', (req, res) => {
  const rows = db.prepare('SELECT * FROM payment_methods WHERE customer_id = ? ORDER BY is_default DESC, id').all(req.user.id);
  res.json({
    methods: rows.map((m) => ({ id: m.id, brand: m.brand, last4: m.last4, methodType: m.method_type, expMonth: m.exp_month, expYear: m.exp_year, isDefault: !!m.is_default, autopay: !!m.autopay, provider: m.provider })),
    provider: 'demo_gateway',
    notice: 'Card and bank details are tokenised. This demo stores only a brand, last four digits and a test token. Raw card numbers and CVVs are never collected or stored.'
  });
});

router.post('/payment-methods', (req, res) => {
  const { brand, last4, methodType, expMonth, expYear, makeDefault, autopay } = req.body || {};
  if (!brand?.trim() || !/^\d{4}$/.test(String(last4 || ''))) return res.status(400).json({ error: 'Enter a brand name and the last four digits.' });
  if (makeDefault) db.prepare('UPDATE payment_methods SET is_default = 0 WHERE customer_id = ?').run(req.user.id);
  const info = db.prepare('INSERT INTO payment_methods (customer_id, provider, brand, last4, method_type, exp_month, exp_year, is_default, autopay, token) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .run(req.user.id, 'demo_gateway', brand.trim(), String(last4), methodType || 'card', Number(expMonth) || null, Number(expYear) || null, makeDefault ? 1 : 0, autopay ? 1 : 0, `tok_demo_${Math.random().toString(36).slice(2, 10)}`);
  audit(req.user, 'payment_method.added', 'payment_method', info.lastInsertRowid, `${brand} ending ${last4} (token only, simulated)`, req.ip);
  res.status(201).json({ ok: true, id: Number(info.lastInsertRowid), message: 'Payment method saved with a token. Raw details were not stored.' });
});

router.patch('/payment-methods/:id', (req, res) => {
  const m = db.prepare('SELECT * FROM payment_methods WHERE id = ? AND customer_id = ?').get(req.params.id, req.user.id);
  if (!m) return res.status(404).json({ error: 'Payment method not found.' });
  const { makeDefault, autopay } = req.body || {};
  if (makeDefault) {
    db.prepare('UPDATE payment_methods SET is_default = 0 WHERE customer_id = ?').run(req.user.id);
    db.prepare('UPDATE payment_methods SET is_default = 1 WHERE id = ?').run(m.id);
  }
  if (typeof autopay === 'boolean') {
    db.prepare('UPDATE payment_methods SET autopay = ? WHERE id = ?').run(autopay ? 1 : 0, m.id);
    db.prepare('UPDATE billing_schedules SET autopay = ? WHERE customer_id = ?').run(autopay ? 1 : 0, req.user.id);
    notify(req.user.id, 'payments', autopay ? 'Automatic payments on' : 'Automatic payments off', autopay
      ? 'Automatic payments are switched on for your premium schedule (demo).'
      : 'Automatic payments are switched off. You will need to pay each premium yourself.', '/portal/payment-methods');
  }
  audit(req.user, 'payment_method.updated', 'payment_method', m.id, '', req.ip);
  res.json({ ok: true, message: 'Payment settings saved.' });
});

router.delete('/payment-methods/:id', (req, res) => {
  const m = db.prepare('SELECT * FROM payment_methods WHERE id = ? AND customer_id = ?').get(req.params.id, req.user.id);
  if (!m) return res.status(404).json({ error: 'Payment method not found.' });
  const count = db.prepare('SELECT COUNT(*) c FROM payment_methods WHERE customer_id = ?').get(req.user.id).c;
  if (count <= 1) return res.status(400).json({ error: 'Keep at least one payment method. Add a new one before you remove this one.' });
  db.prepare('DELETE FROM payment_methods WHERE id = ?').run(m.id);
  audit(req.user, 'payment_method.removed', 'payment_method', m.id, '', req.ip);
  res.json({ ok: true, message: 'Payment method removed.' });
});

router.get('/beneficiaries', (req, res) => {
  const policies = db.prepare(`${policySelect} WHERE p.customer_id = ?`).all(req.user.id);
  const rows = db.prepare(`SELECT b.*, p.policy_number, pr.name AS plan FROM beneficiaries b
    JOIN policies p ON p.id = b.policy_id LEFT JOIN products pr ON pr.id = p.product_id
    WHERE p.customer_id = ? ORDER BY b.policy_id, b.type DESC, b.allocation DESC`).all(req.user.id);
  const requests = db.prepare('SELECT r.*, p.policy_number FROM beneficiary_requests r JOIN policies p ON p.id = r.policy_id WHERE r.customer_id = ? ORDER BY r.created_at DESC').all(req.user.id);
  res.json({
    policies: policies.map((p) => ({ id: p.id, policyNumber: p.policy_number, plan: p.product_name })),
    beneficiaries: rows.map((b) => ({ id: b.id, policyId: b.policy_id, policyNumber: b.policy_number, fullName: b.full_name, relationship: b.relationship, type: b.type, allocation: b.allocation, designationDate: b.designation_date, status: b.status })),
    requests: requests.map((r) => ({ id: r.id, reference: r.reference, policyNumber: r.policy_number, changeType: r.change_type, details: r.details, status: r.status, createdAt: r.created_at, allocations: parse(r.allocation_json, []) })),
    rule: 'Primary beneficiary allocations on a policy must total 100%. Contingent allocations must also total 100% when used. The insurer confirms all changes.'
  });
});

router.post('/beneficiary-requests', (req, res) => {
  const { policyId, changeType, details, allocations } = req.body || {};
  const policy = myPolicy(policyId, req.user.id);
  if (!policy) return res.status(400).json({ error: 'Choose one of your policies.' });
  if (!details?.trim()) return res.status(400).json({ error: 'Describe the change you are requesting.' });
  let allocationList = Array.isArray(allocations) ? allocations : [];
  if (allocationList.length) {
    const valid = allocationList.every((a) => a.name?.trim() && Number(a.allocation) > 0);
    if (!valid) return res.status(400).json({ error: 'Each beneficiary needs a name and a percentage above zero.' });
    for (const type of ['primary', 'contingent']) {
      const group = allocationList.filter((a) => (a.type || 'primary') === type);
      if (group.length) {
        const total = group.reduce((s, a) => s + Number(a.allocation), 0);
        if (Math.round(total) !== 100) return res.status(400).json({ error: `The ${type} allocations must total 100%. They currently total ${total}%.` });
      }
    }
  }
  const reference = REF('VCH-BCR');
  const info = db.prepare('INSERT INTO beneficiary_requests (reference, policy_id, customer_id, change_type, details, allocation_json, status) VALUES (?,?,?,?,?,?,?)')
    .run(reference, policy.id, req.user.id, changeType || 'update', details.trim(), JSON.stringify(allocationList), 'submitted');
  notify(req.user.id, 'beneficiaries', 'Beneficiary change request received', `Request ${reference} is waiting for review. The insurer must approve it before your designation changes.`, '/portal/beneficiaries');
  audit(req.user, 'beneficiary.request_created', 'beneficiary_request', info.lastInsertRowid, `${reference} on ${policy.policy_number}`, req.ip);
  res.status(201).json({ ok: true, reference, message: 'Your request is recorded. Existing beneficiary records stay in place until the insurer approves the change.', id: Number(info.lastInsertRowid) });
});

router.get('/claims', (req, res) => {
  const rows = db.prepare(`SELECT c.*, p.policy_number FROM claims c LEFT JOIN policies p ON p.id = c.policy_id WHERE c.customer_id = ? ORDER BY c.created_at DESC`).all(req.user.id);
  const policies = db.prepare(`${policySelect} WHERE p.customer_id = ?`).all(req.user.id);
  res.json({
    claims: rows.map((c) => ({ id: c.id, reference: c.reference, policyNumber: c.policy_number, claimantName: c.claimant_name, status: c.status, latestUpdate: c.latest_update, createdAt: c.created_at, updatedAt: c.updated_at, officer: c.officer_id ? 'Assigned' : 'Not yet assigned' })),
    policies: policies.map((p) => ({ id: p.id, policyNumber: p.policy_number, plan: p.product_name, status: p.status })),
    disclaimer: 'Claims are decided by the issuing insurer. This platform records and tracks your claim; it does not approve it or promise payment.'
  });
});

router.post('/claims', (req, res) => {
  const { policyId, claimantName, relationship, contactEmail, contactPhone, dateOfDeath, documents, confirmTruth } = req.body || {};
  const policy = myPolicy(policyId, req.user.id);
  if (!policy) return res.status(400).json({ error: 'Choose one of your policies.' });
  if (!claimantName?.trim()) return res.status(400).json({ error: 'Enter the claimant name.' });
  if (!dateOfDeath) return res.status(400).json({ error: 'Enter the date of death.' });
  if (!confirmTruth) return res.status(400).json({ error: 'Please confirm the information is complete and accurate.' });
  const reference = REF('VCH-CLM');
  const officer = db.prepare("SELECT id FROM users WHERE role = 'claims_officer' AND status = 'active' LIMIT 1").get();
  const info = db.prepare(
    `INSERT INTO claims (reference, policy_id, customer_id, claimant_name, relationship, contact_email, contact_phone, date_of_death, status, officer_id, latest_update)
     VALUES (?,?,?,?,?,?,?,?, 'submitted', ?, ?)`
  ).run(reference, policy.id, req.user.id, claimantName.trim(), relationship || null, contactEmail || req.user.email, contactPhone || null, dateOfDeath, officer?.id || null, 'Claim received. The claims team will review it and contact you about documents.');
  const claimId = Number(info.lastInsertRowid);
  const docs = Array.isArray(documents) ? documents : [];
  for (const d of docs) {
    if (!d?.name) continue;
    db.prepare('INSERT INTO claim_documents (claim_id, name, category, size, storage_key) VALUES (?,?,?,?,?)')
      .run(claimId, String(d.name).slice(0, 200), d.category || 'Other', Number(d.size) || 0, `demo/claims/${claimId}/${String(d.name).slice(0, 120)}`);
    db.prepare('INSERT INTO documents (customer_id, policy_id, claim_id, category, title, description, storage_key, size) VALUES (?,?,?,?,?,?,?,?)')
      .run(req.user.id, policy.id, claimId, 'Claims', String(d.name).slice(0, 200), `Uploaded for claim ${reference} (demo storage)`, `demo/claims/${claimId}/${String(d.name).slice(0, 120)}`, Number(d.size) || 0);
  }
  notify(req.user.id, 'claims', 'Claim submitted', `Claim ${reference} is submitted for policy ${policy.policy_number}. Keep the reference for your records.`, '/portal/claims');
  if (officer) notify(officer.id, 'claims', 'New claim to review', `Claim ${reference} requires review.`, '/admin/claims');
  audit(req.user, 'claim.created', 'claim', claimId, reference, req.ip);
  res.status(201).json({
    ok: true, reference, id: claimId,
    message: 'Claim submitted. The insurer makes all claim decisions. This platform tracks the claim for you.',
    documentsRecorded: docs.length
  });
});

router.get('/claims/:id', (req, res) => {
  const c = db.prepare(`SELECT c.*, p.policy_number, pr.name AS plan FROM claims c
    LEFT JOIN policies p ON p.id = c.policy_id LEFT JOIN products pr ON pr.id = p.product_id
    WHERE c.id = ? AND c.customer_id = ?`).get(req.params.id, req.user.id);
  if (!c) return res.status(404).json({ error: 'Claim not found.' });
  const docs = db.prepare('SELECT * FROM claim_documents WHERE claim_id = ? ORDER BY uploaded_at DESC').all(c.id);
  const timeline = db.prepare("SELECT * FROM audit_logs WHERE (entity = 'claim' AND entity_id = ?) OR details LIKE ? ORDER BY created_at").all(String(c.id), `%${c.reference}%`);
  const officer = c.officer_id ? db.prepare('SELECT first_name, last_name FROM users WHERE id = ?').get(c.officer_id) : null;
  res.json({
    claim: {
      id: c.id, reference: c.reference, policyNumber: c.policy_number, plan: c.plan,
      claimantName: c.claimant_name, relationship: c.relationship, contactEmail: c.contact_email, contactPhone: c.contact_phone,
      dateOfDeath: c.date_of_death, status: c.status, latestUpdate: c.latest_update,
      createdAt: c.created_at, updatedAt: c.updated_at,
      officer: officer ? `${officer.first_name} ${officer.last_name}` : null,
      insurerDecision: c.insurer_decision, settlementAmount: c.settlement_amount
    },
    documents: docs,
    timeline: timeline.map((t) => ({ date: t.created_at, action: t.action, details: t.details })),
    stages: [
      { key: 'submitted', label: 'Submitted' },
      { key: 'under_review', label: 'Under Review' },
      { key: 'documents_required', label: 'Documents Required' },
      { key: 'processing', label: 'Processing' },
      { key: 'approved', label: 'Approved' },
      { key: 'payment_processing', label: 'Payment Processing' },
      { key: 'paid', label: 'Paid' }
    ]
  });
});

router.get('/documents', (req, res) => {
  const { q, category } = req.query;
  let rows = db.prepare(`SELECT d.*, p.policy_number FROM documents d LEFT JOIN policies p ON p.id = d.policy_id
    WHERE d.customer_id = ? ORDER BY d.uploaded_at DESC`).all(req.user.id);
  if (category && category !== 'All') rows = rows.filter((d) => d.category === category);
  if (q) rows = rows.filter((d) => `${d.title} ${d.category} ${d.description || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  const categories = [...new Set(db.prepare('SELECT category FROM documents WHERE customer_id = ?').all(req.user.id).map((r) => r.category))];
  res.json({ documents: rows, categories });
});

router.get('/documents/:id', (req, res) => {
  const d = db.prepare('SELECT * FROM documents WHERE id = ? AND customer_id = ?').get(req.params.id, req.user.id);
  if (!d) return res.status(404).json({ error: 'Document not found.' });
  // Files live in private storage. This demo returns a labelled placeholder file.
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${d.title.replace(/[^a-z0-9.\- ]/gi, '').trim() || 'document'}.txt"`);
  res.send([
    'VITAL CARE HEALTH — DOCUMENT PLACEHOLDER',
    '',
    `Title: ${d.title}`,
    `Category: ${d.category}`,
    `Related policy: ${d.policy_id || 'n/a'}`,
    `Uploaded: ${d.uploaded_at}`,
    '',
    'This demonstration environment has no file storage credentials.',
    'The real file will be served from private object storage through an authorised signed link.',
    'This is not an insurance contract and has no legal effect.'
  ].join('\n'));
});

router.get('/notifications', (req, res) => {
  const rows = db.prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').all(req.user.id);
  const prefs = {
    email: getSetting(`pref:email:${req.user.id}`, 'true') === 'true',
    sms: getSetting(`pref:sms:${req.user.id}`, 'false') === 'true',
    categories: parse(getSetting(`pref:cats:${req.user.id}`, '[]'), [])
  };
  res.json({ notifications: rows, unread: rows.filter((n) => !n.read).length, preferences: prefs, smsStatus: 'pending_configuration' });
});

router.post('/notifications/:id/read', (req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  res.json({ ok: true });
});

router.post('/notifications/read-all', (req, res) => {
  db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ?').run(req.user.id);
  res.json({ ok: true });
});

router.patch('/preferences', (req, res) => {
  const { email, sms, categories } = req.body || {};
  if (typeof email === 'boolean') setSetting(`pref:email:${req.user.id}`, String(email));
  if (typeof sms === 'boolean') setSetting(`pref:sms:${req.user.id}`, String(sms));
  if (Array.isArray(categories)) setSetting(`pref:cats:${req.user.id}`, JSON.stringify(categories));
  audit(req.user, 'preferences.updated', 'user', req.user.id, '', req.ip);
  res.json({ ok: true, message: 'Communication preferences saved.' });
});

function ticketsFor(userId) {
  return db.prepare(`SELECT t.*, (SELECT COUNT(*) FROM ticket_messages m WHERE m.ticket_id = t.id) message_count
    FROM support_tickets t WHERE t.customer_id = ? ORDER BY t.updated_at DESC`).all(userId);
}

router.get('/tickets', (req, res) => {
  res.json({ tickets: ticketsFor(req.user.id) });
});

router.post('/tickets', (req, res) => {
  const { category, subject, message } = req.body || {};
  if (!subject?.trim() || !message?.trim()) return res.status(400).json({ error: 'Add a subject and a message.' });
  const reference = REF('VCH-TKT');
  const info = db.prepare('INSERT INTO support_tickets (reference, customer_id, category, subject, status) VALUES (?,?,?,?,?)')
    .run(reference, req.user.id, category || 'General enquiries', subject.trim(), 'open');
  db.prepare('INSERT INTO ticket_messages (ticket_id, author_id, author_name, is_staff, body) VALUES (?,?,?,0,?)')
    .run(info.lastInsertRowid, req.user.id, `${req.user.first_name} ${req.user.last_name}`, message.trim());
  const staff = db.prepare("SELECT id FROM users WHERE role IN ('customer_support','administrator') LIMIT 1").get();
  if (staff) notify(staff.id, 'support', 'New support ticket', `${reference}: ${subject}`, '/admin/support');
  audit(req.user, 'support.ticket_created', 'ticket', info.lastInsertRowid, reference, req.ip);
  res.status(201).json({ ok: true, reference, id: Number(info.lastInsertRowid), message: 'Your ticket is created. Support will reply here.' });
});

router.get('/tickets/:id', (req, res) => {
  const t = db.prepare('SELECT * FROM support_tickets WHERE id = ? AND customer_id = ?').get(req.params.id, req.user.id);
  if (!t) return res.status(404).json({ error: 'Ticket not found.' });
  const messages = db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at').all(t.id);
  res.json({ ticket: t, messages });
});

router.post('/tickets/:id/messages', (req, res) => {
  const t = db.prepare('SELECT * FROM support_tickets WHERE id = ? AND customer_id = ?').get(req.params.id, req.user.id);
  if (!t) return res.status(404).json({ error: 'Ticket not found.' });
  const { body } = req.body || {};
  if (!body?.trim()) return res.status(400).json({ error: 'Write a message.' });
  db.prepare('INSERT INTO ticket_messages (ticket_id, author_id, author_name, is_staff, body) VALUES (?,?,?,0,?)')
    .run(t.id, req.user.id, `${req.user.first_name} ${req.user.last_name}`, body.trim());
  db.prepare("UPDATE support_tickets SET updated_at = datetime('now'), status = CASE WHEN status = 'resolved' THEN 'open' ELSE status END WHERE id = ?").run(t.id);
  res.json({ ok: true, message: 'Your reply is sent.' });
});

router.get('/messages', (req, res) => {
  const rows = ticketsFor(req.user.id).map((t) => {
    const last = db.prepare('SELECT * FROM ticket_messages WHERE ticket_id = ? ORDER BY created_at DESC LIMIT 1').get(t.id);
    return { id: t.id, reference: t.reference, subject: t.subject, category: t.category, status: t.status, updatedAt: t.updated_at, preview: last?.body?.slice(0, 120) || '', fromStaff: !!last?.is_staff };
  });
  res.json({ conversations: rows, note: 'Secure messages are grouped by support ticket. Email and SMS delivery are pending configuration.' });
});

router.get('/profile', (req, res) => {
  const profile = db.prepare('SELECT * FROM customer_profiles WHERE user_id = ?').get(req.user.id);
  const consents = db.prepare('SELECT * FROM consent_records WHERE user_id = ? ORDER BY accepted_at DESC').all(req.user.id);
  res.json({
    user: { firstName: req.user.first_name, lastName: req.user.last_name, email: req.user.email, phone: req.user.phone, emailVerified: !!req.user.email_verified, createdAt: req.user.created_at },
    profile,
    consents,
    preferences: {
      email: getSetting(`pref:email:${req.user.id}`, 'true') === 'true',
      sms: getSetting(`pref:sms:${req.user.id}`, 'false') === 'true'
    }
  });
});

router.post('/documents/upload', (req, res) => {
  const { title, category, description, policyId } = req.body || {};
  if (!title?.trim()) return res.status(400).json({ error: 'Give the document a title.' });
  const info = db.prepare('INSERT INTO documents (customer_id, policy_id, category, title, description, storage_key, uploaded_by) VALUES (?,?,?,?,?,?,?)')
    .run(req.user.id, policyId || null, category || 'Correspondence', title.trim(), description || '', `demo/uploads/${Date.now()}`, req.user.id);
  audit(req.user, 'document.uploaded', 'document', info.lastInsertRowid, title, req.ip);
  res.status(201).json({ ok: true, message: 'Document metadata recorded. Configure private file storage to upload real files.', id: Number(info.lastInsertRowid) });
});

export default router;
