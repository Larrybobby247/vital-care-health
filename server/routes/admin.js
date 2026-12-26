import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { one, many, add, upd, updMany, coll, audit, notify, getSetting, setSetting, ah, nowIso } from '../db.js';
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

/** Aggregate count grouped by a field. Returns [{<field>: value, c: n}] */
async function groupCounts(name, field, match = {}) {
  const rows = await coll(name).aggregate([
    { $match: match },
    { $group: { _id: `$${field}`, c: { $sum: 1 } } }
  ]).toArray();
  return rows.map((r) => ({ [field]: r._id, c: r.c }));
}

/** Group by year-month prefix of a date field (ISO strings). */
async function monthCounts(name, field, match = {}) {
  const rows = await coll(name).aggregate([
    { $match: match },
    { $group: { _id: { $substrCP: [`$${field}`, 0, 7] }, c: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]).toArray();
  return rows.map((r) => ({ m: r._id, c: r.c }));
}

async function maps(name, ids, projection) {
  const uniq = [...new Set(ids.filter((v) => v !== null && v !== undefined))];
  if (!uniq.length) return new Map();
  const rows = await many(name, { id: { $in: uniq } }, projection ? { projection } : {});
  return new Map(rows.map((r) => [r.id, r]));
}

const sumAmount = async (filter) => {
  const rows = await coll('payments').aggregate([
    { $match: filter },
    { $group: { _id: null, s: { $sum: '$amount' } } }
  ]).toArray();
  return rows[0]?.s || 0;
};

router.get('/stats', requirePermission('customers.read'), ah(async (req, res) => {
  const [
    totalCustomers, activePolicies, pendingApplications, underwriting, premiumCollected, outstanding,
    failedPayments, pendingClaims, approvedClaims, openTickets, quotes,
    months, appSeries, claimSeries, policyDistRaw, statusDist, payStatus
  ] = await Promise.all([
    coll('users').countDocuments({ role: 'customer', deleted_at: null }),
    coll('policies').countDocuments({ status: { $in: ['active', 'grace_period'] } }),
    coll('applications').countDocuments({ status: { $nin: ['approved', 'declined', 'withdrawn'] } }),
    coll('applications').countDocuments({ status: 'underwriting' }),
    sumAmount({ status: 'succeeded' }),
    sumAmount({ status: { $in: ['pending', 'failed'] } }),
    coll('payments').countDocuments({ status: 'failed' }),
    coll('claims').countDocuments({ status: { $nin: ['paid', 'denied'] } }),
    coll('claims').countDocuments({ status: { $in: ['approved', 'payment_processing', 'paid'] } }),
    coll('support_tickets').countDocuments({ status: { $nin: ['resolved', 'closed'] } }),
    coll('quotes').countDocuments({ status: 'received' }),
    monthCounts('users', 'created_at', { role: 'customer' }),
    monthCounts('applications', 'submitted_at'),
    monthCounts('claims', 'created_at'),
    coll('policies').aggregate([
      { $lookup: { from: 'products', localField: 'product_id', foreignField: 'id', as: 'pr' } },
      { $unwind: { path: '$pr', preserveNullAndEmptyArrays: true } },
      { $group: { _id: '$pr.name', c: { $sum: 1 } } }
    ]).toArray(),
    groupCounts('policies', 'status'),
    groupCounts('payments', 'status')
  ]);

  const premiumRaw = await coll('payments').aggregate([
    { $project: { m: { $substrCP: [{ $ifNull: ['$paid_at', '$created_at'] }, 0, 7] }, amount: 1, status: 1 } },
    { $group: {
      _id: '$m',
      s: { $sum: { $cond: [{ $eq: ['$status', 'succeeded'] }, '$amount', 0] } },
      f: { $sum: { $cond: [{ $eq: ['$status', 'failed'] }, 1, 0] } }
    } },
    { $sort: { _id: 1 } }
  ]).toArray();
  const premiumSeries = premiumRaw.map((r) => ({ m: r._id, s: r.s, f: r.f }));
  const policyDist = policyDistRaw.map((r) => ({ name: r._id, c: r.c }));

  const [totalApplications, totalClaims, totalPolicies] = await Promise.all([
    coll('applications').countDocuments({}),
    coll('claims').countDocuments({}),
    coll('policies').countDocuments({})
  ]);

  res.json({
    cards: { totalCustomers, activePolicies, pendingApplications, underwriting, premiumCollected, outstanding, failedPayments, pendingClaims, approvedClaims, openTickets, quotes },
    totals: { totalApplications, totalClaims, totalPolicies },
    note: 'Premium collections are customer premium payments. They are not business revenue.',
    series: { customers: months, premiums: premiumSeries, applications: appSeries, claims: claimSeries },
    policyDist, statusDist, payStatus
  });
}));

router.get('/customers', requirePermission('customers.read'), ah(async (req, res) => {
  const { q, status } = req.query;
  const users = await many('users', { role: 'customer', deleted_at: null }, { sort: { created_at: -1 } });
  const profiles = await many('customer_profiles', {});
  const profileMap = new Map(profiles.map((p) => [p.user_id, p]));
  const policyRows = await coll('policies').aggregate([
    { $group: { _id: '$customer_id', policies: { $sum: 1 }, coverage: { $sum: { $cond: [{ $in: ['$status', ['active', 'grace_period']] }, '$coverage_amount', 0] } } } }
  ]).toArray();
  const polMap = new Map(policyRows.map((r) => [r._id, r]));
  let rows = users.map((u) => {
    const cp = profileMap.get(u.id);
    const agg = polMap.get(u.id);
    return {
      id: u.id, first_name: u.first_name, last_name: u.last_name, email: u.email, phone: u.phone,
      status: u.status, created_at: u.created_at, email_verified: u.email_verified,
      city: cp?.city || null, state: cp?.state || null, profile_complete: cp?.profile_complete || 0,
      policies: agg?.policies || 0, coverage: agg?.coverage || 0
    };
  });
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.first_name} ${r.last_name} ${r.email} ${r.city || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ customers: rows });
}));

