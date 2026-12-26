import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { one, many, add, upd, updMany, inc, coll, audit, notify, setSetting, getSetting, REF, ah, nowIso } from '../db.js';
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
  await upd('users', { id: user.id }, { verify_code_hash: hashCode(code), verify_code_expires: expires, verify_attempts: 0 });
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

async function startSession(req, res, user) {
  const sid = crypto.randomUUID();
  await add('sessions', { id: sid, user_id: user.id, user_agent: req.headers['user-agent'] || 'unknown', ip: req.ip, revoked: 0, last_seen: nowIso() });
  setSessionCookie(res, signSession(user, sid));
}

router.post('/register', ah(async (req, res) => {
  const { firstName, lastName, email, phone, password, confirmPassword, acceptTerms } = req.body || {};
  if (!firstName?.trim() || !lastName?.trim()) return res.status(400).json({ error: 'Enter your first and last name.' });
  if (!emailRe.test(email || '')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!phone?.trim()) return res.status(400).json({ error: 'Enter a phone number.' });
  if (password !== confirmPassword) return res.status(400).json({ error: 'The passwords do not match.' });
  if (!strong(password)) return res.status(400).json({ error: 'Use at least 10 characters with upper case, lower case, a number and a symbol.' });
  if (!acceptTerms) return res.status(400).json({ error: 'You must accept the terms and privacy notice.' });
  const cleanEmail = email.trim().toLowerCase();
  const existing = await one('users', { email_lower: cleanEmail });
  if (existing) return res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });

  const hash = bcrypt.hashSync(password, 10);
  const inserted = await add('users', {
    email: cleanEmail, email_lower: cleanEmail, password_hash: hash, role: 'customer',
    first_name: firstName.trim(), last_name: lastName.trim(), phone: phone.trim(),
    status: 'active', email_verified: 0
  });
  await coll('customer_profiles').updateOne(
    { user_id: inserted.id },
    { $set: { user_id: inserted.id, date_of_birth: null, address: null, city: null, state: null, zip: null, profile_complete: 0 } },
    { upsert: true }
  );
  await add('consent_records', { user_id: inserted.id, kind: 'terms_and_privacy', version: '2026-12' });
  await add('consent_records', { user_id: inserted.id, kind: 'electronic_communications', version: '2026-12' });
  const { code, sent } = await issueVerificationCode(inserted);
  await audit({ id: inserted.id, first_name: firstName, last_name: lastName }, 'account.registered', 'user', inserted.id, 'Customer self-registration', req.ip);
  await startSession(req, res, inserted);
  const user = await one('users', { id: inserted.id });
  res.status(201).json({
    user: await publicUser(user),
    verification: {
      required: true,
      email: user.email,
      emailSent: sent.delivered !== false,
      devCode: process.env.NODE_ENV === 'production' ? undefined : code
    }
  });
}));

router.post('/login', ah(async (req, res) => {
  const { email, password } = req.body || {};
  const user = await one('users', { email_lower: String(email || '').trim().toLowerCase(), deleted_at: null });
  if (!user || !bcrypt.compareSync(password || '', user.password_hash)) {
    return res.status(401).json({ error: 'Email or password is incorrect.' });
  }
  if (user.status !== 'active') return res.status(403).json({ error: 'This account is not active. Contact support for help.' });
  await startSession(req, res, user);
  await audit(user, 'account.login', 'user', user.id, `Role ${user.role}`, req.ip);
  res.json({ user: await publicUser(user) });
}));

router.post('/logout', ah(async (req, res) => {
  const token = req.cookies?.[COOKIE];
  if (token) {
    try {
      const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
      await upd('sessions', { id: payload.sid }, { revoked: 1 });
    } catch { /* ignore */ }
  }
  clearSessionCookie(res);
  res.json({ ok: true });
}));

router.get('/me', ah(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.json({ user: null });
  const profile = await one('customer_profiles', { user_id: user.id });
  res.json({ user: await publicUser(user), profile: profile || null });
}));

router.post('/verify-code', ah(async (req, res) => {
  const { email, code } = req.body || {};
  let user = await currentUser(req);
  if (email) {
    const byEmail = await one('users', { email_lower: String(email).trim().toLowerCase(), deleted_at: null });
    if (user && byEmail && user.id !== byEmail.id) user = byEmail;
    else if (!user) user = byEmail;
  }
  if (!user) return res.status(400).json({ error: 'Enter the email address and code from your verification message.' });
  if (user.email_verified) return res.json({ ok: true, message: 'Your email address is already verified.', user: await publicUser(user) });
  if (!/^\d{6}$/.test(String(code || '').trim())) return res.status(400).json({ error: 'Enter the 6-digit code from your email.' });
  if (!user.verify_code_hash || !user.verify_code_expires || new Date(user.verify_code_expires) < new Date()) {
    return res.status(400).json({ error: 'This code has expired. Request a new code.' });
  }
  if ((user.verify_attempts || 0) >= 6) return res.status(429).json({ error: 'Too many incorrect attempts. Request a new code.' });
  if (hashCode(String(code).trim()) !== user.verify_code_hash) {
    await inc('users', { id: user.id }, { verify_attempts: 1 });
    return res.status(400).json({ error: 'That code is not correct. Check the code and try again.' });
  }
  await upd('users', { id: user.id }, {
    email_verified: 1, verify_code_hash: null, verify_code_expires: null, verify_token: null, verify_attempts: 0
  });
  await notify(user.id, 'security', 'Email verified', 'Your email address is now verified.', '/portal/settings');
  await audit(user, 'account.email_verified', 'user', user.id, '', req.ip);
  const updated = await one('users', { id: user.id });
  res.json({ ok: true, message: 'Your email address is verified.', user: await publicUser(updated) });
}));

