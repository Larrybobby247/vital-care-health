import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { db, audit, notify, setSetting, getSetting, REF } from '../db.js';
import { sendEmail } from '../mailer.js';
import { COMPANY } from '../config.js';
import {
  signSession, setSessionCookie, clearSessionCookie, currentUser,
  requireAuth, publicUser, COOKIE
} from '../auth.js';

const router = Router();
const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const hashCode = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');
const CODE_TTL_MINUTES = 15;

async function issueVerificationCode(user) {
  const code = crypto.randomInt(0, 1000000).toString().padStart(6, '0');
  const expires = new Date(Date.now() + CODE_TTL_MINUTES * 60 * 1000).toISOString();
  db.prepare('UPDATE users SET verify_code_hash = ?, verify_code_expires = ?, verify_attempts = 0, updated_at = datetime(\'now\') WHERE id = ?')
    .run(hashCode(code), expires, user.id);
  const sent = await sendEmail({
    to: user.email,
    subject: `${code} is your Vital Care Health verification code`,
    body: `Hello ${user.first_name},\n\nYour verification code is: ${code}\n\nEnter this code to verify your email address. It expires in ${CODE_TTL_MINUTES} minutes.\n\nIf you did not create this account, you can ignore this email.\n\nVital Care Health\n${COMPANY.email} · ${COMPANY.phone}`
  });
  return { code, sent };
}

function strong(pw = '') {
  return pw.length >= 10 && /[a-z]/.test(pw) && /[A-Z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw);
}

function startSession(req, res, user) {
  const sid = crypto.randomUUID();
  db.prepare('INSERT INTO sessions (id, user_id, user_agent, ip) VALUES (?,?,?,?)')
    .run(sid, user.id, req.headers['user-agent'] || 'unknown', req.ip);
  setSessionCookie(res, signSession(user, sid));
}

router.post('/register', async (req, res) => {
  const { firstName, lastName, email, phone, password, confirmPassword, acceptTerms } = req.body || {};
  if (!firstName?.trim() || !lastName?.trim()) return res.status(400).json({ error: 'Enter your first and last name.' });
  if (!emailRe.test(email || '')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!phone?.trim()) return res.status(400).json({ error: 'Enter a phone number.' });
  if (password !== confirmPassword) return res.status(400).json({ error: 'The passwords do not match.' });
  if (!strong(password)) return res.status(400).json({ error: 'Use at least 10 characters with upper case, lower case, a number and a symbol.' });
  if (!acceptTerms) return res.status(400).json({ error: 'You must accept the terms and privacy notice.' });
  const existing = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(email);
  if (existing) return res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(
    `INSERT INTO users (email, password_hash, role, first_name, last_name, phone)
     VALUES (?,?, 'customer', ?, ?, ?)`
  ).run(email.trim(), hash, firstName.trim(), lastName.trim(), phone.trim());
  const userId = Number(info.lastInsertRowid);
  db.prepare('INSERT INTO customer_profiles (user_id) VALUES (?)').run(userId);
  db.prepare('INSERT INTO consent_records (user_id, kind, version) VALUES (?,?,?)').run(userId, 'terms_and_privacy', '2026-12');
  db.prepare('INSERT INTO consent_records (user_id, kind, version) VALUES (?,?,?)').run(userId, 'electronic_communications', '2026-12');
  const inserted = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  const { code, sent } = await issueVerificationCode(inserted);
  audit({ id: userId, first_name: firstName, last_name: lastName }, 'account.registered', 'user', userId, 'Customer self-registration', req.ip);
  startSession(req, res, inserted);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  res.status(201).json({
    user: publicUser(user),
    verification: {
      required: true,
      email: user.email,
      emailSent: sent.delivered !== false,
      devCode: process.env.NODE_ENV === 'production' ? undefined : code
    }
  });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?) AND deleted_at IS NULL').get(email || '');
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  if (user.status !== 'active') return res.status(403).json({ error: 'This account is not active. Contact support for help.' });
  startSession(req, res, user);
  audit(user, 'account.login', 'user', user.id, `Role ${user.role}`, req.ip);
  res.json({ user: publicUser(user) });
});