router.get('/customers/:id', requirePermission('customers.read'), ah(async (req, res) => {
  const u = await one('users', { id: Number(req.params.id), role: 'customer' });
  if (!u) return res.status(404).json({ error: 'Customer not found.' });
  const [profile, policiesRaw, applicationsRaw, payments, claims, beneficiariesRaw, documents, tickets, activity, products] = await Promise.all([
    one('customer_profiles', { user_id: u.id }),
    many('policies', { customer_id: u.id }),
    many('applications', { customer_id: u.id }),
    many('payments', { customer_id: u.id }, { sort: { created_at: -1 }, limit: 20 }),
    many('claims', { customer_id: u.id }),
    many('beneficiaries', { policy_id: { $in: (await many('policies', { customer_id: u.id }, { projection: { id: 1 } })).map((p) => p.id) } }),
    many('documents', { customer_id: u.id }, { sort: { uploaded_at: -1 } }),
    many('support_tickets', { customer_id: u.id }),
    many('audit_logs', { actor_id: u.id }, { sort: { created_at: -1 }, limit: 30 }),
    many('products', {}, { projection: { id: 1, name: 1 } })
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const policyMap = new Map(policiesRaw.map((p) => [p.id, p]));
  const policies = policiesRaw.map((p) => ({ ...p, plan: productMap.get(p.product_id)?.name || null }));
  const applications = applicationsRaw.map((a) => ({ ...a, plan: productMap.get(a.product_id)?.name || null }));
  const beneficiaries = beneficiariesRaw.map((b) => ({ ...b, policy_number: policyMap.get(b.policy_id)?.policy_number || null }));
  res.json({
    customer: { ...(await publicUser(u)), status: u.status, createdAt: u.created_at, profile: profile || null },
    policies, applications, payments, claims, beneficiaries, documents, tickets, activity
  });
}));

router.patch('/customers/:id', requirePermission('customers.write'), ah(async (req, res) => {
  const { status, internalNotes } = req.body || {};
  const u = await one('users', { id: Number(req.params.id), role: 'customer' });
  if (!u) return res.status(404).json({ error: 'Customer not found.' });
  if (status && ['active', 'restricted', 'suspended'].includes(status)) {
    await upd('users', { id: u.id }, { status });
    await audit(req.user, 'customer.status_changed', 'customer', u.id, `Set to ${status}`, req.ip);
    await notify(u.id, 'security', 'Account status changed', `Your account status is now: ${status}. Contact support if you have questions.`, '/portal/support');
  }
  if (typeof internalNotes === 'string') {
    await coll('customer_profiles').updateOne({ user_id: u.id }, { $set: { internal_notes: internalNotes } }, { upsert: true });
    await audit(req.user, 'customer.notes_updated', 'customer', u.id, 'Internal note updated', req.ip);
  }
  res.json({ ok: true, message: 'Customer record updated.' });
}));

router.get('/applications', requirePermission('applications.read'), ah(async (req, res) => {
  const { q, status } = req.query;
  const rowsRaw = await many('applications', {}, { sort: { submitted_at: -1 } });
  const [productMap, userMap] = await Promise.all([
    maps('products', rowsRaw.map((a) => a.product_id), { id: 1, name: 1 }),
    maps('users', rowsRaw.map((a) => a.customer_id), { id: 1, first_name: 1, last_name: 1, email: 1 })
  ]);
  let rows = rowsRaw.map((a) => {
    const u = userMap.get(a.customer_id);
    return { ...a, plan: productMap.get(a.product_id)?.name || null, first_name: u?.first_name || null, last_name: u?.last_name || null, email: u?.email || null };
  });
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.reference} ${r.first_name} ${r.last_name} ${r.email}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ applications: rows });
}));

router.patch('/applications/:id', requirePermission('applications.write'), ah(async (req, res) => {
  const { status, assignedStaffId, internalNotes, insurerDecision } = req.body || {};
  const a = await one('applications', { id: Number(req.params.id) });
  if (!a) return res.status(404).json({ error: 'Application not found.' });
  const valid = ['draft', 'submitted', 'awaiting_information', 'underwriting', 'approved', 'declined', 'withdrawn'];
  if (status) {
    if (!valid.includes(status)) return res.status(400).json({ error: 'Unknown application status.' });
    await upd('applications', { id: a.id }, { status });
    await notify(a.customer_id, 'applications', 'Application updated', `Application ${a.reference} is now: ${status.replace(/_/g, ' ')}.`, '/portal/applications');
  }
  if (assignedStaffId !== undefined) await upd('applications', { id: a.id }, { assigned_staff_id: assignedStaffId || null });
  if (typeof internalNotes === 'string') await upd('applications', { id: a.id }, { internal_notes: internalNotes });
  if (insurerDecision) {
    // Manual record of an insurer decision. No carrier API is connected.
    await upd('applications', { id: a.id }, { insurer_decision: insurerDecision, decision_source: 'manual_insurer_record' });
  }
  await audit(req.user, 'application.updated', 'application', a.id, `${a.reference} ${status || ''} ${insurerDecision || ''}`.trim(), req.ip);
  res.json({ ok: true, message: 'Application updated.', note: insurerDecision ? 'Insurer decision recorded manually. No carrier API is connected.' : undefined });
}));

