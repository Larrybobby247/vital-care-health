import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMPANY, emailFrom } from './config.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outboxDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(outboxDir)) fs.mkdirSync(outboxDir, { recursive: true });
const OUTBOX = path.join(outboxDir, 'outbox.log');

export const emailConfigured = () => !!process.env.RESEND_API_KEY;

function logOutbox(entry) {
  try { fs.appendFileSync(OUTBOX, JSON.stringify(entry) + '\n'); } catch { /* ignore */ }
}

function textToHtml(text = '') {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const body = esc(text).split('\n').map((line) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#1f2937">${line}</p>`).join('');
  return `<div style="background:#f4f8f5;padding:24px;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden">
      <div style="background:#002D6B;padding:18px 24px;color:#ffffff;font-size:18px;font-weight:bold">Vital Care Health</div>
      <div style="padding:24px">${body}
        <p style="margin-top:20px;font-size:12px;color:#6b7280">Vital Care Health · ${COMPANY.email} · ${COMPANY.phone}</p>
      </div>
    </div>
  </div>`;
}

/**
 * Sends email with Resend when RESEND_API_KEY is set.
 * Without a key (local development), the message is written to data/outbox.log.
 */
export async function sendEmail({ to, subject, body, html }) {
  const entry = { to, subject, body, sentAt: new Date().toISOString() };
  if (!process.env.RESEND_API_KEY) {
    logOutbox({ ...entry, provider: 'outbox' });
    console.log(`[email:outbox] to=${to} subject="${subject}"`);
    return { ...entry, provider: 'outbox', delivered: false };
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        from: emailFrom(),
        to: [to],
        reply_to: COMPANY.email,
        subject,
        text: body,
        html: html || textToHtml(body)
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      console.error(`[email:resend] send failed (${res.status}): ${data.message || 'unknown error'}`);
      logOutbox({ ...entry, provider: 'resend_failed', error: data.message || res.status });
      return { ...entry, provider: 'resend', delivered: false, error: data.message || 'Email delivery failed.' };
    }
    logOutbox({ ...entry, provider: 'resend', delivered: true, id: data.id });
    return { ...entry, provider: 'resend', delivered: true, id: data.id };
  } catch (err) {
    console.error('[email:resend] error:', err?.message);
    logOutbox({ ...entry, provider: 'resend_failed', error: err?.message });
    return { ...entry, provider: 'resend', delivered: false, error: err?.message };
  }
}

export function sendSms({ to, body }) {
  const entry = { to, body, provider: 'outbox', sentAt: new Date().toISOString() };
  logOutbox(entry);
  console.log(`[sms:outbox] to=${to}`);
  return entry;
}

export function readOutbox(limit = 25) {
  try {
    return fs.readFileSync(OUTBOX, 'utf8').trim().split('\n').filter(Boolean).slice(-limit).map((l) => JSON.parse(l)).reverse();
  } catch {
    return [];
  }
}