router.post('/logout', (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
      db.prepare('UPDATE sessions SET revoked = 1 WHERE id = ?').run(payload.sid);
    } catch { /* ignore */ }
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.json({ user: null });
  const profile = db.prepare('SELECT * FROM customer_profiles WHERE user_id = ?').get(user.id);
  res.json({ user: publicUser(user), profile: profile || null });
});

router.post('/verify-code', async (req, res) => {
  const { email, code } = req.body || {};
  let user = currentUser(req);
  if (email) {
    const byEmail = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?) AND deleted_at IS NULL').get(String(email));
    if (user && byEmail && user.id !== byEmail.id) user = byEmail;
    else if (!user) user = byEmail;
  }
  if (!user) return res.status(400).json({ error: 'Enter the email address and code from your verification message.' });
  if (user.email_verified) return res.json({ ok: true, message: 'Your email address is already verified.', user: publicUser(user) });
  if (!/^\d{6}$/.test(String(code || '').trim())) return res.status(400).json({ error: 'Enter the 6-digit code from your email.' });
  if (!user.verify_code_hash || !user.verify_code_expires || new Date(user.verify_code_expires) < new Date()) {
    return res.status(400).json({ error: 'This code has expired. Request a new code.' });
  }
  if ((user.verify_attempts || 0) >= 6) return res.status(429).json({ error: 'Too many incorrect attempts. Request a new code.' });
  if (hashCode(String(code).trim()) !== user.verify_code_hash) {
    db.prepare('UPDATE users SET verify_attempts = verify_attempts + 1 WHERE id = ?').run(user.id);
    return res.status(400).json({ error: 'That code is not correct. Check the code and try again.' });
  }
  db.prepare("UPDATE users SET email_verified = 1, verify_code_hash = NULL, verify_code_expires = NULL, verify_token = NULL, verify_attempts = 0, updated_at = datetime('now') WHERE id = ?").run(user.id);
  notify(user.id, 'security', 'Email verified', 'Your email address is now verified.', '/portal/settings');
  audit(user, 'account.email_verified', 'user', user.id, '', req.ip);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  res.json({ ok: true, message: 'Your email address is verified.', user: publicUser(updated) });
});

router.post('/verify-email', (req, res) => {
  const { token } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE verify_token = ?').get(token || '');
  if (!user) return res.status(400).json({ error: 'This verification link is not valid or has already been used.' });
  db.prepare("UPDATE users SET email_verified = 1, verify_token = NULL, verify_code_hash = NULL, verify_code_expires = NULL, updated_at = datetime('now') WHERE id = ?").run(user.id);
  notify(user.id, 'security', 'Email verified', 'Your email address is now verified.', '/portal/settings');
  audit(user, 'account.email_verified', 'user', user.id, '', req.ip);
  res.json({ ok: true, message: 'Your email address is verified. You can now use your account.' });
});

router.post('/resend-code', requireAuth, async (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true, message: 'Your email is already verified.' });
  const { code, sent } = await issueVerificationCode(req.user);
  res.json({
    ok: true,
    message: sent.delivered === false ? 'We could not send the email right now. Please try again shortly.' : 'A new verification code is on its way to your email.',
    emailSent: sent.delivered !== false,
    devCode: process.env.NODE_ENV === 'production' ? undefined : code
  });
});

router.post('/resend-verification', requireAuth, async (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true, message: 'Your email is already verified.' });
  const { code, sent } = await issueVerificationCode(req.user);
  res.json({
    ok: true,
    message: sent.delivered === false ? 'We could not send the email right now. Please try again shortly.' : 'A new verification code is on its way to your email.',
    emailSent: sent.delivered !== false,
    devCode: process.env.NODE_ENV === 'production' ? undefined : code
  });
});

