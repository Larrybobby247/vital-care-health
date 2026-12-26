import { Router } from 'express';
import { db, audit, notify, REF } from './db.js';
import { requireAuth, requireCustomer } from './auth.js';
import { sendEmail } from './mailer.js';
import { COMPANY } from './config.js';
import { stripeConfigured, createCheckoutSession, retrieveCheckoutSession } from './stripe.js';

export const router = Router();

const addMonths = (date, n) => {
  const d = new Date(date || Date.now());
  d.setMonth(d.getMonth() + n);
  return d.toISOString().slice(0, 10);
};

export function activePlanFor(userId) {
  return db.prepare(`
    SELECT s.*, p.policy_number, p.premium_amount, p.coverage_amount, pr.name AS plan_name, pr.slug AS plan_slug
    FROM subscriptions s
    LEFT JOIN policies p ON p.id = s.policy_id
    LEFT JOIN products pr ON pr.id = s.product_id
    WHERE s.customer_id = ? AND s.status IN ('active', 'trialing', 'past_due')
    ORDER BY s.id DESC LIMIT 1`).get(userId) || null;
}

router.get('/status', requireAuth, (req, res) => {
  const plan = req.user.role === 'customer' ? activePlanFor(req.user.id) : null;
  res.json({
    configured: stripeConfigured(),
    webhookConfigured: !!process.env.STRIPE_WEBHOOK_SECRET,
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || null,
    activePlan: plan ? {
      planName: plan.plan_name, planSlug: plan.plan_slug, status: plan.status,
      policyNumber: plan.policy_number, premium: plan.premium_amount, coverage: plan.coverage_amount,
      currentPeriodEnd: plan.current_period_end
    } : null
  });
});

// Start a Stripe Checkout subscription for a plan.
router.post('/checkout', requireCustomer, async (req, res, next) => {
  try {
    if (!stripeConfigured()) {
      return res.status(503).json({ error: 'Card payments are not available right now. Please contact support.' });
    }
    const { planSlug } = req.body || {};
    const product = db.prepare('SELECT * FROM products WHERE slug = ? AND active = 1 AND visible = 1').get(planSlug || '');
    if (!product) return res.status(400).json({ error: 'Choose a plan to continue.' });
    const amount = Number(product.sample_premium) * 100;
    if (!Number.isInteger(amount) || amount < 50) return res.status(400).json({ error: 'This plan does not have a valid price.' });

    const session = await createCheckoutSession({
      mode: 'subscription',
      customer_email: req.user.email,
      client_reference_id: String(req.user.id),
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: amount,
          recurring: { interval: 'month' },
          product_data: {
            name: `${product.name} Plan — Monthly Life Insurance Premium`,
            description: `${Number(product.coverage_min).toLocaleString('en-US')} USD coverage level. Monthly premium.`
          }
        }
      }],
      metadata: { kind: 'plan', userId: String(req.user.id), productId: String(product.id), planSlug: product.slug },
      subscription_data: { metadata: { kind: 'plan', userId: String(req.user.id), productId: String(product.id), planSlug: product.slug } },
      success_url: `${COMPANY.siteUrl}/portal/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${COMPANY.siteUrl}/portal/checkout?plan=${encodeURIComponent(product.slug)}&canceled=1`,
      allow_promotion_codes: true
    });
    audit(req.user, 'billing.checkout_started', 'subscription', product.id, `${product.slug} via Stripe`, req.ip);
    res.json({ url: session.url, sessionId: session.id });
  } catch (err) { next(err); }
});

// Confirm a plan checkout when the customer returns from Stripe.
router.post('/checkout/:sessionId/confirm', requireCustomer, async (req, res, next) => {
  try {
    const session = await retrieveCheckoutSession(req.params.sessionId);
    if (Number(session.metadata?.userId) !== req.user.id) return res.status(403).json({ error: 'This payment belongs to another account.' });
    const sub = await fulfilPlanCheckout(session);
    res.json({ ok: true, active: !!sub, status: session.payment_status || session.status });
  } catch (err) { next(err); }
});