router.post('/verify-email', ah(async (req, res) => {
  const { token } = req.body || {};
  const user = await one('users', { verify_token: token || '' });
  if (!user) return res.status(400).json({ error: 'This verification link is not valid or has already been used.' });
  await upd('users', { id: user.id }, { email_verified: 1, verify_token: null, verify_code_hash: null, verify_code_expires: null });
  await notify(user.id, 'security', 'Email verified', 'Your email address is now verified.', '/portal/settings');
  await audit(user, 'account.email_verified', 'user', user.id, '', req.ip);
  res.json({ ok: true, message: 'Your email address is verified. You can now use your account.' });
}));

router.post('/resend-code', requireAuth, ah(async (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true, message: 'Your email is already verified.' });
  const { code, sent } = await issueVerificationCode(req.user);
  res.json({
    ok: true,
    message: sent.delivered === false ? 'We could not send the email right now. Please try again shortly.' : 'A new verification code is on its way to your email.',
    emailSent: sent.delivered !== false,
    devCode: process.env.NODE_ENV === 'production' ? undefined : code
  });
}));

router.post('/resend-verification', requireAuth, ah(async (req, res) => {
  if (req.user.email_verified) return res.json({ ok: true, message: 'Your email is already verified.' });
  const { code, sent } = await issueVerificationCode(req.user);
  res.json({
    ok: true,
    message: sent.delivered === false ? 'We could not send the email right now. Please try again shortly.' : 'A new verification code is on its way to your email.',
    emailSent: sent.delivered !== false,
    devCode: process.env.NODE_ENV === 'production' ? undefined : code
  });
}));

router.post('/forgot-password', ah(async (req, res) => {
  const { email } = req.body || {};
  const user = await one('users', { email_lower: String(email || '').trim().toLowerCase() });
  const generic = { ok: true, message: 'If an account uses that email, a password reset link has been sent.' };
  if (!user) return res.json(generic);
  const token = crypto.randomBytes(24).toString('hex');
  const expires = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await upd('users', { id: user.id }, { reset_token: token, reset_expires: expires });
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
}));

router.post('/reset-password', ah(async (req, res) => {
  const { token, password } = req.body || {};
  const user = await one('users', { reset_token: token || '' });
  if (!user || !user.reset_expires || new Date(user.reset_expires) < new Date()) {
    return res.status(400).json({ error: 'This reset link is not valid or has expired. Request a new one.' });
  }
  if (!strong(password)) return res.status(400).json({ error: 'Use at least 10 characters with upper case, lower case, a number and a symbol.' });
  await upd('users', { id: user.id }, { password_hash: bcrypt.hashSync(password, 10), reset_token: null, reset_expires: null });
  await updMany('sessions', { user_id: user.id }, { revoked: 1 });
  await audit(user, 'account.password_reset', 'user', user.id, 'Password reset with emailed token', req.ip);
  res.json({ ok: true, message: 'Your password is changed. Sign in with the new password.' });
}));

router.post('/change-password', requireAuth, ah(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!bcrypt.compareSync(currentPassword || '', req.user.password_hash)) return res.status(400).json({ error: 'Your current password is not correct.' });
  if (!strong(newPassword)) return res.status(400).json({ error: 'Use at least 10 characters with upper case, lower case, a number and a symbol.' });
  await upd('users', { id: req.user.id }, { password_hash: bcrypt.hashSync(newPassword, 10) });
  await coll('sessions').updateMany({ user_id: req.user.id, id: { $ne: req.user._sessionId || '' } }, { $set: { revoked: 1 } });
  await audit(req.user, 'account.password_changed', 'user', req.user.id, '', req.ip);
  await notify(req.user.id, 'security', 'Password changed', 'Your password was changed. If this was not you, contact support now.', '/portal/security');
  res.json({ ok: true, message: 'Your password is updated.' });
}));