router.get('/policies', requirePermission('policies.read'), ah(async (req, res) => {
  const { q, status } = req.query;
  const rowsRaw = await many('policies', {}, { sort: { created_at: -1 } });
  const [productMap, userMap] = await Promise.all([
    maps('products', rowsRaw.map((p) => p.product_id), { id: 1, name: 1 }),
    maps('users', rowsRaw.map((p) => p.customer_id), { id: 1, first_name: 1, last_name: 1, email: 1 })
  ]);
  let rows = rowsRaw.map((p) => {
    const u = userMap.get(p.customer_id);
    return { ...p, plan: productMap.get(p.product_id)?.name || null, first_name: u?.first_name || null, last_name: u?.last_name || null, email: u?.email || null };
  });
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.policy_number} ${r.first_name} ${r.last_name} ${r.email}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ policies: rows, statuses: ['pending', 'underwriting', 'active', 'grace_period', 'lapsed', 'cancelled', 'matured', 'declined'] });
}));

router.patch('/policies/:id', requirePermission('policies.write'), ah(async (req, res) => {
  const p = await one('policies', { id: Number(req.params.id) });
  if (!p) return res.status(404).json({ error: 'Policy not found.' });
  const { status, note } = req.body || {};
  const allowed = ['pending', 'underwriting', 'active', 'grace_period', 'lapsed', 'cancelled', 'matured', 'declined'];
  if (status && !allowed.includes(status)) return res.status(400).json({ error: 'Unknown policy status.' });
  if (!status && !note) return res.status(400).json({ error: 'Nothing to update.' });
  if (status) {
    await upd('policies', { id: p.id }, { status });
    await notify(p.customer_id, 'policy', 'Policy updated', `Policy ${p.policy_number} is now: ${status.replace(/_/g, ' ')}.`, '/portal/policies');
  }
  await audit(req.user, 'policy.updated', 'policy', p.id, `${p.policy_number} ${status || ''} ${note || ''}`.trim(), req.ip);
  res.json({ ok: true, message: 'Policy record updated.', note: 'The issuing insurer remains the source of truth for policy status.' });
}));

router.get('/payments', requirePermission('payments.read'), ah(async (req, res) => {
  const { q, status } = req.query;
  const rowsRaw = await many('payments', {}, { sort: { created_at: -1 } });
  const [userMap, polMap] = await Promise.all([
    maps('users', rowsRaw.map((p) => p.customer_id), { id: 1, first_name: 1, last_name: 1, email: 1 }),
    maps('policies', rowsRaw.map((p) => p.policy_id), { id: 1, policy_number: 1 })
  ]);
  let rows = rowsRaw.map((pay) => {
    const u = userMap.get(pay.customer_id);
    return { ...pay, first_name: u?.first_name || null, last_name: u?.last_name || null, email: u?.email || null, policy_number: polMap.get(pay.policy_id)?.policy_number || null };
  });
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.reference} ${r.first_name} ${r.last_name} ${r.policy_number || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  const totals = rows.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + r.amount;
    return acc;
  }, {});
  res.json({ payments: rows, totals, provider: 'stripe' });
}));

router.post('/payments/:id/adjust', requirePermission('payments.write'), ah(async (req, res) => {
  const p = await one('payments', { id: Number(req.params.id) });
  if (!p) return res.status(404).json({ error: 'Payment not found.' });
  const { status, reason } = req.body || {};
  if (!['pending', 'succeeded', 'failed', 'refunded', 'reversed'].includes(status)) return res.status(400).json({ error: 'Choose a valid payment status.' });
  if (!reason?.trim()) return res.status(400).json({ error: 'A reason is required for a manual adjustment.' });
  const patch = { status };
  if (status === 'failed') patch.failure_reason = reason;
  await upd('payments', { id: p.id }, patch);
  await notify(p.customer_id, 'payments', 'Payment record adjusted', `A payment record (${p.reference}) was updated by our team. Reason: ${reason}`, '/portal/payment-history');
  await audit(req.user, 'payment.manual_adjustment', 'payment', p.id, `${p.reference} -> ${status}. Reason: ${reason}`, req.ip);
  res.json({ ok: true, message: 'Adjustment recorded in the audit log.' });
}));

router.get('/payments/export', requirePermission('payments.read'), ah(async (req, res) => {
  const rowsRaw = await many('payments', {}, { sort: { created_at: -1 } });
  const [userMap, polMap] = await Promise.all([
    maps('users', rowsRaw.map((p) => p.customer_id), { id: 1, email: 1 }),
    maps('policies', rowsRaw.map((p) => p.policy_id), { id: 1, policy_number: 1 })
  ]);
  const rows = rowsRaw.map((pay) => ({
    reference: pay.reference, amount: pay.amount, status: pay.status, method_label: pay.method_label,
    description: pay.description, paid_at: pay.paid_at, email: userMap.get(pay.customer_id)?.email || null,
    policy_number: polMap.get(pay.policy_id)?.policy_number || null
  }));
  const csv = toCsv(rows, [
    { label: 'Reference', value: 'reference' }, { label: 'Customer', value: 'email' },
    { label: 'Policy', value: 'policy_number' }, { label: 'Amount', value: 'amount' },
    { label: 'Status', value: 'status' }, { label: 'Method', value: 'method_label' },
    { label: 'Description', value: 'description' }, { label: 'Paid at', value: 'paid_at' }
  ]);
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="premium-payments.csv"');
  await audit(req.user, 'report.exported', 'payments', 'all', 'CSV export', req.ip);
  res.send(csv);
}));