// Start a Stripe Checkout payment for a premium due on a policy.
router.post('/premium-checkout', requireCustomer, async (req, res, next) => {
  try {
    if (!stripeConfigured()) {
      return res.status(503).json({ error: 'Card payments are not available right now. Please contact support.' });
    }
    const { policyId } = req.body || {};
    const policy = db.prepare(`SELECT p.*, pr.name AS plan_name FROM policies p LEFT JOIN products pr ON pr.id = p.product_id
      WHERE p.id = ? AND p.customer_id = ?`).get(policyId, req.user.id);
    if (!policy) return res.status(400).json({ error: 'Choose one of your policies.' });
    const amount = Number(policy.premium_amount) * 100;
    const session = await createCheckoutSession({
      mode: 'payment',
      customer_email: req.user.email,
      client_reference_id: String(req.user.id),
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: amount,
          product_data: { name: `Premium payment — ${policy.plan_name || 'Policy'} ${policy.policy_number}` }
        }
      }],
      metadata: { kind: 'premium', userId: String(req.user.id), policyId: String(policy.id) },
      success_url: `${COMPANY.siteUrl}/portal/payments?paid=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${COMPANY.siteUrl}/portal/payments?canceled=1`
    });
    audit(req.user, 'payment.checkout_started', 'policy', policy.id, `${policy.policy_number} via Stripe`, req.ip);
    res.json({ url: session.url, sessionId: session.id });
  } catch (err) { next(err); }
});

// Confirm a premium checkout when the customer returns from Stripe.
router.post('/premium-confirm', requireCustomer, async (req, res, next) => {
  try {
    const { sessionId } = req.body || {};
    if (!sessionId) return res.status(400).json({ error: 'Missing payment session.' });
    const session = await retrieveCheckoutSession(sessionId);
    if (Number(session.metadata?.userId) !== req.user.id) return res.status(403).json({ error: 'This payment belongs to another account.' });
    const payment = await fulfilPremium(session);
    res.json({
      ok: !!payment,
      paid: session.payment_status === 'paid',
      payment: payment ? { id: payment.id, reference: payment.reference, amount: payment.amount, status: payment.status } : null,
      message: session.payment_status === 'paid' ? 'Payment received. Your receipt is ready.' : 'Payment is not complete yet.'
    });
  } catch (err) { next(err); }
});