router.post('/forgot-password', async (req, res) => {
  const { email } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE lower(email) = lower(?)').get(email || '');
  const generic = { ok: true, message: 'If an account uses that email, a password reset link has been sent.' };
  if (!user) return res.json(generic);
  const token = crypto.randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  db.prepare('UPDATE users SET reset_token = ?, reset_expires = ? WHERE id = ?').run(token, expires, user.id);
  const link = `${COMPANY.siteUrl}/reset-password?token=${token}`;
  const sent = await sendEmail({
    to: user.email,
    subject: 'Reset your Vital Care Health password',
    body: `Hello ${user.first_name},\n\nUse this link to set a new password: ${link}\n\nThe link expires in 1 hour. If you did not ask for a password reset, you can ignore this email.\n\nVital Care Health\n${COMPANY.email} · ${COMPANY.phone}`
  });
  res.json({
    ...generic,
    emailSent: sent.delivered !== false,
    devLink: process.env.NODE_ENV === 'production' ? undefined : link
  });
});

router.post('/reset-password', (req, res) => {
  const { token, password } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE reset_token = ?').get(token || '');
  if (!user || !user.reset_expires || new Date(user.reset_expires) < new Date()) {
    return res.status(400).json({ error: 'This reset link is not valid or has expired. Request a new one.' });
  }
  if (!strong(password)) return res.status(400).json({ error: 'Use at least 10 characters with upper case, lower case, a number and a symbol.' });
  db.prepare('UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires = NULL WHERE id = ?')
    .run(bcrypt.hashSync(password, 10), user.id);
  db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(user.id);
  audit(user, 'account.password_reset', 'user', user.id, 'Password reset with emailed token', req.ip);
  res.json({ ok: true, message: 'Your password is changed. Sign in with the new password.' });
});

router.post('/change-password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!bcrypt.compareSync(currentPassword || '', req.user.password_hash)) return res.status(400).json({ error: 'Your current password is not correct.' });
  if (!strong(newPassword)) return res.status(400).json({ error: 'Use at least 10 characters with upper case, lower case, a number and a symbol.' });
  db.prepare('UPDATE users SET password_hash = ?, updated_at = datetime(\'now\') WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.user.id);
  db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id != ?').run(req.user.id, req.sessionId || '');
  audit(req.user, 'account.password_changed', 'user', req.user.id, '', req.ip);
  notify(req.user.id, 'security', 'Password changed', 'Your password was changed. If this was not you, contact support now.', '/portal/security');
  res.json({ ok: true, message: 'Your password is updated.' });
});

router.patch('/profile', requireAuth, (req, res) => {
  if (req.user.role !== 'customer') return res.status(403).json({ error: 'Customer profile only.' });
  const { firstName, lastName, phone, dateOfBirth, address, city, state, zip } = req.body || {};
  if (!firstName?.trim() || !lastName?.trim()) return res.status(400).json({ error: 'First and last name are required.' });
  db.prepare('UPDATE users SET first_name = ?, last_name = ?, phone = ?, updated_at = datetime(\'now\') WHERE id = ?')
    .run(firstName.trim(), lastName.trim(), phone || null, req.user.id);
  const existing = db.prepare('SELECT * FROM customer_profiles WHERE user_id = ?').get(req.user.id);
  const complete = [firstName, lastName, phone, dateOfBirth, address, city, state, zip].filter((v) => v && String(v).trim()).length >= 7 ? 1 : 0;
  if (existing) {
    db.prepare('UPDATE customer_profiles SET date_of_birth = ?, address = ?, city = ?, state = ?, zip = ?, profile_complete = ? WHERE user_id = ?')
      .run(dateOfBirth || null, address || null, city || null, state || null, zip || null, complete, req.user.id);
  } else {
    db.prepare('INSERT INTO customer_profiles (user_id, date_of_birth, address, city, state, zip, profile_complete) VALUES (?,?,?,?,?,?,?)')
      .run(req.user.id, dateOfBirth || null, address || null, city || null, state || null, zip || null, complete);
  }
  audit(req.user, 'profile.updated', 'user', req.user.id, '', req.ip);
  res.json({ ok: true, message: 'Your profile is saved.' });
});

