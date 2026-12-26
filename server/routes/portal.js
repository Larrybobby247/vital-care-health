import { Router } from 'express';
import { one, many, add, upd, updMany, coll, audit, notify, getSetting, setSetting, REF, hasActivePlan, ah, nowIso } from '../db.js';
import { requireCustomer } from '../auth.js';
import { sendEmail } from '../mailer.js';
import { integrations } from '../config.js';

const router = Router();
router.use(requireCustomer);
// Customers need an active paid plan before they can use the portal.
router.use(ah(async (req, res, next) => {
  if (!(await hasActivePlan(req.user.id))) {
    return res.status(402).json({ error: 'Choose a plan and complete payment to access your dashboard.', code: 'PLAN_REQUIRED' });
  }
  next();
}));

const parse = (s, f = []) => { try { return JSON.parse(s); } catch { return f; } };
const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));

async function myPolicy(id, userId) {
  return one('policies', { id: Number(id), customer_id: userId });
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

/** Load policies for a customer with product_name and product_slug attached. */
async function policiesFor(userId, extra = {}) {
  const policies = await many('policies', { customer_id: userId, ...extra }, { sort: { created_at: -1 } });
  const productIds = [...new Set(policies.map((p) => p.product_id).filter(Boolean))];
  const products = productIds.length ? await many('products', { id: { $in: productIds } }) : [];
  const byId = new Map(products.map((p) => [p.id, p]));
  return policies.map((p) => ({
    ...p,
    product_name: byId.get(p.product_id)?.name || null,
    product_slug: byId.get(p.product_id)?.slug || null
  }));
}

async function policyNumbers(ids) {
  if (!ids.length) return new Map();
  const rows = await many('policies', { id: { $in: ids } }, { projection: { id: 1, policy_number: 1 } });
  return new Map(rows.map((r) => [r.id, r.policy_number]));
}

router.get('/summary', ah(async (req, res) => {
  const uid = req.user.id;
  const policies = await policiesFor(uid);
  const active = policies.filter((p) => ['active', 'grace_period'].includes(p.status));
  const totalCoverage = active.reduce((s, p) => s + (p.coverage_amount || 0), 0);
  const monthlyPremium = active.reduce((s, p) => s + (p.premium_amount || 0), 0);
  const nextSchedule = (await many('billing_schedules', { customer_id: uid, status: 'active' }, { sort: { next_payment_date: 1 }, limit: 1 }))[0] || null;
  const policyMap = await policyNumbers(policies.map((p) => p.id));
  const outstandingRows = await many('payments', { customer_id: uid, status: { $in: ['pending', 'failed'] } }, { projection: { amount: 1 } });
  const outstanding = outstandingRows.reduce((s, p) => s + (p.amount || 0), 0);
  const [pendingApps, openClaims, unread, recentPaymentsRaw, recentNotifications, profile, membershipEnabled] = await Promise.all([
    coll('applications').countDocuments({ customer_id: uid, status: { $nin: ['approved', 'declined', 'withdrawn'] } }),
    coll('claims').countDocuments({ customer_id: uid, status: { $nin: ['paid', 'denied'] } }),
    coll('notifications').countDocuments({ user_id: uid, read: 0 }),
    many('payments', { customer_id: uid }, { sort: { created_at: -1 }, limit: 5 }),
    many('notifications', { user_id: uid }, { sort: { created_at: -1 }, limit: 5 }),
    one('customer_profiles', { user_id: uid }),
    getSetting('membership_enabled', 'false')
  ]);
  const payPolicyIds = [...new Set(recentPaymentsRaw.map((p) => p.policy_id).filter(Boolean))];
  const payPolicyMap = await policyNumbers(payPolicyIds);
  const beneficiaries = policies.length
    ? await coll('beneficiaries').countDocuments({ policy_id: { $in: policies.map((p) => p.id) } })
    : 0;

  res.json({
    customer: { firstName: req.user.first_name, lastName: req.user.last_name, email: req.user.email, phone: req.user.phone, emailVerified: !!req.user.email_verified },
    profileComplete: !!profile?.profile_complete,
    profile: profile || null,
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
      policyNumber: policyMap.get(nextSchedule.policy_id) || null, policyId: nextSchedule.policy_id,
      autopay: !!nextSchedule.autopay, frequency: nextSchedule.frequency
    } : null,
    recentPayments: recentPaymentsRaw.map((p) => ({ id: p.id, reference: p.reference, amount: p.amount, status: p.status, date: p.paid_at || p.created_at, policyNumber: payPolicyMap.get(p.policy_id) || null })),
    recentNotifications,
    membershipEnabled: membershipEnabled === 'true',
    integrations: integrations()
  });
}));