router.get('/claims', requirePermission('claims.read'), ah(async (req, res) => {
  const { q, status } = req.query;
  const rowsRaw = await many('claims', {}, { sort: { created_at: -1 } });
  const [polMap, userMap] = await Promise.all([
    maps('policies', rowsRaw.map((c) => c.policy_id), { id: 1, policy_number: 1 }),
    maps('users', rowsRaw.map((c) => c.customer_id), { id: 1, first_name: 1, last_name: 1 })
  ]);
  let rows = rowsRaw.map((c) => {
    const u = userMap.get(c.customer_id);
    return { ...c, policy_number: polMap.get(c.policy_id)?.policy_number || null, first_name: u?.first_name || null, last_name: u?.last_name || null };
  });
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.reference} ${r.claimant_name} ${r.policy_number || ''}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ claims: rows });
}));

router.get('/claims/:id', requirePermission('claims.read'), ah(async (req, res) => {
  const c = await one('claims', { id: Number(req.params.id) });
  if (!c) return res.status(404).json({ error: 'Claim not found.' });
  const [policy, user, staff, documents, timeline] = await Promise.all([
    c.policy_id ? one('policies', { id: c.policy_id }) : null,
    c.customer_id ? one('users', { id: c.customer_id }, { projection: { first_name: 1, last_name: 1, email: 1 } }) : null,
    many('users', { role: { $in: ['claims_officer', 'super_admin', 'administrator'] } }, { projection: { id: 1, first_name: 1, last_name: 1 } }),
    many('claim_documents', { claim_id: c.id }),
    many('audit_logs', { entity: 'claim', entity_id: String(c.id) }, { sort: { created_at: 1 } })
  ]);
  res.json({
    claim: {
      ...c, policy_number: policy?.policy_number || null, coverage_amount: policy?.coverage_amount || null,
      first_name: user?.first_name || null, last_name: user?.last_name || null, email: user?.email || null
    },
    staff, documents, timeline
  });
}));

router.patch('/claims/:id', requirePermission('claims.write'), ah(async (req, res) => {
  const c = await one('claims', { id: Number(req.params.id) });
  if (!c) return res.status(404).json({ error: 'Claim not found.' });
  const valid = ['submitted', 'under_review', 'documents_required', 'processing', 'approved', 'payment_processing', 'paid', 'denied'];
  const { status, officerId, latestUpdate, insurerDecision, settlementAmount, requestDocument } = req.body || {};
  if (status && !valid.includes(status)) return res.status(400).json({ error: 'Unknown claim status.' });
  if (status) {
    await upd('claims', { id: c.id }, { status });
    await notify(c.customer_id, 'claims', 'Claim status updated', `Claim ${c.reference} is now: ${status.replace(/_/g, ' ')}.`, '/portal/claims');
  }
  if (officerId !== undefined) await upd('claims', { id: c.id }, { officer_id: officerId || null });
  if (typeof latestUpdate === 'string' && latestUpdate.trim()) {
    await upd('claims', { id: c.id }, { latest_update: latestUpdate.trim() });
    await notify(c.customer_id, 'claims', `Update on claim ${c.reference}`, latestUpdate.trim(), '/portal/claims');
  }
  if (requestDocument) {
    await upd('claims', { id: c.id }, { status: 'documents_required' });
    await notify(c.customer_id, 'claims', `Documents requested for ${c.reference}`, String(requestDocument), '/portal/claims');
  }
  if (insurerDecision) {
    await upd('claims', { id: c.id }, { insurer_decision: String(insurerDecision), settlement_amount: Number(settlementAmount) || c.settlement_amount || null });
  }
  await audit(req.user, 'claim.updated', 'claim', c.id, `${c.reference} ${status || ''} ${insurerDecision || ''} ${requestDocument || ''}`.trim(), req.ip);
  res.json({ ok: true, message: 'Claim record updated.', note: 'Only the insurer can approve a claim or promise a payment. This records their decision.' });
}));

router.get('/beneficiaries', requirePermission('beneficiaries.read'), ah(async (req, res) => {
  const [reqRaw, benRaw] = await Promise.all([
    many('beneficiary_requests', {}, { sort: { created_at: -1 } }),
    many('beneficiaries', {}, { sort: { policy_id: 1 } })
  ]);
  const [polMap, userMap] = await Promise.all([
    maps('policies', [...reqRaw.map((r) => r.policy_id), ...benRaw.map((b) => b.policy_id)], { id: 1, policy_number: 1, customer_id: 1 }),
    maps('users', reqRaw.map((r) => r.customer_id), { id: 1, first_name: 1, last_name: 1 })
  ]);
  const requests = reqRaw.map((r) => {
    const u = userMap.get(r.customer_id);
    return { ...r, policy_number: polMap.get(r.policy_id)?.policy_number || null, first_name: u?.first_name || null, last_name: u?.last_name || null };
  });
  const ownerIds = benRaw.map((b) => polMap.get(b.policy_id)?.customer_id).filter(Boolean);
  const ownerMap = ownerIds.length ? await maps('users', ownerIds, { id: 1, first_name: 1, last_name: 1 }) : new Map();
  const records = benRaw.map((b) => {
    const pol = polMap.get(b.policy_id);
    const u = pol ? ownerMap.get(pol.customer_id) : null;
    return { ...b, policy_number: pol?.policy_number || null, first_name: u?.first_name || null, last_name: u?.last_name || null };
  });
  res.json({ requests, beneficiaries: records });
}));