router.post('/change-email', requireAuth, async (req, res) => {
  const { email, password } = req.body || {};
  if (!emailRe.test(email || '')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!bcrypt.compareSync(password || '', req.user.password_hash)) return res.status(400).json({ error: 'Your password is not correct.' });
  const dup = db.prepare('SELECT id FROM users WHERE lower(email) = lower(?) AND id != ?').get(email, req.user.id);
  if (dup) return res.status(409).json({ error: 'That email is already used by another account.' });
  db.prepare('UPDATE users SET email = ?, email_verified = 0, verify_token = NULL WHERE id = ?').run(email, req.user.id);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  const { code, sent } = await issueVerificationCode(updated);
  audit(req.user, 'account.email_change_requested', 'user', req.user.id, 'Verification required', req.ip);
  res.json({
    ok: true,
    message: sent.delivered === false ? 'Your email was updated, but we could not send the code. Use Resend verification in Security.' : 'Check the new address for your 6-digit verification code.',
    emailSent: sent.delivered !== false,
    devCode: process.env.NODE_ENV === 'production' ? undefined : code
  });
});

router.get('/sessions', requireAuth, (req, res) => {
  const rows = db.prepare("SELECT id, user_agent, ip, created_at, last_seen FROM sessions WHERE user_id = ? AND revoked = 0 ORDER BY last_seen DESC").all(req.user.id);
  res.json({ sessions: rows });
});

router.post('/sessions/revoke-others', requireAuth, (req, res) => {
  const { sessionId } = req.body || {};
  if (sessionId) db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ? AND id != ?').run(req.user.id, sessionId);
  else db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(req.user.id);
  audit(req.user, 'account.sessions_revoked', 'user', req.user.id, sessionId ? 'Other sessions' : 'All sessions', req.ip);
  res.json({ ok: true, message: 'Sessions signed out.' });
});

router.get('/activity', requireAuth, (req, res) => {
  const rows = db.prepare('SELECT * FROM audit_logs WHERE actor_id = ? ORDER BY id DESC LIMIT 20').all(req.user.id);
  res.json({ activity: rows });
});

router.get('/security', requireAuth, (req, res) => {
  const mfa = getSetting(`mfa:${req.user.id}`, 'false') === 'true';
  res.json({
    mfaEnabled: mfa,
    mfaIntegration: 'not_enabled',
    sessions: db.prepare("SELECT id, user_agent, ip, created_at, last_seen FROM sessions WHERE user_id = ? AND revoked = 0 ORDER BY last_seen DESC").all(req.user.id)
  });
});

router.post('/mfa', requireAuth, (req, res) => {
  const enable = !!req.body?.enabled;
  setSetting(`mfa:${req.user.id}`, enable ? 'true' : 'false');
  audit(req.user, enable ? 'security.mfa_requested' : 'security.mfa_disabled', 'user', req.user.id, 'Multi-factor sign-in is not enabled', req.ip);
  res.json({
    ok: true,
    mfaEnabled: enable,
    message: enable
      ? 'Your preference is saved. A multi-factor provider must be configured to activate codes.'
      : 'Multi-factor authentication preference is off.'
  });
});

router.post('/close-request', requireAuth, (req, res) => {
  const { reason } = req.body || {};
  const ref = REF('VCH-CLOSE');
  db.prepare('INSERT INTO support_tickets (reference, customer_id, category, subject, status, priority) VALUES (?,?,?,?,?,?)')
    .run(ref, req.user.id, 'Account access', 'Account closure request', 'open', 'high');
  db.prepare('INSERT INTO ticket_messages (ticket_id, author_id, author_name, is_staff, body) VALUES ((SELECT id FROM support_tickets WHERE reference = ?), ?, ?, 0, ?)')
    .run(ref, req.user.id, `${req.user.first_name} ${req.user.last_name}`, reason || 'Customer requested account closure.');
  audit(req.user, 'account.closure_requested', 'user', req.user.id, ref, req.ip);
  res.json({ ok: true, reference: ref, message: 'Your request is logged. Support will contact you before any account is closed.' });
});

export default router;
