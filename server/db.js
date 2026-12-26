import 'dotenv/config';
import { MongoClient } from 'mongodb';

let client = null;
let database = null;

export const nowIso = () => new Date().toISOString();

/** Connect to MongoDB (for example MongoDB Atlas) using MONGODB_URI. */
export async function connect() {
  if (database) return database;
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Add your MongoDB connection string to the environment.');
  }
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
  await client.connect();
  database = client.db(process.env.MONGODB_DB || 'vitalcare');
  return database;
}

export function coll(name) {
  if (!database) throw new Error('Database is not connected yet.');
  return database.collection(name);
}

export async function closeDb() {
  if (client) await client.close();
  client = null;
  database = null;
}

/** Auto-increment id per collection. Keeps numeric ids used across the app. */
export async function nextId(name) {
  const doc = await coll('counters').findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' }
  );
  return doc.seq;
}

/** Insert a document with a numeric id and timestamps. Returns the clean document. */
export async function add(name, doc) {
  const now = nowIso();
  const d = { created_at: now, updated_at: now, ...doc };
  if (d.id === undefined) d.id = await nextId(name);
  await coll(name).insertOne(d);
  const { _id, ...clean } = d;
  return clean;
}

export async function one(name, filter) {
  return coll(name).findOne(filter, { projection: { _id: 0 } });
}

export async function many(name, filter = {}, { sort, limit, projection } = {}) {
  let cur = coll(name).find(filter, { projection: { _id: 0, ...(projection || {}) } });
  if (sort) cur = cur.sort(sort);
  if (limit) cur = cur.limit(limit);
  return cur.toArray();
}

export async function count(name, filter = {}) {
  return coll(name).countDocuments(filter);
}

export async function upd(name, filter, patch) {
  const res = await coll(name).updateOne(filter, { $set: { ...patch, updated_at: nowIso() } });
  return res.matchedCount;
}

export async function updMany(name, filter, patch) {
  const res = await coll(name).updateMany(filter, { $set: patch });
  return res.matchedCount;
}

export async function inc(name, filter, patch) {
  const res = await coll(name).updateOne(filter, { $inc: patch });
  return res.matchedCount;
}

export async function del(name, filter) {
  const res = await coll(name).deleteOne(filter);
  return res.deletedCount;
}

export async function delMany(name, filter = {}) {
  const res = await coll(name).deleteMany(filter);
  return res.deletedCount;
}

const COLLECTIONS = [
  'users', 'customer_profiles', 'products', 'quotes', 'applications', 'policies',
  'insured_persons', 'beneficiaries', 'beneficiary_requests', 'payments',
  'payment_methods', 'billing_schedules', 'claims', 'claim_documents', 'documents',
  'notifications', 'support_tickets', 'ticket_messages', 'staff', 'agents',
  'audit_logs', 'consent_records', 'webhook_events', 'content_pages', 'blog_posts',
  'faqs', 'sessions', 'subscriptions'
];

/** Create indexes needed by the app. Safe to run on every start. */
export async function migrate() {
  const d = coll('users').s.db;
  const jobs = [];
  for (const name of COLLECTIONS) jobs.push(d.collection(name).createIndex({ id: 1 }, { unique: true }));
  jobs.push(
    d.collection('users').createIndex({ email_lower: 1 }, { unique: true }),
    d.collection('users').createIndex({ reset_token: 1 }, { sparse: true }),
    d.collection('users').createIndex({ verify_token: 1 }, { sparse: true }),
    d.collection('products').createIndex({ slug: 1 }, { unique: true }),
    d.collection('content_pages').createIndex({ key: 1 }, { unique: true }),
    d.collection('blog_posts').createIndex({ slug: 1 }, { unique: true }),
    d.collection('settings').createIndex({ key: 1 }, { unique: true }),
    d.collection('sessions').createIndex({ user_id: 1 }),
    d.collection('policies').createIndex({ customer_id: 1 }),
    d.collection('payments').createIndex({ customer_id: 1 }),
    d.collection('payments').createIndex({ policy_id: 1 }),
    d.collection('payments').createIndex({ stripe_session_id: 1 }, { sparse: true }),
    d.collection('subscriptions').createIndex({ customer_id: 1 }),
    d.collection('subscriptions').createIndex({ stripe_checkout_session_id: 1 }, { sparse: true }),
    d.collection('subscriptions').createIndex({ stripe_subscription_id: 1 }, { sparse: true }),
    d.collection('claims').createIndex({ customer_id: 1 }),
    d.collection('beneficiaries').createIndex({ policy_id: 1 }),
    d.collection('notifications').createIndex({ user_id: 1 }),
    d.collection('audit_logs').createIndex({ created_at: -1 }),
    d.collection('documents').createIndex({ customer_id: 1 }),
    d.collection('ticket_messages').createIndex({ ticket_id: 1 }),
    d.collection('applications').createIndex({ customer_id: 1 }),
    d.collection('quotes').createIndex({ reference: 1 }),
    d.collection('payments').createIndex({ reference: 1 }),
    d.collection('policies').createIndex({ policy_number: 1 }),
    d.collection('claims').createIndex({ reference: 1 }),
    d.collection('support_tickets').createIndex({ reference: 1 }),
    d.collection('beneficiary_requests').createIndex({ reference: 1 })
  );
  await Promise.all(jobs);
}

export async function hasActivePlan(userId) {
  return (await count('subscriptions', { customer_id: userId, status: { $in: ['active', 'trialing', 'past_due'] } })) > 0;
}

export async function audit(actor, action, entity, entityId, details = '', ip = '') {
  await add('audit_logs', {
    actor_id: actor?.id ?? null,
    actor_name: actor ? `${actor.first_name} ${actor.last_name}` : 'system',
    action, entity, entity_id: String(entityId ?? ''), details, ip
  });
}

export async function notify(userId, category, title, body, link = '') {
  await add('notifications', { user_id: userId, category, title, body, link, read: 0 });
}

export async function getSetting(key, fallback = null) {
  const row = await one('settings', { key });
  return row ? row.value : fallback;
}

export async function setSetting(key, value) {
  await coll('settings').updateOne({ key }, { $set: { key, value: String(value) } }, { upsert: true });
}

/** Wrap an async Express handler so errors reach the error middleware. */
export const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const REF = (prefix) =>
  `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.floor(Math.random() * 900 + 100)}`;
