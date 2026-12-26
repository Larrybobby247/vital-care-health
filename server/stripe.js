import crypto from 'node:crypto';

export const stripeConfigured = () => !!process.env.STRIPE_SECRET_KEY;

function encode(params, prefix = '', out = new URLSearchParams()) {
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const name = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((v, i) => {
        if (v && typeof v === 'object') encode(v, `${name}[${i}]`, out);
        else out.append(`${name}[${i}]`, String(v));
      });
    } else if (value && typeof value === 'object') {
      encode(value, name, out);
    } else {
      out.append(name, String(value));
    }
  }
  return out;
}

export async function stripeRequest(method, path, params = undefined) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw Object.assign(new Error('Stripe is not configured.'), { status: 503 });
  const opts = { method, headers: { Authorization: `Bearer ${key}`, 'Stripe-Version': '2024-12-18.acacia' } };
  let url = `https://api.stripe.com/v1${path}`;
  if (params && method === 'GET') {
    const qs = encode(params).toString();
    if (qs) url += `?${qs}`;
  } else if (params) {
    opts.headers['Content-Type'] = 'application/x-www-form-urlencoded';
    opts.body = encode(params).toString();
  }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || 'Stripe request failed.';
    throw Object.assign(new Error(message), { status: res.status, stripe: data?.error });
  }
  return data;
}

export const createCheckoutSession = (params) => stripeRequest('POST', '/checkout/sessions', params);
export const retrieveCheckoutSession = (id) => stripeRequest('GET', `/checkout/sessions/${encodeURIComponent(id)}`, { expand: ['subscription', 'customer'] });
export const retrieveSubscription = (id) => stripeRequest('GET', `/subscriptions/${encodeURIComponent(id)}`);

export function verifyStripeSignature(rawBody, signatureHeader) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return { ok: false, reason: 'Webhook secret is not configured.' };
  if (!signatureHeader) return { ok: false, reason: 'Missing signature.' };
  const parts = Object.fromEntries(signatureHeader.split(',').map((p) => p.split('=')));
  const timestamp = Number(parts.t);
  if (!timestamp || !parts.v1) return { ok: false, reason: 'Malformed signature.' };
  if (Math.abs(Date.now() / 1000 - timestamp) > 300) return { ok: false, reason: 'Signature timestamp is too old.' };
  const payload = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  const expected = crypto.createHmac('sha256', secret).update(`${timestamp}.${payload}`).digest('hex');
  const given = parts.v1;
  const ok = expected.length === given.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(given));
  return ok ? { ok: true, payload } : { ok: false, reason: 'Invalid signature.' };
}