// Create (or return) the policy, subscription, payment and schedule for a paid plan checkout.
export async function fulfilPlanCheckout(session) {
  if (session.mode !== 'subscription') return null;
  const paid = session.status === 'complete' && ['paid', 'no_payment_required'].includes(session.payment_status);
  if (!paid) return null;
  const existing = db.prepare('SELECT * FROM subscriptions WHERE stripe_checkout_session_id = ?').get(session.id);
  if (existing) return existing;
  const userId = Number(session.metadata?.userId);
  const productId = Number(session.metadata?.productId);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(productId);
  if (!user || !product) return null;

  const premium = Number(product.sample_premium) || 0;
  const coverage = Number(product.sample_coverage) || 0;
  const policyNumber = REF('VCH-POL');
  const today = new Date().toISOString().slice(0, 10);
  const tx = db.transaction(() => {
    const appInfo = db.prepare(
      `INSERT INTO applications (reference, customer_id, product_id, coverage_amount, status, decision_source, submitted_at, updated_at)
       VALUES (?,?,?,?, 'approved', 'stripe_checkout', datetime('now'), datetime('now'))`
    ).run(REF('VCH-APP'), userId, product.id, coverage);
    const policyInfo = db.prepare(
      `INSERT INTO policies (policy_number, customer_id, product_id, coverage_amount, premium_amount, payment_frequency, status, effective_date, provider)
       VALUES (?,?,?,?,?, 'monthly', 'active', ?, ?)`
    ).run(policyNumber, userId, product.id, coverage, premium, today, `${product.name} Plan — Vital Care Health`);
    const policyId = Number(policyInfo.lastInsertRowid);
    db.prepare(
      `INSERT INTO billing_schedules (policy_id, customer_id, frequency, amount, next_payment_date, autopay, status)
       VALUES (?,?, 'monthly', ?, ?, 1, 'active')`
    ).run(policyId, userId, premium, addMonths(today, 1));
    db.prepare(
      `INSERT INTO subscriptions (customer_id, product_id, policy_id, stripe_checkout_session_id, stripe_customer_id, stripe_subscription_id, status)
       VALUES (?,?,?,?,?,?, 'active')`
    ).run(userId, product.id, policyId, session.id, typeof session.customer === 'string' ? session.customer : session.customer?.id || null,
      typeof session.subscription === 'string' ? session.subscription : session.subscription?.id || null);
    db.prepare(
      `INSERT INTO payments (reference, customer_id, policy_id, amount, status, method_type, method_label, description, due_date, paid_at, simulated, stripe_session_id)
       VALUES (?,?,?,?, 'succeeded', 'card', 'Card (Stripe)', ?, ?, datetime('now'), 0, ?)`
    ).run(REF('VCH-PAY'), userId, policyId, premium, `First monthly premium — ${product.name} plan`, today, session.id);
    return { policyId, applicationId: Number(appInfo.lastInsertRowid) };
  });
  const created = tx();
  notify(userId, 'payments', 'Plan activated', `Your ${product.name} plan is active. Policy ${policyNumber}.`, '/portal/dashboard');
  notify(userId, 'policy', `Policy ${policyNumber} issued`, `Your ${product.name} plan is now active with ${coverage.toLocaleString('en-US')} USD coverage.`, `/portal/policies/${created.policyId}`);
  audit(user, 'subscription.activated', 'subscription', created.policyId, `${product.slug} paid via Stripe`, '');
  await sendEmail({
    to: user.email,
    subject: `Your ${product.name} plan is active — Vital Care Health`,
    body: `Hello ${user.first_name},\n\nThank you for your payment. Your ${product.name} plan is now active.\n\nPolicy number: ${policyNumber}\nCoverage amount: $${coverage.toLocaleString('en-US')}\nMonthly premium: $${premium.toFixed(2)}\n\nYou can manage your coverage from your customer portal: ${COMPANY.siteUrl}/portal/dashboard\n\nVital Care Health\n${COMPANY.email} · ${COMPANY.phone}`
  });
  return db.prepare('SELECT * FROM subscriptions WHERE stripe_checkout_session_id = ?').get(session.id);
}

// Record a paid premium checkout (one-time payment) against a policy.
export async function fulfilPremium(session) {
  if (session.mode !== 'payment') return null;
  if (session.payment_status !== 'paid') return null;
  const existing = db.prepare('SELECT * FROM payments WHERE stripe_session_id = ?').get(session.id);
  if (existing) return existing;
  const userId = Number(session.metadata?.userId);
  const policyId = Number(session.metadata?.policyId);
  const policy = db.prepare('SELECT * FROM policies WHERE id = ? AND customer_id = ?').get(policyId, userId);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!policy || !user) return null;
  const amount = (Number(session.amount_total) || Number(policy.premium_amount) * 100) / 100;
  const today = new Date().toISOString().slice(0, 10);
  const payment = db.transaction(() => {
    const info = db.prepare(
      `INSERT INTO payments (reference, customer_id, policy_id, amount, status, method_type, method_label, description, due_date, paid_at, simulated, stripe_session_id)
       VALUES (?,?,?,?, 'succeeded', 'card', 'Card (Stripe)', ?, ?, datetime('now'), 0, ?)`
    ).run(REF('VCH-PAY'), userId, policy.id, amount, `Premium payment — ${policy.policy_number}`, today, session.id);
    const schedule = db.prepare('SELECT * FROM billing_schedules WHERE policy_id = ?').get(policy.id);
    if (schedule) {
      const freq = schedule.frequency === 'annual' ? 12 : schedule.frequency === 'quarterly' ? 3 : 1;
      db.prepare('UPDATE billing_schedules SET next_payment_date = ? WHERE id = ?').run(addMonths(schedule.next_payment_date, freq), schedule.id);
    }
    if (policy.status === 'grace_period') {
      db.prepare("UPDATE policies SET status = 'active', updated_at = datetime('now') WHERE id = ?").run(policy.id);
    }
    return db.prepare('SELECT * FROM payments WHERE id = ?').get(info.lastInsertRowid);
  })();
  notify(userId, 'payments', 'Payment received', `We received $${amount.toFixed(2)} for policy ${policy.policy_number}. Reference ${payment.reference}.`, '/portal/payment-history');
  audit(user, 'payment.succeeded', 'payment', payment.id, `${payment.reference} via Stripe`, '');
  await sendEmail({
    to: user.email,
    subject: `Payment receipt ${payment.reference}`,
    body: `Hello ${user.first_name},\n\nThank you. We received $${amount.toFixed(2)} for policy ${policy.policy_number}.\n\nReceipt reference: ${payment.reference}\n\nYou can download your receipt from the customer portal: ${COMPANY.siteUrl}/portal/payment-history\n\nVital Care Health\n${COMPANY.email} · ${COMPANY.phone}`
  });
  return payment;
}

