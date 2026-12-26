import { Router } from 'express';
import { one, many, add, upd, audit, notify, REF, ah, nowIso } from './db.js';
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

export async function activePlanFor(userId) {
  const latest = (await many('subscriptions', { customer_id: userId, status: { $in: ['active', 'trialing', 'past_due'] } }, { sort: { id: -1 }, limit: 1 }))[0];
  if (!latest) return null;
  const [policy, product] = await Promise.all([
    latest.policy_id ? one('policies', { id: latest.policy_id }) : null,
    latest.product_id ? one('products', { id: latest.product_id }) : null
  ]);
  return {
    ...latest,
    policy_number: policy?.policy_number || null,
    premium_amount: policy?.premium_amount ?? null,
    coverage_amount: policy?.coverage_amount ?? null,
    plan_name: product?.name || null,
    plan_slug: product?.slug || null
  };
}

router.get('/status', requireAuth, ah(async (req, res) => {
  const plan = req.user.role === 'customer' ? await activePlanFor(req.user.id) : null;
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
}));

// Start a Stripe Checkout subscription for a plan.
router.post('/checkout', requireCustomer, ah(async (req, res) => {
  if (!stripeConfigured()) {
    return res.status(503).json({ error: 'Card payments are not available right now. Please contact support.' });
  }
  const { planSlug } = req.body || {};
  const product = await one('products', { slug: planSlug || '', active: 1, visible: 1 });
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
  await audit(req.user, 'billing.checkout_started', 'subscription', product.id, `${product.slug} via Stripe`, req.ip);
  res.json({ url: session.url, sessionId: session.id });
}));

// Confirm a plan checkout when the customer returns from Stripe.
router.post('/checkout/:sessionId/confirm', requireCustomer, ah(async (req, res) => {
  const session = await retrieveCheckoutSession(req.params.sessionId);
  if (Number(session.metadata?.userId) !== req.user.id) return res.status(403).json({ error: 'This payment belongs to another account.' });
  const sub = await fulfilPlanCheckout(session);
  res.json({ ok: true, active: !!sub, status: session.payment_status || session.status });
}));

// Start a Stripe Checkout payment for a premium due on a policy.
router.post('/premium-checkout', requireCustomer, ah(async (req, res) => {
  if (!stripeConfigured()) {
    return res.status(503).json({ error: 'Card payments are not available right now. Please contact support.' });
  }
  const { policyId } = req.body || {};
  const policy = await one('policies', { id: Number(policyId), customer_id: req.user.id });
  if (!policy) return res.status(400).json({ error: 'Choose one of your policies.' });
  const product = policy.product_id ? await one('products', { id: policy.product_id }) : null;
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
        product_data: { name: `Premium payment — ${product?.name || 'Policy'} ${policy.policy_number}` }
      }
    }],
    metadata: { kind: 'premium', userId: String(req.user.id), policyId: String(policy.id) },
    success_url: `${COMPANY.siteUrl}/portal/payments?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${COMPANY.siteUrl}/portal/payments?canceled=1`
  });
  await audit(req.user, 'payment.checkout_started', 'policy', policy.id, `${policy.policy_number} via Stripe`, req.ip);
  res.json({ url: session.url, sessionId: session.id });
}));

// Confirm a premium checkout when the customer returns from Stripe.
router.post('/premium-confirm', requireCustomer, ah(async (req, res) => {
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
}));