router.patch('/profile', requireAuth, ah(async (req, res) => {
  if (req.user.role !== 'customer') return res.status(403).json({ error: 'Customer profile only.' });
  const { firstName, lastName, phone, dateOfBirth, address, city, state, zip } = req.body || {};
  if (!firstName?.trim() || !lastName?.trim()) return res.status(400).json({ error: 'First and last name are required.' });
  await upd('users', { id: req.user.id }, { first_name: firstName.trim(), last_name: lastName.trim(), phone: phone || null });
  const complete = [firstName, lastName, phone, dateOfBirth, address, city, state, zip].filter((v) => v && String(v).trim()).length >= 7 ? 1 : 0;
  await coll('customer_profiles').updateOne(
    { user_id: req.user.id },
    { $set: { user_id: req.user.id, date_of_birth: dateOfBirth || null, address: address || null, city: city || null, state: state || null, zip: zip || null, profile_complete: complete } },
    { upsert: true }
  );
  await audit(req.user, 'profile.updated', 'user', req.user.id, '', req.ip);
  res.json({ ok: true, message: 'Your profile is saved.' });
}));

router.post('/change-email', requireAuth, ah(async (req, res) => {
  const { email, password } = req.body || {};
  if (!emailRe.test(email || '')) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (!bcrypt.compareSync(password || '', req.user.password_hash)) return res.status(400).json({ error: 'Your password is not correct.' });
  const cleanEmail = email.trim().toLowerCase();
  const dup = await one('users', { email_lower: cleanEmail, id: { $ne: req.user.id } });
  if (dup) return res.status(409).json({ error: 'That email is already used by another account.' });
  await upd('users', { id: req.user.id }, { email: cleanEmail, email_lower: cleanEmail, email_verified: 0, verify_token: null });
  const updated = await one('users', { id: req.user.id });
  const { code, sent } = await issueVerificationCode(updated);
  await audit(req.user, 'account.email_change_requested', 'user', req.user.id, 'Verification required', req.ip);
  res.json({
    ok: true,
    message: sent.delivered === false ? 'Your email was updated, but we could not send the code. Use Resend verification in Security.' : 'Check the new address for your 6-digit verification code.',
    emailSent: sent.delivered !== false,
    devCode: process.env.NODE_ENV === 'production' ? undefined : code
  });
}));

router.get('/sessions', requireAuth, ah(async (req, res) => {
  const rows = await many('sessions', { user_id: req.user.id, revoked: 0 }, { sort: { last_seen: -1 }, projection: { id: 1, user_agent: 1, ip: 1, created_at: 1, last_seen: 1 } });
  res.json({ sessions: rows });
}));

router.post('/sessions/revoke-others', requireAuth, ah(async (req, res) => {
  const { sessionId } = req.body || {};
  if (sessionId) await coll('sessions').updateMany({ user_id: req.user.id, id: { $ne: sessionId } }, { $set: { revoked: 1 } });
  else await updMany('sessions', { user_id: req.user.id }, { revoked: 1 });
  await audit(req.user, 'account.sessions_revoked', 'user', req.user.id, sessionId ? 'Other sessions' : 'All sessions', req.ip);
  res.json({ ok: true, message: 'Sessions signed out.' });
}));

router.get('/activity', requireAuth, ah(async (req, res) => {
  const rows = await many('audit_logs', { actor_id: req.user.id }, { sort: { id: -1 }, limit: 20 });
  res.json({ activity: rows });
}));

router.get('/security', requireAuth, ah(async (req, res) => {
  const mfa = (await getSetting(`mfa:${req.user.id}`, 'false')) === 'true';
  res.json({
    mfaEnabled: mfa,
    mfaIntegration: 'not_enabled',
    sessions: await many('sessions', { user_id: req.user.id, revoked: 0 }, { sort: { last_seen: -1 }, projection: { id: 1, user_agent: 1, ip: 1, created_at: 1, last_seen: 1 } })
  });
}));

router.post('/mfa', requireAuth, ah(async (req, res) => {
  const enable = !!req.body?.enabled;
  await setSetting(`mfa:${req.user.id}`, enable ? 'true' : 'false');
  await audit(req.user, enable ? 'security.mfa_requested' : 'security.mfa_disabled', 'user', req.user.id, 'Multi-factor sign-in is not enabled', req.ip);
  res.json({
    ok: true,
    mfaEnabled: enable,
    message: enable
      ? 'Your preference is saved. A multi-factor provider must be configured to activate codes.'
      : 'Multi-factor authentication preference is off.'
  });
}));

router.post('/close-request', requireAuth, ah(async (req, res) => {
  const { reason } = req.body || {};
  const ref = REF('VCH-CLOSE');
  const ticket = await add('support_tickets', {
    reference: ref, customer_id: req.user.id, category: 'Account access', subject: 'Account closure request',
    status: 'open', priority: 'high'
  });
  await add('ticket_messages', {
    ticket_id: ticket.id, author_id: req.user.id, author_name: `${req.user.first_name} ${req.user.last_name}`,
    is_staff: 0, body: reason || 'Customer requested account closure.'
  });
  await audit(req.user, 'account.closure_requested', 'user', req.user.id, ref, req.ip);
  res.json({ ok: true, reference: ref, message: 'Your request is logged. Support will contact you before any account is closed.' });
}));

export default router;