// Stripe webhook handler. Uses the raw request body for signature verification.
export async function handleStripeWebhook(req, res) {
  const { verifyStripeSignature } = await import('./stripe.js');
  const check = verifyStripeSignature(req.body, req.headers['stripe-signature']);
  if (!check.ok) {
    console.error('[stripe webhook] rejected:', check.reason);
    return res.status(400).json({ error: check.reason });
  }
  let event;
  try { event = JSON.parse(check.payload); } catch { return res.status(400).json({ error: 'Invalid JSON.' }); }
  try {
    const obj = event.data?.object || {};
    if (event.type === 'checkout.session.completed') {
      if (obj.metadata?.kind === 'premium') await fulfilPremium(obj);
      else await fulfilPlanCheckout(obj);
    } else if (event.type === 'customer.subscription.updated' || event.type === 'customer.subscription.deleted') {
      const status = event.type === 'customer.subscription.deleted' ? 'canceled' : (obj.status === 'active' ? 'active' : obj.status === 'trialing' ? 'trialing' : obj.status === 'past_due' ? 'past_due' : obj.status || 'inactive');
      const periodEnd = obj.current_period_end ? new Date(obj.current_period_end * 1000).toISOString() : null;
      const sub = db.prepare('SELECT * FROM subscriptions WHERE stripe_subscription_id = ?').get(obj.id);
      if (sub) {
        db.prepare("UPDATE subscriptions SET status = ?, current_period_end = ?, updated_at = datetime('now') WHERE id = ?").run(status, periodEnd, sub.id);
        if (status === 'canceled') {
          db.prepare("UPDATE policies SET status = 'cancelled', updated_at = datetime('now') WHERE id = ?").run(sub.policy_id);
          notify(sub.customer_id, 'payments', 'Plan cancelled', 'Your monthly plan has been cancelled. Contact support if this was not expected.', '/portal/support');
        }
      }
    } else if (event.type === 'invoice.payment_failed') {
      const sub = db.prepare('SELECT * FROM subscriptions WHERE stripe_subscription_id = ?').get(obj.subscription);
      if (sub) {
        db.prepare("UPDATE subscriptions SET status = 'past_due', updated_at = datetime('now') WHERE id = ?").run(sub.id);
        notify(sub.customer_id, 'payments', 'Monthly payment failed', 'Your monthly premium payment did not go through. Please pay from the Payments page to keep your coverage active.', '/portal/payments');
      }
    }
    db.prepare('INSERT INTO webhook_events (provider, event_type, payload, status, simulated) VALUES (?,?,?,?,0)')
      .run('stripe', event.type || 'unknown', check.payload.slice(0, 4000), 'processed');
    res.json({ received: true });
  } catch (err) {
    console.error('[stripe webhook] handler error:', err?.message);
    try {
      db.prepare('INSERT INTO webhook_events (provider, event_type, payload, status, simulated) VALUES (?,?,?,?,0)')
        .run('stripe', event.type || 'unknown', check.payload.slice(0, 4000), 'error');
    } catch { /* ignore */ }
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
}
