import jwt from 'jsonwebtoken';
import { one, upd, hasActivePlan, nowIso } from './db.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-change-me';
export const COOKIE = 'vc_session';

export const ROLE_PERMISSIONS = {
  super_admin: ['*'],
  administrator: [
    'customers.read', 'customers.write', 'applications.read', 'applications.write',
    'policies.read', 'policies.write', 'payments.read', 'payments.write', 'claims.read',
    'claims.write', 'beneficiaries.read', 'beneficiaries.write', 'products.read',
    'products.write', 'staff.read', 'support.read', 'support.write', 'documents.read',
    'documents.write', 'content.read', 'content.write', 'reports.read', 'audit.read',
    'settings.read'
  ],
  insurance_agent: [
    'customers.read', 'applications.read', 'applications.write', 'policies.read',
    'quotes.read', 'reports.read', 'support.read'
  ],
  claims_officer: [
    'customers.read', 'policies.read', 'claims.read', 'claims.write',
    'documents.read', 'documents.write', 'beneficiaries.read', 'support.read'
  ],
  finance_officer: [
    'customers.read', 'policies.read', 'payments.read', 'payments.write',
    'reports.read', 'support.read'
  ],
  customer_support: [
    'customers.read', 'support.read', 'support.write', 'policies.read',
    'payments.read', 'documents.read'
  ],
  content_manager: ['content.read', 'content.write', 'products.read'],
  customer: ['portal.self']
};

export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  administrator: 'Administrator',
  insurance_agent: 'Insurance Agent',
  claims_officer: 'Claims Officer',
  finance_officer: 'Finance Officer',
  customer_support: 'Customer Support',
  content_manager: 'Content Manager',
  customer: 'Customer'
};

export function permissionsFor(role) {
  return ROLE_PERMISSIONS[role] || [];
}

export function can(user, permission) {
  if (!user) return false;
  const perms = permissionsFor(user.role);
  return perms.includes('*') || perms.includes(permission);
}

export function signSession(user, sessionId) {
  return jwt.sign({ sub: user.id, role: user.role, sid: sessionId }, SECRET, { expiresIn: '7d' });
}

export function setSessionCookie(res, token) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE);
}

export async function currentUser(req) {
  const token = req.cookies?.[COOKIE] || (req.headers.authorization || '').replace('Bearer ', '');
  if (!token) return null;
  try {
    const payload = jwt.verify(token, SECRET);
    const session = await one('sessions', { id: payload.sid, revoked: 0 });
    if (!session) return null;
    const user = await one('users', { id: payload.sub, deleted_at: null });
    if (!user || user.status !== 'active') return null;
    await upd('sessions', { id: payload.sid }, { last_seen: nowIso() });
    user._sessionId = payload.sid;
    return user;
  } catch {
    return null;
  }
}

export async function requireAuth(req, res, next) {
  try {
    const user = await currentUser(req);
    if (!user) return res.status(401).json({ error: 'You need to sign in to continue.' });
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireCustomer(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'customer') return res.status(403).json({ error: 'Customer access only.' });
    next();
  });
}

export function requirePermission(permission) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (req.user.role === 'customer') return res.status(403).json({ error: 'Staff access only.' });
      if (!can(req.user, permission)) return res.status(403).json({ error: 'Your role does not allow this action.' });
      next();
    });
  };
}

export async function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id, email: u.email, role: u.role, roleLabel: ROLE_LABELS[u.role] || u.role,
    firstName: u.first_name, lastName: u.last_name, phone: u.phone,
    emailVerified: !!u.email_verified,
    hasActivePlan: u.role === 'customer' ? await hasActivePlan(u.id) : true,
    permissions: permissionsFor(u.role)
  };
}
