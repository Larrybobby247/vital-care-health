import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

export const db = new Database(process.env.DATABASE_FILE || path.join(dataDir, 'vitalcare.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function migrate() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer',
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    phone TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    email_verified INTEGER NOT NULL DEFAULT 0,
    verify_token TEXT,
    reset_token TEXT,
    reset_expires TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    deleted_at TEXT
  );
  CREATE TABLE IF NOT EXISTS customer_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    date_of_birth TEXT, address TEXT, city TEXT, state TEXT, zip TEXT,
    profile_complete INTEGER NOT NULL DEFAULT 0,
    internal_notes TEXT
  );
  CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT
  );
  CREATE TABLE IF NOT EXISTS permissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    description TEXT
  );
  CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id INTEGER NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
  );
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    positioning TEXT,
    description TEXT,
    audience TEXT,
    coverage_min INTEGER, coverage_max INTEGER,
    sample_coverage INTEGER, sample_premium INTEGER,
    benefits TEXT DEFAULT '[]', riders TEXT DEFAULT '[]', eligibility TEXT DEFAULT '[]',
    active INTEGER NOT NULL DEFAULT 1,
    visible INTEGER NOT NULL DEFAULT 1,
    illustrative INTEGER NOT NULL DEFAULT 1,
    approved_pricing INTEGER NOT NULL DEFAULT 0,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    user_id INTEGER REFERENCES users(id),
    first_name TEXT, last_name TEXT, email TEXT, phone TEXT, date_of_birth TEXT,
    address TEXT, city TEXT, state TEXT, zip TEXT,
    product_id INTEGER REFERENCES products(id),
    desired_coverage INTEGER, payment_frequency TEXT,
    has_dependents TEXT, beneficiary_name TEXT, beneficiary_relationship TEXT,
    tobacco TEXT, health_notes TEXT, occupation TEXT,
    status TEXT NOT NULL DEFAULT 'received',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    customer_id INTEGER REFERENCES users(id),
    product_id INTEGER REFERENCES products(id),
    coverage_amount INTEGER,
    status TEXT NOT NULL DEFAULT 'submitted',
    assigned_staff_id INTEGER REFERENCES users(id),
    insurer_decision TEXT,
    decision_source TEXT DEFAULT 'internal_review',
    internal_notes TEXT,
    submitted_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS policies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    policy_number TEXT NOT NULL UNIQUE,
    customer_id INTEGER NOT NULL REFERENCES users(id),
    product_id INTEGER REFERENCES products(id),
    coverage_amount INTEGER, premium_amount INTEGER,
    payment_frequency TEXT DEFAULT 'monthly',
    status TEXT NOT NULL DEFAULT 'pending',
    effective_date TEXT, expiration_date TEXT,
    provider TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS insured_persons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    policy_id INTEGER NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
    full_name TEXT, date_of_birth TEXT, relationship TEXT, phone TEXT, email TEXT
  );
  CREATE TABLE IF NOT EXISTS beneficiaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    policy_id INTEGER NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL, relationship TEXT, type TEXT DEFAULT 'primary',
    allocation INTEGER DEFAULT 100, designation_date TEXT,
    status TEXT DEFAULT 'designated'
  );
  CREATE TABLE IF NOT EXISTS beneficiary_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    policy_id INTEGER NOT NULL REFERENCES policies(id),
    customer_id INTEGER NOT NULL REFERENCES users(id),
    change_type TEXT, details TEXT, allocation_json TEXT,
    status TEXT DEFAULT 'submitted',
    insurer_reference TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    customer_id INTEGER NOT NULL REFERENCES users(id),
    policy_id INTEGER REFERENCES policies(id),
    amount INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    method_type TEXT, method_label TEXT,
    description TEXT, due_date TEXT, paid_at TEXT,
    failure_reason TEXT, simulated INTEGER NOT NULL DEFAULT 0,
    receipt_key TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS payment_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider TEXT DEFAULT 'stripe',
    brand TEXT, last4 TEXT, method_type TEXT DEFAULT 'card',
    exp_month INTEGER, exp_year INTEGER,
    is_default INTEGER DEFAULT 0, autopay INTEGER DEFAULT 0,
    token TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS billing_schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    policy_id INTEGER NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES users(id),
    frequency TEXT DEFAULT 'monthly', amount INTEGER,
    next_payment_date TEXT, autopay INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active'
  );
  CREATE TABLE IF NOT EXISTS claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    policy_id INTEGER REFERENCES policies(id),
    customer_id INTEGER NOT NULL REFERENCES users(id),
    claimant_name TEXT, relationship TEXT, contact_email TEXT, contact_phone TEXT,
    date_of_death TEXT, status TEXT DEFAULT 'submitted',
    officer_id INTEGER REFERENCES users(id),
    latest_update TEXT, settlement_amount INTEGER, insurer_decision TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS claim_documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
    name TEXT, category TEXT, size INTEGER, storage_key TEXT,
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS documents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES users(id),
    policy_id INTEGER REFERENCES policies(id),
    claim_id INTEGER REFERENCES claims(id),
    category TEXT, title TEXT, description TEXT,
    storage_key TEXT, size INTEGER,
    uploaded_by INTEGER REFERENCES users(id),
    uploaded_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    category TEXT, title TEXT, body TEXT, link TEXT,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS support_tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference TEXT NOT NULL UNIQUE,
    customer_id INTEGER NOT NULL REFERENCES users(id),
    category TEXT, subject TEXT,
    status TEXT DEFAULT 'open', priority TEXT DEFAULT 'normal',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS ticket_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE,
    author_id INTEGER, author_name TEXT, is_staff INTEGER DEFAULT 0,
    body TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS staff (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    title TEXT, region TEXT, active INTEGER DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS agents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    license_status TEXT DEFAULT 'pending', region TEXT, active INTEGER DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER, actor_name TEXT, action TEXT, entity TEXT, entity_id TEXT,
    details TEXT, ip TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS consent_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id), kind TEXT, version TEXT,
    accepted_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS webhook_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT, event_type TEXT, payload TEXT, status TEXT,
    simulated INTEGER DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS content_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL UNIQUE, title TEXT, body TEXT,
    status TEXT DEFAULT 'published',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS blog_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE, title TEXT, excerpt TEXT, body TEXT,
    category TEXT, author TEXT, image TEXT, read_minutes INTEGER DEFAULT 5,
    status TEXT DEFAULT 'published', published_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS faqs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    question TEXT NOT NULL, answer TEXT NOT NULL, category TEXT DEFAULT 'General',
    sort_order INTEGER DEFAULT 0, published INTEGER DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_agent TEXT, ip TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    last_seen TEXT NOT NULL DEFAULT (datetime('now')),
    revoked INTEGER DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_policies_customer ON policies(customer_id);
  CREATE INDEX IF NOT EXISTS idx_payments_customer ON payments(customer_id);
  CREATE INDEX IF NOT EXISTS idx_payments_policy ON payments(policy_id);
  CREATE INDEX IF NOT EXISTS idx_claims_customer ON claims(customer_id);
  CREATE INDEX IF NOT EXISTS idx_beneficiaries_policy ON beneficiaries(policy_id);
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
  CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
  CREATE TABLE IF NOT EXISTS subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER REFERENCES products(id),
    policy_id INTEGER REFERENCES policies(id),
    stripe_checkout_session_id TEXT UNIQUE,
    stripe_customer_id TEXT,
    stripe_subscription_id TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    current_period_end TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_documents_customer ON documents(customer_id);
  CREATE INDEX IF NOT EXISTS idx_subscriptions_customer ON subscriptions(customer_id);
  `);
  addColumn('users', 'verify_code_hash', 'TEXT');
  addColumn('users', 'verify_code_expires', 'TEXT');
  addColumn('users', 'verify_attempts', 'INTEGER NOT NULL DEFAULT 0');
  addColumn('payments', 'stripe_session_id', 'TEXT');
  addColumn('policies', 'stripe_subscription_id', 'TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_stripe_session ON payments(stripe_session_id) WHERE stripe_session_id IS NOT NULL');
}

function addColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

export function hasActivePlan(userId) {
  return !!db.prepare("SELECT 1 FROM subscriptions WHERE customer_id = ? AND status IN ('active','trialing','past_due') LIMIT 1").get(userId);
}

export function audit(actor, action, entity, entityId, details = '', ip = '') {
  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_name, action, entity, entity_id, details, ip)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(actor?.id ?? null, actor ? `${actor.first_name} ${actor.last_name}` : 'system', action, entity, String(entityId ?? ''), details, ip);
}

export function notify(userId, category, title, body, link = '') {
  db.prepare(`INSERT INTO notifications (user_id, category, title, body, link) VALUES (?,?,?,?,?)`)
    .run(userId, category, title, body, link);
}

export function getSetting(key, fallback = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function setSetting(key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
}

export const REF = (prefix) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 900 + 100)}`;