router.patch('/beneficiary-requests/:id', requirePermission('beneficiaries.write'), ah(async (req, res) => {
  const r = await one('beneficiary_requests', { id: Number(req.params.id) });
  if (!r) return res.status(404).json({ error: 'Request not found.' });
  const valid = ['submitted', 'insurer_review', 'documents_required', 'approved', 'declined'];
  const { status, insurerReference, apply } = req.body || {};
  if (status && !valid.includes(status)) return res.status(400).json({ error: 'Unknown request status.' });
  if (status) await upd('beneficiary_requests', { id: r.id }, { status });
  if (insurerReference) await upd('beneficiary_requests', { id: r.id }, { insurer_reference: insurerReference });
  if (apply && status === 'approved') {
    const list = parse(r.allocation_json, []);
    const total = list.filter((a) => (a.type || 'primary') === 'primary').reduce((s, a) => s + Number(a.allocation || 0), 0);
    if (list.length && Math.round(total) !== 100) return res.status(400).json({ error: 'Primary allocations must total 100% before applying.' });
    await updMany('beneficiaries', { policy_id: r.policy_id }, { status: 'superseded' });
    for (const a of list) {
      await add('beneficiaries', {
        policy_id: r.policy_id, full_name: a.name, relationship: a.relationship || '', type: a.type || 'primary',
        allocation: Number(a.allocation) || 0, designation_date: nowIso().slice(0, 10), status: 'designated'
      });
    }
    await notify(r.customer_id, 'beneficiaries', 'Beneficiary change approved', `Request ${r.reference} was approved by the insurer and the new designations are recorded.`, '/portal/beneficiaries');
  }
  await audit(req.user, 'beneficiary.request_updated', 'beneficiary_request', r.id, `${r.reference} ${status || ''}`, req.ip);
  res.json({ ok: true, message: 'Beneficiary request updated.', note: 'The insurer must approve before designations change.' });
}));

router.get('/products', requirePermission('products.read'), ah(async (req, res) => {
  const rows = await many('products', {}, { sort: { sort_order: 1 } });
  res.json({
    products: rows.map((p) => ({
      id: p.id, slug: p.slug, name: p.name, positioning: p.positioning, description: p.description, audience: p.audience,
      coverageMin: p.coverage_min, coverageMax: p.coverage_max, sampleCoverage: p.sample_coverage, samplePremium: p.sample_premium,
      benefits: parse(p.benefits), riders: parse(p.riders), eligibility: parse(p.eligibility),
      active: !!p.active, visible: !!p.visible, illustrative: !!p.illustrative, approvedPricing: !!p.approved_pricing, updatedAt: p.updated_at
    }))
  });
}));