router.get('/policies', ah(async (req, res) => {
  const { q, status } = req.query;
  let rows = await policiesFor(req.user.id);
  if (status && status !== 'all') rows = rows.filter((p) => p.status === status);
  if (q) rows = rows.filter((p) => `${p.policy_number} ${p.product_name}`.toLowerCase().includes(String(q).toLowerCase()));
  const grouped = await coll('policies').aggregate([
    { $match: { customer_id: req.user.id } },
    { $group: { _id: '$status', c: { $sum: 1 } } }
  ]).toArray();
  const counts = grouped.map((g) => ({ status: g._id, c: g.c }));
  res.json({ policies: rows.map(mapPolicy), counts });
}));

router.get('/policies/:id', ah(async (req, res) => {
  const p = (await policiesFor(req.user.id, { id: Number(req.params.id) }))[0];
  if (!p) return res.status(404).json({ error: 'Policy not found in your account.' });
  const [insured, beneficiaries, payments, schedule, documents, requests, product] = await Promise.all([
    many('insured_persons', { policy_id: p.id }),
    many('beneficiaries', { policy_id: p.id }, { sort: { type: -1, allocation: -1 } }),
    many('payments', { policy_id: p.id }, { sort: { created_at: -1 }, limit: 12 }),
    one('billing_schedules', { policy_id: p.id }),
    many('documents', { policy_id: p.id, customer_id: req.user.id }, { sort: { uploaded_at: -1 } }),
    many('beneficiary_requests', { policy_id: p.id, customer_id: req.user.id }, { sort: { created_at: -1 } }),
    p.product_id ? one('products', { id: p.product_id }) : null
  ]);
  const activity = [
    ...payments.slice(0, 5).map((x) => ({ type: 'payment', date: x.paid_at || x.created_at, text: `${x.status === 'succeeded' ? 'Payment received' : 'Payment ' + x.status} · $${Number(x.amount).toFixed(2)}` })),
    ...documents.slice(0, 3).map((d) => ({ type: 'document', date: d.uploaded_at, text: `Document added: ${d.title}` }))
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  res.json({
    policy: mapPolicy(p),
    insured: insured.map((i) => ({ id: i.id, fullName: i.full_name, dateOfBirth: i.date_of_birth, relationship: i.relationship, email: i.email, phone: i.phone })),
    beneficiaries, payments, schedule: schedule || null,
    documents, requests, product, activity
  });
}));

router.get('/applications', ah(async (req, res) => {
  const rows = await many('applications', { customer_id: req.user.id }, { sort: { submitted_at: -1 } });
  const productIds = [...new Set(rows.map((a) => a.product_id).filter(Boolean))];
  const products = productIds.length ? await many('products', { id: { $in: productIds } }, { projection: { id: 1, name: 1 } }) : [];
  const byId = new Map(products.map((p) => [p.id, p.name]));
  res.json({
    applications: rows.map((a) => ({
      id: a.id, reference: a.reference, plan: byId.get(a.product_id) || null, coverageAmount: a.coverage_amount,
      status: a.status, submittedAt: a.submitted_at, updatedAt: a.updated_at,
      decisionSource: a.decision_source, insurerDecision: a.insurer_decision
    }))
  });
}));

router.get('/payments', ah(async (req, res) => {
  const uid = req.user.id;
  const dueRaw = await many('billing_schedules', { customer_id: uid, status: 'active' }, { sort: { next_payment_date: 1 } });
  const duePolicyIds = [...new Set(dueRaw.map((b) => b.policy_id).filter(Boolean))];
  const duePolicies = duePolicyIds.length ? await many('policies', { id: { $in: duePolicyIds } }) : [];
  const duePolicyMap = new Map(duePolicies.map((p) => [p.id, p]));
  const dueProductIds = [...new Set(duePolicies.map((p) => p.product_id).filter(Boolean))];
  const duePlans = dueProductIds.length ? await many('products', { id: { $in: dueProductIds } }, { projection: { id: 1, name: 1 } }) : [];
  const planMap = new Map(duePlans.map((p) => [p.id, p.name]));
  const due = dueRaw.map((b) => {
    const pol = duePolicyMap.get(b.policy_id);
    return { ...b, policy_number: pol?.policy_number || null, plan: pol ? planMap.get(pol.product_id) || null : null };
  });
  const [methods, lastRaw, failed, outstandingRows, gracePolices] = await Promise.all([
    many('payment_methods', { customer_id: uid }, { sort: { is_default: -1, id: 1 } }),
    many('payments', { customer_id: uid, status: 'succeeded' }, { sort: { paid_at: -1 }, limit: 1 }),
    many('payments', { customer_id: uid, status: 'failed' }, { sort: { created_at: -1 }, limit: 3 }),
    many('payments', { customer_id: uid, status: { $in: ['pending', 'failed'] } }, { projection: { amount: 1 } }),
    many('policies', { customer_id: uid, status: 'grace_period' }, { projection: { policy_number: 1 } })
  ]);
  const last = lastRaw[0] || null;
  const outstanding = outstandingRows.reduce((s, p) => s + (p.amount || 0), 0);
  res.json({
    due, methods: methods.map((m) => ({ id: m.id, brand: m.brand, last4: m.last4, methodType: m.method_type, isDefault: !!m.is_default, autopay: !!m.autopay, expMonth: m.exp_month, expYear: m.exp_year })),
    lastPayment: last ? { amount: last.amount, date: last.paid_at, reference: last.reference } : null,
    failedPayments: failed, outstanding, gracePeriodPolicies: gracePolices.map((g) => g.policy_number),
    paymentProvider: 'stripe',
    providerNotice: 'Payments are processed securely by Stripe. You will be taken to Stripe Checkout to complete each payment.'
  });
}));

router.get('/payments/history', ah(async (req, res) => {
  const { q, status, policyId, from, to, page = 1, pageSize = 10 } = req.query;
  let rows = await many('payments', { customer_id: req.user.id }, { sort: { created_at: -1 } });
  const polMap = await policyNumbers([...new Set(rows.map((p) => p.policy_id).filter(Boolean))]);
  rows = rows.map((p) => ({ ...p, policy_number: polMap.get(p.policy_id) || null }));
  if (status && status !== 'all') rows = rows.filter((p) => p.status === status);
  if (policyId) rows = rows.filter((p) => String(p.policy_id) === String(policyId));
  if (q) rows = rows.filter((p) => `${p.reference} ${p.description} ${p.policy_number || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  if (from) rows = rows.filter((p) => (p.paid_at || p.created_at) >= from);
  if (to) rows = rows.filter((p) => (p.paid_at || p.created_at) <= `${to}T23:59:59Z`);
  const total = rows.length;
  const size = Number(pageSize) || 10;
  const start = (Number(page) - 1) * size;
  const policies = await many('policies', { customer_id: req.user.id }, { projection: { id: 1, policy_number: 1 } });
  res.json({ payments: rows.slice(start, start + size), total, page: Number(page), pageSize: size, policies });
}));

router.get('/payments/:id/receipt', ah(async (req, res) => {
  const p = await one('payments', { id: Number(req.params.id), customer_id: req.user.id });
  if (!p) return res.status(404).json({ error: 'Receipt not found.' });
  const pol = p.policy_id ? await one('policies', { id: p.policy_id }, { projection: { policy_number: 1 } }) : null;
  const text = [
    'VITAL CARE HEALTH — PREMIUM PAYMENT RECEIPT',
    '',
    `Receipt reference: ${p.reference}`,
    `Policy: ${pol?.policy_number || 'n/a'}`,
    `Description: ${p.description}`,
    `Amount: $${Number(p.amount).toFixed(2)}`,
    `Status: ${p.status}`,
    `Method: ${p.method_label || 'n/a'}`,
    `Date: ${p.paid_at || p.created_at}`,
    '',
    'Vital Care Health · info@vitalcareh.com · +1 (640) 279-5573',
    `Manage your account: https://vitalcareh.com/portal`
  ].join('\n');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="receipt-${p.reference}.txt"`);
  res.send(text);
}));

router.post('/payments', (req, res) => {
  res.status(410).json({ error: 'Start a payment through Stripe Checkout from the Payments page.' });
});

router.get('/payment-methods', ah(async (req, res) => {
  const rows = await many('payment_methods', { customer_id: req.user.id }, { sort: { is_default: -1, id: 1 } });
  res.json({
    methods: rows.map((m) => ({ id: m.id, brand: m.brand, last4: m.last4, methodType: m.method_type, expMonth: m.exp_month, expYear: m.exp_year, isDefault: !!m.is_default, autopay: !!m.autopay, provider: m.provider })),
    provider: 'stripe',
    notice: 'Your card details are entered on Stripe Checkout and are never stored on our servers.'
  });
}));

router.post('/payment-methods', (req, res) => {
  res.status(410).json({ error: 'Payment methods are added securely at Stripe Checkout.' });
});

router.patch('/payment-methods/:id', ah(async (req, res) => {
  const m = await one('payment_methods', { id: Number(req.params.id), customer_id: req.user.id });
  if (!m) return res.status(404).json({ error: 'Payment method not found.' });
  const { makeDefault, autopay } = req.body || {};
  if (makeDefault) {
    await updMany('payment_methods', { customer_id: req.user.id }, { is_default: 0 });
    await upd('payment_methods', { id: m.id }, { is_default: 1 });
  }
  if (typeof autopay === 'boolean') {
    await upd('payment_methods', { id: m.id }, { autopay: autopay ? 1 : 0 });
    await updMany('billing_schedules', { customer_id: req.user.id }, { autopay: autopay ? 1 : 0 });
    await notify(req.user.id, 'payments', autopay ? 'Automatic payments on' : 'Automatic payments off', autopay
      ? 'Automatic payments are switched on for your premium schedule.'
      : 'Automatic payments are switched off. You will need to pay each premium yourself.', '/portal/payment-methods');
  }
  await audit(req.user, 'payment_method.updated', 'payment_method', m.id, '', req.ip);
  res.json({ ok: true, message: 'Payment settings saved.' });
}));

router.delete('/payment-methods/:id', ah(async (req, res) => {
  const m = await one('payment_methods', { id: Number(req.params.id), customer_id: req.user.id });
  if (!m) return res.status(404).json({ error: 'Payment method not found.' });
  const total = await coll('payment_methods').countDocuments({ customer_id: req.user.id });
  if (total <= 1) return res.status(400).json({ error: 'Keep at least one payment method. Add a new one before you remove this one.' });
  await coll('payment_methods').deleteOne({ id: m.id });
  await audit(req.user, 'payment_method.removed', 'payment_method', m.id, '', req.ip);
  res.json({ ok: true, message: 'Payment method removed.' });
}));

router.get('/beneficiaries', ah(async (req, res) => {
  const policies = await policiesFor(req.user.id);
  const policyIds = policies.map((p) => p.id);
  const pMap = new Map(policies.map((p) => [p.id, p]));
  const rows = policyIds.length ? await many('beneficiaries', { policy_id: { $in: policyIds } }, { sort: { policy_id: 1, type: -1, allocation: -1 } }) : [];
  const requestsRaw = await many('beneficiary_requests', { customer_id: req.user.id }, { sort: { created_at: -1 } });
  const reqPolicyIds = [...new Set(requestsRaw.map((r) => r.policy_id).filter(Boolean))];
  const reqPolicies = reqPolicyIds.length ? await many('policies', { id: { $in: reqPolicyIds } }, { projection: { id: 1, policy_number: 1 } }) : [];
  const reqPolicyMap = new Map(reqPolicies.map((p) => [p.id, p.policy_number]));
  res.json({
    policies: policies.map((p) => ({ id: p.id, policyNumber: p.policy_number, plan: p.product_name })),
    beneficiaries: rows.map((b) => ({
      id: b.id, policyId: b.policy_id, policyNumber: pMap.get(b.policy_id)?.policy_number || null,
      fullName: b.full_name, relationship: b.relationship, type: b.type, allocation: b.allocation,
      designationDate: b.designation_date, status: b.status
    })),
    requests: requestsRaw.map((r) => ({
      id: r.id, reference: r.reference, policyNumber: reqPolicyMap.get(r.policy_id) || null,
      changeType: r.change_type, details: r.details, status: r.status, createdAt: r.created_at,
      allocations: parse(r.allocation_json, [])
    })),
    rule: 'Primary beneficiary allocations on a policy must total 100%. Contingent allocations must also total 100% when used. The insurer confirms all changes.'
  });
}));

router.post('/beneficiary-requests', ah(async (req, res) => {
  const { policyId, changeType, details, allocations } = req.body || {};
  const policy = await myPolicy(policyId, req.user.id);
  if (!policy) return res.status(400).json({ error: 'Choose one of your policies.' });
  if (!details?.trim()) return res.status(400).json({ error: 'Describe the change you are requesting.' });
  const allocationList = Array.isArray(allocations) ? allocations : [];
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
  const request = await add('beneficiary_requests', {
    reference, policy_id: policy.id, customer_id: req.user.id, change_type: changeType || 'update',
    details: details.trim(), allocation_json: JSON.stringify(allocationList), status: 'submitted'
  });
  await notify(req.user.id, 'beneficiaries', 'Beneficiary change request received', `Request ${reference} is waiting for review. The insurer must approve it before your designation changes.`, '/portal/beneficiaries');
  await audit(req.user, 'beneficiary.request_created', 'beneficiary_request', request.id, `${reference} on ${policy.policy_number}`, req.ip);
  res.status(201).json({ ok: true, reference, message: 'Your request is recorded. Existing beneficiary records stay in place until the insurer approves the change.', id: request.id });
}));

router.get('/claims', ah(async (req, res) => {
  const rows = await many('claims', { customer_id: req.user.id }, { sort: { created_at: -1 } });
  const polMap = await policyNumbers([...new Set(rows.map((c) => c.policy_id).filter(Boolean))]);
  const policies = await policiesFor(req.user.id);
  res.json({
    claims: rows.map((c) => ({ id: c.id, reference: c.reference, policyNumber: polMap.get(c.policy_id) || null, claimantName: c.claimant_name, status: c.status, latestUpdate: c.latest_update, createdAt: c.created_at, updatedAt: c.updated_at, officer: c.officer_id ? 'Assigned' : 'Not yet assigned' })),
    policies: policies.map((p) => ({ id: p.id, policyNumber: p.policy_number, plan: p.product_name, status: p.status })),
    disclaimer: 'Claims are decided by the issuing insurer. This platform records and tracks your claim; it does not approve it or promise payment.'
  });
}));

router.post('/claims', ah(async (req, res) => {
  const { policyId, claimantName, relationship, contactEmail, contactPhone, dateOfDeath, documents, confirmTruth } = req.body || {};
  const policy = await myPolicy(policyId, req.user.id);
  if (!policy) return res.status(400).json({ error: 'Choose one of your policies.' });
  if (!claimantName?.trim()) return res.status(400).json({ error: 'Enter the claimant name.' });
  if (!dateOfDeath) return res.status(400).json({ error: 'Enter the date of death.' });
  if (!confirmTruth) return res.status(400).json({ error: 'Please confirm the information is complete and accurate.' });
  const reference = REF('VCH-CLM');
  const officer = await one('users', { role: 'claims_officer', status: 'active' });
  const claim = await add('claims', {
    reference, policy_id: policy.id, customer_id: req.user.id, claimant_name: claimantName.trim(),
    relationship: relationship || null, contact_email: contactEmail || req.user.email, contact_phone: contactPhone || null,
    date_of_death: dateOfDeath, status: 'submitted', officer_id: officer?.id || null,
    latest_update: 'Claim received. The claims team will review it and contact you about documents.'
  });
  const docs = Array.isArray(documents) ? documents : [];
  for (const d of docs) {
    if (!d?.name) continue;
    await add('claim_documents', {
      claim_id: claim.id, name: String(d.name).slice(0, 200), category: d.category || 'Other',
      size: Number(d.size) || 0, storage_key: `claims/${claim.id}/${String(d.name).slice(0, 120)}`
    });
    await add('documents', {
      customer_id: req.user.id, policy_id: policy.id, claim_id: claim.id, category: 'Claims',
      title: String(d.name).slice(0, 200), description: `Uploaded for claim ${reference}`,
      storage_key: `claims/${claim.id}/${String(d.name).slice(0, 120)}`, size: Number(d.size) || 0
    });
  }
  await notify(req.user.id, 'claims', 'Claim submitted', `Claim ${reference} is submitted for policy ${policy.policy_number}. Keep the reference for your records.`, '/portal/claims');
  if (officer) await notify(officer.id, 'claims', 'New claim to review', `Claim ${reference} requires review.`, '/admin/claims');
  await audit(req.user, 'claim.created', 'claim', claim.id, reference, req.ip);
  res.status(201).json({
    ok: true, reference, id: claim.id,
    message: 'Claim submitted. The insurer makes all claim decisions. This platform tracks the claim for you.',
    documentsRecorded: docs.length
  });
}));

router.get('/claims/:id', ah(async (req, res) => {
  const c = await one('claims', { id: Number(req.params.id), customer_id: req.user.id });
  if (!c) return res.status(404).json({ error: 'Claim not found.' });
  const [policy, docs, timeline, officer] = await Promise.all([
    c.policy_id ? one('policies', { id: c.policy_id }) : null,
    many('claim_documents', { claim_id: c.id }, { sort: { uploaded_at: -1 } }),
    many('audit_logs', { $or: [{ entity: 'claim', entity_id: String(c.id) }, { details: { $regex: c.reference.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') } }] }, { sort: { created_at: 1 } }),
    c.officer_id ? one('users', { id: c.officer_id }, { projection: { first_name: 1, last_name: 1 } }) : null
  ]);
  const product = policy?.product_id ? await one('products', { id: policy.product_id }, { projection: { name: 1 } }) : null;
  res.json({
    claim: {
      id: c.id, reference: c.reference, policyNumber: policy?.policy_number || null, plan: product?.name || null,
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
}));

router.get('/documents', ah(async (req, res) => {
  const { q, category } = req.query;
  let rows = await many('documents', { customer_id: req.user.id }, { sort: { uploaded_at: -1 } });
  const polMap = await policyNumbers([...new Set(rows.map((d) => d.policy_id).filter(Boolean))]);
  rows = rows.map((d) => ({ ...d, policy_number: polMap.get(d.policy_id) || null }));
  if (category && category !== 'All') rows = rows.filter((d) => d.category === category);
  if (q) rows = rows.filter((d) => `${d.title} ${d.category} ${d.description || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  const all = await many('documents', { customer_id: req.user.id }, { projection: { category: 1 } });
  const categories = [...new Set(all.map((r) => r.category))];
  res.json({ documents: rows, categories });
}));

router.get('/documents/:id', ah(async (req, res) => {
  const d = await one('documents', { id: Number(req.params.id), customer_id: req.user.id });
  if (!d) return res.status(404).json({ error: 'Document not found.' });
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${d.title.replace(/[^a-z0-9.\- ]/gi, '').trim() || 'document'}.txt"`);
  res.send([
    'VITAL CARE HEALTH — DOCUMENT RECORD',
    '',
    `Title: ${d.title}`,
    `Category: ${d.category}`,
    `Related policy: ${d.policy_id || 'n/a'}`,
    `Description: ${d.description || 'n/a'}`,
    `Uploaded: ${d.uploaded_at}`,
    '',
    'Vital Care Health · info@vitalcareh.com · +1 (640) 279-5573',
    'Contact support if you need a signed copy of this document.'
  ].join('\n'));
}));

router.get('/notifications', ah(async (req, res) => {
  const rows = await many('notifications', { user_id: req.user.id }, { sort: { created_at: -1 }, limit: 100 });
  const [email, sms, cats] = await Promise.all([
    getSetting(`pref:email:${req.user.id}`, 'true'),
    getSetting(`pref:sms:${req.user.id}`, 'false'),
    getSetting(`pref:cats:${req.user.id}`, '[]')
  ]);
  const prefs = { email: email === 'true', sms: sms === 'true', categories: parse(cats, []) };
  res.json({ notifications: rows, unread: rows.filter((n) => !n.read).length, preferences: prefs, smsStatus: integrations().sms });
}));

router.post('/notifications/:id/read', ah(async (req, res) => {
  await upd('notifications', { id: Number(req.params.id), user_id: req.user.id }, { read: 1 });
  res.json({ ok: true });
}));

router.post('/notifications/read-all', ah(async (req, res) => {
  await updMany('notifications', { user_id: req.user.id }, { read: 1 });
  res.json({ ok: true });
}));

router.patch('/preferences', ah(async (req, res) => {
  const { email, sms, categories } = req.body || {};
  if (typeof email === 'boolean') await setSetting(`pref:email:${req.user.id}`, String(email));
  if (typeof sms === 'boolean') await setSetting(`pref:sms:${req.user.id}`, String(sms));
  if (Array.isArray(categories)) await setSetting(`pref:cats:${req.user.id}`, JSON.stringify(categories));
  await audit(req.user, 'preferences.updated', 'user', req.user.id, '', req.ip);
  res.json({ ok: true, message: 'Communication preferences saved.' });
}));

async function ticketsFor(userId) {
  const tickets = await many('support_tickets', { customer_id: userId }, { sort: { updated_at: -1 } });
  return Promise.all(tickets.map(async (t) => ({
    ...t,
    message_count: await coll('ticket_messages').countDocuments({ ticket_id: t.id })
  })));
}

router.get('/tickets', ah(async (req, res) => {
  res.json({ tickets: await ticketsFor(req.user.id) });
}));

router.post('/tickets', ah(async (req, res) => {
  const { category, subject, message } = req.body || {};
  if (!subject?.trim() || !message?.trim()) return res.status(400).json({ error: 'Add a subject and a message.' });
  const reference = REF('VCH-TKT');
  const ticket = await add('support_tickets', {
    reference, customer_id: req.user.id, category: category || 'General enquiries', subject: subject.trim(), status: 'open', priority: 'normal'
  });
  await add('ticket_messages', {
    ticket_id: ticket.id, author_id: req.user.id, author_name: `${req.user.first_name} ${req.user.last_name}`, is_staff: 0, body: message.trim()
  });
  const staff = await one('users', { role: { $in: ['customer_support', 'administrator'] } });
  if (staff) await notify(staff.id, 'support', 'New support ticket', `${reference}: ${subject}`, '/admin/support');
  await audit(req.user, 'support.ticket_created', 'ticket', ticket.id, reference, req.ip);
  res.status(201).json({ ok: true, reference, id: ticket.id, message: 'Your ticket is created. Support will reply here.' });
}));

router.get('/tickets/:id', ah(async (req, res) => {
  const t = await one('support_tickets', { id: Number(req.params.id), customer_id: req.user.id });
  if (!t) return res.status(404).json({ error: 'Ticket not found.' });
  const messages = await many('ticket_messages', { ticket_id: t.id }, { sort: { created_at: 1 } });
  res.json({ ticket: t, messages });
}));

router.post('/tickets/:id/messages', ah(async (req, res) => {
  const t = await one('support_tickets', { id: Number(req.params.id), customer_id: req.user.id });
  if (!t) return res.status(404).json({ error: 'Ticket not found.' });
  const { body } = req.body || {};
  if (!body?.trim()) return res.status(400).json({ error: 'Write a message.' });
  await add('ticket_messages', {
    ticket_id: t.id, author_id: req.user.id, author_name: `${req.user.first_name} ${req.user.last_name}`, is_staff: 0, body: body.trim()
  });
  await upd('support_tickets', { id: t.id }, { status: t.status === 'resolved' ? 'open' : t.status });
  res.json({ ok: true, message: 'Your reply is sent.' });
}));

router.get('/messages', ah(async (req, res) => {
  const tickets = await ticketsFor(req.user.id);
  const rows = await Promise.all(tickets.map(async (t) => {
    const last = (await many('ticket_messages', { ticket_id: t.id }, { sort: { created_at: -1 }, limit: 1 }))[0] || null;
    return { id: t.id, reference: t.reference, subject: t.subject, category: t.category, status: t.status, updatedAt: t.updated_at, preview: last?.body?.slice(0, 120) || '', fromStaff: !!last?.is_staff };
  }));
  res.json({ conversations: rows, note: 'Secure messages are grouped by support ticket.' });
}));

router.get('/profile', ah(async (req, res) => {
  const [profile, consents, email, sms] = await Promise.all([
    one('customer_profiles', { user_id: req.user.id }),
    many('consent_records', { user_id: req.user.id }, { sort: { accepted_at: -1 } }),
    getSetting(`pref:email:${req.user.id}`, 'true'),
    getSetting(`pref:sms:${req.user.id}`, 'false')
  ]);
  res.json({
    user: { firstName: req.user.first_name, lastName: req.user.last_name, email: req.user.email, phone: req.user.phone, emailVerified: !!req.user.email_verified, createdAt: req.user.created_at },
    profile: profile || null,
    consents,
    preferences: { email: email === 'true', sms: sms === 'true' }
  });
}));

router.post('/documents/upload', ah(async (req, res) => {
  const { title, category, description, policyId } = req.body || {};
  if (!title?.trim()) return res.status(400).json({ error: 'Give the document a title.' });
  const doc = await add('documents', {
    customer_id: req.user.id, policy_id: num(policyId), category: category || 'Correspondence', title: title.trim(),
    description: description || '', storage_key: `uploads/${Date.now()}`, uploaded_by: req.user.id
  });
  await audit(req.user, 'document.uploaded', 'document', doc.id, title, req.ip);
  res.status(201).json({ ok: true, message: 'Document recorded in your document centre.', id: doc.id });
}));

export default router;