// Create (or return) the policy, subscription, payment and schedule for a paid plan checkout.
export async function fulfilPlanCheckout(session) {
  if (session.mode !== 'subscription') return null;
  const paid = session.status === 'complete' && ['paid', 'no_payment_required'].includes(session.payment_status);
  if (!paid) return null;
  const existing = await one('subscriptions', { stripe_checkout_session_id: session.id });
  if (existing) return existing;
  const userId = Number(session.metadata?.userId);
  const productId = Number(session.metadata?.productId);
  const [user, product] = await Promise.all([
    one('users', { id: userId }),
    one('products', { id: productId })
  ]);
  if (!user || !product) return null;

  const premium = Number(product.sample_premium) || 0;
  const coverage = Number(product.sample_coverage) || 0;
  const policyNumber = REF('VCH-POL');
  const today = new Date().toISOString().slice(0, 10);
  const app = await add('applications', {
    reference: REF('VCH-APP'), customer_id: userId, product_id: product.id, coverage_amount: coverage,
    status: 'approved', decision_source: 'stripe_checkout', submitted_at: nowIso()
  });
  const policy = await add('policies', {
    policy_number: policyNumber, customer_id: userId, product_id: product.id, coverage_amount: coverage,
    premium_amount: premium, payment_frequency: 'monthly', status: 'active', effective_date: today,
    provider: `${product.name} Plan — Vital Care Health`
  });
  await add('billing_schedules', {
    policy_id: policy.id, customer_id: userId, frequency: 'monthly', amount: premium,
    next_payment_date: addMonths(today, 1), autopay: 1, status: 'active'
  });
  const subscription = await add('subscriptions', {
    customer_id: userId, product_id: product.id, policy_id: policy.id,
    stripe_checkout_session_id: session.id,
    stripe_customer_id: typeof session.customer === 'string' ? session.customer : session.customer?.id || null,
    stripe_subscription_id: typeof session.subscription === 'string' ? session.subscription : session.subscription?.id || null,
    status: 'active'
  });
  await add('payments', {
    reference: REF('VCH-PAY'), customer_id: userId, policy_id: policy.id, amount: premium, status: 'succeeded',
    method_type: 'card', method_label: 'Card (Stripe)', description: `First monthly premium — ${product.name} plan`,
    due_date: today, paid_at: nowIso(), simulated: 0, stripe_session_id: session.id
  });
  await notify(userId, 'payments', 'Plan activated', `Your ${product.name} plan is active. Policy ${policyNumber}.`, '/portal/dashboard');
  await notify(userId, 'policy', `Policy ${policyNumber} issued`, `Your ${product.name} plan is now active with ${coverage.toLocaleString('en-US')} USD coverage.`, `/portal/policies/${policy.id}`);
  await audit(user, 'subscription.activated', 'subscription', policy.id, `${product.slug} paid via Stripe`, '');
  sendEmail({
    to: user.email,
    subject: `Your ${product.name} plan is active — Vital Care Health`,
    body: `Hello ${user.first_name},\n\nThank you for your payment. Your ${product.name} plan is now active.\n\nPolicy number: ${policyNumber}\nCoverage amount: $${coverage.toLocaleString('en-US')}\nMonthly premium: $${premium.toFixed(2)}\n\nYou can manage your coverage from your customer portal: ${COMPANY.siteUrl}/portal/dashboard\n\nVital Care Health\n${COMPANY.email} · ${COMPANY.phone}`
  });
  return subscription;
}

// Record a paid premium checkout (one-time payment) against a policy.
export async function fulfilPremium(session) {
  if (session.mode !== 'payment') return null;
  if (session.payment_status !== 'paid') return null;
  const existing = await one('payments', { stripe_session_id: session.id });
  if (existing) return existing;
  const userId = Number(session.metadata?.userId);
  const policyId = Number(session.metadata?.policyId);
  const [policy, user] = await Promise.all([
    one('policies', { id: policyId, customer_id: userId }),
    one('users', { id: userId })
  ]);
  if (!policy || !user) return null;
  const amount = (Number(session.amount_total) || Number(policy.premium_amount) * 100) / 100;
  const today = new Date().toISOString().slice(0, 10);
  const payment = await add('payments', {
    reference: REF('VCH-PAY'), customer_id: userId, policy_id: policy.id, amount, status: 'succeeded',
    method_type: 'card', method_label: 'Card (Stripe)', description: `Premium payment — ${policy.policy_number}`,
    due_date: today, paid_at: nowIso(), simulated: 0, stripe_session_id: session.id
  });
  const schedule = await one('billing_schedules', { policy_id: policy.id });
  if (schedule) {
    const freq = schedule.frequency === 'annual' ? 12 : schedule.frequency === 'quarterly' ? 3 : 1;
    await upd('billing_schedules', { id: schedule.id }, { next_payment_date: addMonths(schedule.next_payment_date, freq) });
  }
  if (policy.status === 'grace_period') {
    await upd('policies', { id: policy.id }, { status: 'active' });
  }
  await notify(userId, 'payments', 'Payment received', `We received $${amount.toFixed(2)} for policy ${policy.policy_number}. Reference ${payment.reference}.`, '/portal/payment-history');
  await audit(user, 'payment.succeeded', 'payment', payment.id, `${payment.reference} via Stripe`, '');
  sendEmail({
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
      const sub = await one('subscriptions', { stripe_subscription_id: obj.id });
      if (sub) {
        await upd('subscriptions', { id: sub.id }, { status, current_period_end: periodEnd });
        if (status === 'canceled') {
          await upd('policies', { id: sub.policy_id }, { status: 'cancelled' });
          await notify(sub.customer_id, 'payments', 'Plan cancelled', 'Your monthly plan has been cancelled. Contact support if this was not expected.', '/portal/support');
        }
      }
    } else if (event.type === 'invoice.payment_failed') {
      const sub = await one('subscriptions', { stripe_subscription_id: obj.subscription });
      if (sub) {
        await upd('subscriptions', { id: sub.id }, { status: 'past_due' });
        await notify(sub.customer_id, 'payments', 'Monthly payment failed', 'Your monthly premium payment did not go through. Please pay from the Payments page to keep your coverage active.', '/portal/payments');
      }
    }
    await add('webhook_events', { provider: 'stripe', event_type: event.type || 'unknown', payload: check.payload.slice(0, 4000), status: 'processed', simulated: 0 });
    res.json({ received: true });
  } catch (err) {
    console.error('[stripe webhook] handler error:', err?.message);
    try {
      await add('webhook_events', { provider: 'stripe', event_type: event.type || 'unknown', payload: check.payload.slice(0, 4000), status: 'error', simulated: 0 });
    } catch { /* ignore */ }
    res.status(500).json({ error: 'Webhook processing failed.' });
  }
}