router.post('/products', requirePermission('products.write'), ah(async (req, res) => {
  const b = req.body || {};
  if (!b.name?.trim()) return res.status(400).json({ error: 'Product name is required.' });
  const slug = (b.slug || b.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (await one('products', { slug })) return res.status(409).json({ error: 'That URL name is already used.' });
  const product = await add('products', {
    slug, name: b.name.trim(), positioning: b.positioning || '', description: b.description || '', audience: b.audience || '',
    coverage_min: Number(b.coverageMin) || 0, coverage_max: Number(b.coverageMax) || 0,
    sample_coverage: Number(b.sampleCoverage) || 0, sample_premium: Number(b.samplePremium) || 0,
    benefits: JSON.stringify(b.benefits || []), riders: JSON.stringify(b.riders || []), eligibility: JSON.stringify(b.eligibility || []),
    active: b.active === false ? 0 : 1, visible: b.visible === false ? 0 : 1,
    illustrative: b.illustrative === false ? 0 : 1, approved_pricing: b.approvedPricing ? 1 : 0, sort_order: 99
  });
  await audit(req.user, 'product.created', 'product', product.id, b.name, req.ip);
  res.status(201).json({ ok: true, id: product.id, message: 'Product created.' });
}));

router.patch('/products/:id', requirePermission('products.write'), ah(async (req, res) => {
  const p = await one('products', { id: Number(req.params.id) });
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
  await upd('products', { id: p.id }, fields);
  await audit(req.user, 'product.updated', 'product', p.id, `${p.name}: ${Object.keys(b).join(', ')}`, req.ip);
  res.json({ ok: true, message: 'Product saved. Public pages update immediately.' });
}));

router.get('/staff', requirePermission('staff.read'), ah(async (req, res) => {
  const users = await many('users', { role: { $ne: 'customer' } }, { sort: { created_at: 1 } });
  const staffRows = await many('staff', {});
  const staffMap = new Map(staffRows.map((s) => [s.user_id, s]));
  const rows = users.map((u) => {
    const s = staffMap.get(u.id);
    return {
      id: u.id, first_name: u.first_name, last_name: u.last_name, email: u.email, role: u.role, status: u.status,
      title: s?.title || null, region: s?.region || null, active: s?.active ?? null, created_at: u.created_at
    };
  });
  res.json({ staff: rows, roles: Object.entries(ROLE_LABELS).filter(([k]) => k !== 'customer').map(([slug, name]) => ({ slug, name })) });
}));

router.post('/staff', requirePermission('staff.read'), ah(async (req, res) => {
  const b = req.body || {};
  if (req.user.role !== 'super_admin') return res.status(403).json({ error: 'Only a Super Admin can invite staff.' });
  if (!ROLE_LABELS[b.role] || b.role === 'customer') return res.status(400).json({ error: 'Choose a staff role.' });
  const cleanEmail = String(b.email || '').trim().toLowerCase();
  if (await one('users', { email_lower: cleanEmail })) return res.status(409).json({ error: 'That email is already in use.' });
  if (!b.password || b.password.length < 10) return res.status(400).json({ error: 'Set a temporary password of at least 10 characters.' });
  const user = await add('users', {
    email: cleanEmail, email_lower: cleanEmail, password_hash: bcrypt.hashSync(b.password, 10), role: b.role,
    first_name: b.firstName || 'New', last_name: b.lastName || 'Staff', phone: b.phone || null,
    status: 'active', email_verified: 1
  });
  await add('staff', { user_id: user.id, title: b.title || 'Staff', region: b.region || 'New York', active: 1 });
  const sent = await sendEmail({ to: b.email, subject: 'Your Vital Care Health staff account', body: 'A staff account was created for you. Sign in at https://vitalcareh.com/login.' });
  await audit(req.user, 'staff.created', 'staff', user.id, `${b.email} as ${b.role}`, req.ip);
  res.status(201).json({ ok: true, message: 'Staff member created.', note: sent.delivered === false ? 'The email notification could not be sent right now.' : 'The staff member was notified by email.' });
}));

router.patch('/staff/:id', requirePermission('staff.read'), ah(async (req, res) => {
  if (req.user.role !== 'super_admin') return res.status(403).json({ error: 'Only a Super Admin can change staff access.' });
  const u = await one('users', { id: Number(req.params.id), role: { $ne: 'customer' } });
  if (!u) return res.status(404).json({ error: 'Staff member not found.' });
  const { role, status } = req.body || {};
  if (role && ROLE_LABELS[role] && role !== 'customer') await upd('users', { id: u.id }, { role });
  if (status && ['active', 'suspended'].includes(status)) await upd('users', { id: u.id }, { status });
  await audit(req.user, 'staff.updated', 'staff', u.id, `${role || ''} ${status || ''}`.trim(), req.ip);
  res.json({ ok: true, message: 'Staff access updated.' });
}));

router.get('/agents', requirePermission('customers.read'), ah(async (req, res) => {
  const rowsRaw = await many('agents', {});
  const userMap = await maps('users', rowsRaw.map((a) => a.user_id), { id: 1, first_name: 1, last_name: 1, email: 1, status: 1 });
  const assigned = await coll('applications').aggregate([
    { $match: { assigned_staff_id: { $ne: null } } },
    { $group: { _id: '$assigned_staff_id', c: { $sum: 1 } } }
  ]).toArray();
  const rows = rowsRaw.map((a) => {
    const u = userMap.get(a.user_id);
    return {
      ...a, first_name: u?.first_name || null, last_name: u?.last_name || null, email: u?.email || null, status: u?.status || null,
      applications: assigned.find((x) => x._id === a.user_id)?.c || 0
    };
  });
  res.json({
    agents: rows,
    note: 'Agent licensing status must be verified by the company before an agent is activated.'
  });
}));

router.get('/support', requirePermission('support.read'), ah(async (req, res) => {
  const { status, q } = req.query;
  const rowsRaw = await many('support_tickets', {}, { sort: { updated_at: -1 } });
  const userMap = await maps('users', rowsRaw.map((t) => t.customer_id), { id: 1, first_name: 1, last_name: 1, email: 1 });
  const counts = await coll('ticket_messages').aggregate([
    { $group: { _id: '$ticket_id', c: { $sum: 1 } } }
  ]).toArray();
  const countMap = new Map(counts.map((r) => [r._id, r.c]));
  let rows = rowsRaw.map((t) => {
    const u = userMap.get(t.customer_id);
    return { ...t, first_name: u?.first_name || null, last_name: u?.last_name || null, email: u?.email || null, messages: countMap.get(t.id) || 0 };
  });
  if (status && status !== 'all') rows = rows.filter((r) => r.status === status);
  if (q) rows = rows.filter((r) => `${r.reference} ${r.subject} ${r.first_name} ${r.last_name}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ tickets: rows });
}));

router.get('/support/:id', requirePermission('support.read'), ah(async (req, res) => {
  const t = await one('support_tickets', { id: Number(req.params.id) });
  if (!t) return res.status(404).json({ error: 'Ticket not found.' });
  const u = await one('users', { id: t.customer_id }, { projection: { first_name: 1, last_name: 1, email: 1 } });
  const messages = await many('ticket_messages', { ticket_id: t.id }, { sort: { created_at: 1 } });
  res.json({
    ticket: { ...t, first_name: u?.first_name || null, last_name: u?.last_name || null, email: u?.email || null },
    messages
  });
}));

router.post('/support/:id/messages', requirePermission('support.write'), ah(async (req, res) => {
  const t = await one('support_tickets', { id: Number(req.params.id) });
  if (!t) return res.status(404).json({ error: 'Ticket not found.' });
  const { body, status } = req.body || {};
  if (!body?.trim()) return res.status(400).json({ error: 'Write a reply.' });
  await add('ticket_messages', {
    ticket_id: t.id, author_id: req.user.id, author_name: `${req.user.first_name} ${req.user.last_name}`, is_staff: 1, body: body.trim()
  });
  if (status) await upd('support_tickets', { id: t.id }, { status });
  else await upd('support_tickets', { id: t.id }, {});
  await notify(t.customer_id, 'support', `Reply on ticket ${t.reference}`, body.trim().slice(0, 160), '/portal/support');
  sendEmail({ to: 'customer', subject: `Reply on ticket ${t.reference}`, body: body.trim() });
  await audit(req.user, 'support.reply', 'ticket', t.id, t.reference, req.ip);
  res.json({ ok: true, message: 'Reply sent.' });
}));

router.get('/quotes', requirePermission('applications.read'), ah(async (req, res) => {
  const rowsRaw = await many('quotes', {}, { sort: { created_at: -1 } });
  const productMap = await maps('products', rowsRaw.map((q) => q.product_id), { id: 1, name: 1 });
  const quotes = rowsRaw.map((q) => ({ ...q, plan: productMap.get(q.product_id)?.name || null }));
  res.json({ quotes });
}));

router.get('/content', requirePermission('content.read'), ah(async (req, res) => {
  const [pagesRaw, posts, faqs, testimonials] = await Promise.all([
    many('content_pages', {}, { sort: { key: 1 } }),
    many('blog_posts', {}, { sort: { published_at: -1 }, projection: { id: 1, slug: 1, title: 1, category: 1, author: 1, status: 1, published_at: 1, excerpt: 1 } }),
    many('faqs', {}, { sort: { sort_order: 1 } }),
    getSetting('testimonials', '[]')
  ]);
  const pages = pagesRaw.map((p) => ({ ...p, body: parse(p.body, {}) }));
  res.json({ pages, posts, faqs, testimonials: parse(testimonials, []), notice: 'Testimonials stay empty until real, verified customer statements are supplied.' });
}));

router.patch('/content/:key', requirePermission('content.write'), ah(async (req, res) => {
  const page = await one('content_pages', { key: req.params.key });
  if (!page) return res.status(404).json({ error: 'Content page not found.' });
  const { title, body, status } = req.body || {};
  await upd('content_pages', { key: page.key }, {
    title: title ?? page.title, body: body ? JSON.stringify(body) : page.body, status: status || page.status
  });
  await audit(req.user, 'content.updated', 'content', page.key, page.key, req.ip);
  res.json({ ok: true, message: 'Content saved.' });
}));

router.post('/posts', requirePermission('content.write'), ah(async (req, res) => {
  const b = req.body || {};
  if (!b.title?.trim()) return res.status(400).json({ error: 'A title is required.' });
  const slug = (b.slug || b.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const post = await add('blog_posts', {
    slug, title: b.title.trim(), excerpt: b.excerpt || '', body: b.body || '',
    category: b.category || 'Life Insurance Basics', author: b.author || 'Vital Care Health Editorial Team',
    image: b.image || '', read_minutes: 5, status: b.status || 'draft',
    published_at: b.status === 'published' ? nowIso() : null
  });
  await audit(req.user, 'post.created', 'post', post.id, b.title, req.ip);
  res.status(201).json({ ok: true, id: post.id, slug });
}));

router.patch('/posts/:id', requirePermission('content.write'), ah(async (req, res) => {
  const p = await one('blog_posts', { id: Number(req.params.id) });
  if (!p) return res.status(404).json({ error: 'Article not found.' });
  const b = req.body || {};
  await upd('blog_posts', { id: p.id }, {
    title: b.title ?? p.title, excerpt: b.excerpt ?? p.excerpt, body: b.body ?? p.body,
    category: b.category ?? p.category, status: b.status ?? p.status,
    published_at: b.status === 'published' ? nowIso() : p.published_at,
    image: b.image ?? p.image
  });
  await audit(req.user, 'post.updated', 'post', p.id, p.slug, req.ip);
  res.json({ ok: true, message: 'Article saved.' });
}));

router.delete('/posts/:id', requirePermission('content.write'), ah(async (req, res) => {
  const p = await one('blog_posts', { id: Number(req.params.id) });
  if (!p) return res.status(404).json({ error: 'Article not found.' });
  await coll('blog_posts').deleteOne({ id: p.id });
  await audit(req.user, 'post.deleted', 'post', p.id, p.slug, req.ip);
  res.json({ ok: true, message: 'Article deleted.' });
}));

router.post('/faqs', requirePermission('content.write'), ah(async (req, res) => {
  const { question, answer, category } = req.body || {};
  if (!question?.trim() || !answer?.trim()) return res.status(400).json({ error: 'A question and answer are required.' });
  const faq = await add('faqs', { question: question.trim(), answer: answer.trim(), category: category || 'General', sort_order: 99, published: 1 });
  await audit(req.user, 'faq.created', 'faq', faq.id, question, req.ip);
  res.status(201).json({ ok: true, id: faq.id });
}));

router.patch('/faqs/:id', requirePermission('content.write'), ah(async (req, res) => {
  const f = await one('faqs', { id: Number(req.params.id) });
  if (!f) return res.status(404).json({ error: 'FAQ not found.' });
  const b = req.body || {};
  await upd('faqs', { id: f.id }, {
    question: b.question ?? f.question, answer: b.answer ?? f.answer, category: b.category ?? f.category,
    published: typeof b.published === 'boolean' ? (b.published ? 1 : 0) : f.published
  });
  await audit(req.user, 'faq.updated', 'faq', f.id, f.question, req.ip);
  res.json({ ok: true, message: 'FAQ saved.' });
}));

router.get('/reports', requirePermission('reports.read'), ah(async (req, res) => {
  const customersRaw = await coll('users').aggregate([
    { $match: { role: 'customer' } },
    { $group: { _id: { $substrCP: ['$created_at', 0, 7] }, total: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]).toArray();
  const customers = customersRaw.map((r) => ({ month: r._id, total: r.total }));
  const policiesRaw = await coll('policies').aggregate([
    { $lookup: { from: 'products', localField: 'product_id', foreignField: 'id', as: 'pr' } },
    { $unwind: { path: '$pr', preserveNullAndEmptyArrays: true } },
    { $group: { _id: '$pr.name', total: { $sum: 1 }, coverage: { $sum: '$coverage_amount' }, premium: { $sum: '$premium_amount' } } }
  ]).toArray();
  const policies = policiesRaw.map((r) => ({ plan: r._id, total: r.total, coverage: r.coverage, premium: r.premium }));
  const paymentsRaw = await coll('payments').aggregate([
    { $group: { _id: '$status', total: { $sum: 1 }, amount: { $sum: '$amount' } } }
  ]).toArray();
  const [appsRaw, claimsRaw, supportRaw, benRaw] = await Promise.all([
    groupCounts('applications', 'status'),
    groupCounts('claims', 'status'),
    groupCounts('support_tickets', 'status'),
    groupCounts('beneficiaries', 'type')
  ]);
  const toTotals = (rows, key) => rows.map((r) => ({ [key]: r[key], total: r.c }));
  res.json({
    generatedAt: new Date().toISOString(),
    series: { customers },
    policies,
    applications: toTotals(appsRaw, 'status'),
    payments: paymentsRaw.map((r) => ({ status: r._id, total: r.total, amount: r.amount })),
    claims: toTotals(claimsRaw, 'status'),
    support: toTotals(supportRaw, 'status'),
    beneficiaries: toTotals(benRaw, 'type'),
    exports: ['csv'],
    note: 'CSV export is available. Figures come from your live application database.'
  });
}));

router.get('/reports/:kind/export', requirePermission('reports.read'), ah(async (req, res) => {
  const kind = req.params.kind;
  const config = {
    policies: ['policies', {}, { policy_number: 1, status: 1, coverage_amount: 1, premium_amount: 1, effective_date: 1 }],
    customers: ['users', { role: 'customer' }, { email: 1, first_name: 1, last_name: 1, created_at: 1 }],
    applications: ['applications', {}, { reference: 1, status: 1, coverage_amount: 1, submitted_at: 1 }],
    claims: ['claims', {}, { reference: 1, status: 1, date_of_death: 1, created_at: 1 }],
    support: ['support_tickets', {}, { reference: 1, category: 1, status: 1, created_at: 1 }]
  };
  if (!config[kind]) return res.status(400).json({ error: 'Unknown report.' });
  const [name, filter, projection] = config[kind];
  const rows = await many(name, filter, { projection });
  const columns = Object.keys(rows[0] || {}).map((k) => ({ label: k, value: k }));
  if (!columns.length) return res.status(400).json({ error: 'No data for that report.' });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${kind}-report.csv"`);
  await audit(req.user, 'report.exported', kind, 'all', 'CSV export', req.ip);
  res.send(toCsv(rows, columns));
}));

router.get('/audit-logs', requirePermission('audit.read'), ah(async (req, res) => {
  const { q } = req.query;
  let rows = await many('audit_logs', {}, { sort: { created_at: -1 }, limit: 300 });
  if (q) rows = rows.filter((r) => `${r.actor_name} ${r.action} ${r.entity} ${r.details}`.toLowerCase().includes(String(q).toLowerCase()));
  res.json({ logs: rows });
}));

const SETTING_KEYS = ['company_name', 'company_email', 'company_phone', 'company_address', 'company_hours', 'membership_enabled', 'maintenance_banner'];

router.get('/settings', requirePermission('settings.read'), ah(async (req, res) => {
  const values = await Promise.all(SETTING_KEYS.map((k) => getSetting(k, '')));
  const settings = Object.fromEntries(SETTING_KEYS.map((k, i) => [k, values[i]]));
  const status = integrations();
  res.json({
    settings,
    integrations: {
      payments: { status: status.payments, provider: 'Stripe', env: 'STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET' },
      email: { status: status.email, provider: 'Resend', env: 'RESEND_API_KEY, EMAIL_FROM' },
      sms: { status: status.sms, provider: 'Twilio', env: 'TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM' },
      storage: { status: status.storage, provider: 'Private object storage', env: 'S3_BUCKET' },
      esignature: { status: status.esignature, provider: 'E-signature provider', env: 'ESIGN_API_KEY' },
      identity: { status: status.identity, provider: 'Identity verification provider', env: 'IDENTITY_API_KEY' },
      carrier: { status: status.carrier, provider: 'Issuing insurer API', env: 'CARRIER_API_KEY' }
    },
    outbox: readOutbox(10)
  });
}));

router.patch('/settings', requirePermission('settings.read'), ah(async (req, res) => {
  if (req.user.role !== 'super_admin' && req.user.role !== 'administrator') return res.status(403).json({ error: 'Only administrators can change settings.' });
  for (const [k, v] of Object.entries(req.body || {})) {
    if (SETTING_KEYS.includes(k)) await setSetting(k, v);
  }
  await audit(req.user, 'settings.updated', 'settings', 'global', Object.keys(req.body || {}).join(', '), req.ip);
  res.json({ ok: true, message: 'Settings saved.' });
}));

router.get('/notifications', ah(async (req, res) => {
  const rowsRaw = await many('notifications', {}, { sort: { created_at: -1 }, limit: 100 });
  const userMap = await maps('users', rowsRaw.map((n) => n.user_id), { id: 1, first_name: 1, last_name: 1 });
  const rows = rowsRaw.map((n) => {
    const u = userMap.get(n.user_id);
    return { ...n, first_name: u?.first_name || null, last_name: u?.last_name || null };
  });
  res.json({ notifications: rows });
}));

router.get('/documents', requirePermission('documents.read'), ah(async (req, res) => {
  const rowsRaw = await many('documents', {}, { sort: { uploaded_at: -1 } });
  const [userMap, polMap] = await Promise.all([
    maps('users', rowsRaw.map((d) => d.customer_id), { id: 1, first_name: 1, last_name: 1 }),
    maps('policies', rowsRaw.map((d) => d.policy_id), { id: 1, policy_number: 1 })
  ]);
  const rows = rowsRaw.map((d) => {
    const u = userMap.get(d.customer_id);
    return { ...d, first_name: u?.first_name || null, last_name: u?.last_name || null, policy_number: polMap.get(d.policy_id)?.policy_number || null };
  });
  res.json({ documents: rows, storage: integrations().storage });
}));

export default router;
