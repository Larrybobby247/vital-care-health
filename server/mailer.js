import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outboxDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(outboxDir)) fs.mkdirSync(outboxDir, { recursive: true });
const OUTBOX = path.join(outboxDir, 'outbox.log');

/**
 * Email is NOT configured with a real provider. Messages are written to
 * data/outbox.log so the flow can be tested. Replace sendEmail() with a
 * Resend/SendGrid call when credentials are supplied.
 */
export function sendEmail({ to, subject, body }) {
  const entry = {
    to, subject, body,
    provider: 'pending_configuration',
    sentAt: new Date().toISOString()
  };
  fs.appendFileSync(OUTBOX, JSON.stringify(entry) + '\n');
  console.log(`[email:demo] to=${to} subject="${subject}" (saved to data/outbox.log)`);
  return entry;
}

export function sendSms({ to, body }) {
  const entry = { to, body, provider: 'pending_configuration', sentAt: new Date().toISOString() };
  fs.appendFileSync(OUTBOX, JSON.stringify(entry) + '\n');
  console.log(`[sms:demo] to=${to} (saved to data/outbox.log)`);
  return entry;
}

export function readOutbox(limit = 25) {
  try {
    return fs.readFileSync(OUTBOX, 'utf8').trim().split('\n').filter(Boolean).slice(-limit).map((l) => JSON.parse(l)).reverse();
  } catch {
    return [];
  }
}
