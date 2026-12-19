import bcrypt from 'bcryptjs';
import { db, migrate, audit, notify, setSetting } from './db.js';
import { ROLE_LABELS, ROLE_PERMISSIONS } from './auth.js';

const PLANS = [
  {
    slug: 'basic', name: 'Basic', positioning: 'Affordable Protection',
    description: 'Affordable protection for individuals beginning their financial protection journey.',
    audience: 'Individuals seeking essential financial protection.',
    coverage: 100000, premium: 50, order: 1,
    benefits: ['Financial support for eligible beneficiaries', 'Help with everyday household expenses', 'Simple, clear coverage for individuals starting out']
  },
  {
    slug: 'bronze', name: 'Bronze', positioning: 'Growing Family Protection',
    description: 'Growing family protection for people who want more support for the people they love.',
    audience: 'People seeking additional family financial support.',
    coverage: 250000, premium: 90, order: 2,
    benefits: ['Higher level of beneficiary support', 'Help toward household and childcare costs', 'Contribution toward outstanding debts']
  },
  {
    slug: 'silver', name: 'Silver', positioning: 'Enhanced Protection',
    description: 'Enhanced protection for professionals, parents, and homeowners.',
    audience: 'Working professionals, parents, and homeowners.',
    coverage: 500000, premium: 150, order: 3,
    benefits: ['Stronger support for mortgage obligations', 'Help with education expenses', 'Broader household financial support']
  },
  {
    slug: 'gold', name: 'Gold', positioning: 'Premium Family Protection',
    description: 'Premium family protection for households with significant financial responsibilities.',
    audience: 'Families with larger financial responsibilities.',
    coverage: 750000, premium: 240, order: 4,
    benefits: ['Higher coverage for larger obligations', 'Support for income replacement planning', 'Help toward longer-term family goals']
  },
  {
    slug: 'platinum', name: 'Platinum', positioning: 'Highest Sample Coverage Level',
    description: 'The highest sample coverage level in the illustrative range, for people planning substantial financial protection.',
    audience: 'People seeking the highest sample coverage in the provided range.',
    coverage: 1000000, premium: 400, order: 5,
    benefits: ['Highest sample coverage amount', 'Support for complex financial responsibilities', 'Help toward long-term family planning goals']
  }
];

const RIDERS = [
  { name: 'Accelerated Death Benefit', description: 'Sample rider concept: access to part of the benefit in specific qualifying situations. Not a confirmed product; availability depends on the insurer and applicable rules.' },
  { name: 'Accidental Death Rider', description: 'Sample rider concept: an additional benefit in the event of accidental death. Not a confirmed product; availability depends on the insurer.' },
  { name: 'Waiver of Premium Rider', description: 'Sample rider concept: premium payments may be waived in specific qualifying situations. Not a confirmed product.' },
  { name: 'Child Term Rider', description: 'Sample rider concept: term coverage for eligible children. Not a confirmed product.' }
];

const ELIGIBILITY = [
  'Applicant must be a US resident. Initial focus is New York.',
  'Applicant must be within the age limits set by the issuing insurer for the approved product.',
  'Applicant must answer the health and lifestyle questions required by the insurer.',
  'Final eligibility and pricing are set by the issuing insurer after underwriting.'
];

const FAQS = [
  ['What is life insurance?', 'Life insurance is a contract between a policyholder and an insurance company. In exchange for premium payments, the insurer promises to pay a benefit to named beneficiaries when the insured person dies, as long as the policy conditions are met.'],
  ['How does life insurance work?', 'You apply for coverage, the insurer reviews your information in a process called underwriting, and the insurer decides whether to offer a policy and at what price. Once a policy is active, you pay premiums to keep the coverage in force.'],
  ['What is a death benefit?', 'The death benefit is the amount the insurer pays to eligible beneficiaries when a claim is approved under the policy terms. It is separate from any living benefits or riders the policy may include.'],
  ['Who can be a beneficiary?', 'A beneficiary can be a person, such as a spouse, partner, child, family member or friend, or in some cases a trust, charity or estate. Beneficiary rules depend on the insurer and on applicable state law.'],
  ['How much life insurance coverage do I need?', 'A common approach is to consider income replacement, mortgage and other debts, education costs, and final expenses. The right amount also depends on existing savings and other coverage. Educational content on this site explains the factors to consider.'],
  ['What is the difference between term and whole life insurance?', 'Term life insurance covers a set period of years. Whole life insurance is a type of permanent coverage that can last for the insured person’s entire life and may build cash value. Each type has different costs and features.'],
  ['How are monthly premiums paid?', 'Premiums can usually be paid monthly, quarterly, semi-annually or annually, using a card, bank draft or other method the insurer accepts. Through this portal, registered customers can make and manage premium payments.'],
  ['What happens if I miss a payment?', 'Missing a payment does not automatically end your coverage. Most policies include a grace period. The insurer sets the grace period and its rules, and coverage stays as the insurer determines under your contract.'],
  ['Can I change my beneficiary?', 'Yes, in most cases you can request a beneficiary change. The request must go to the issuing insurer and follow its rules, forms and documentation requirements.'],
  ['How do I access my policy documents?', 'Once you create an account, your policy documents appear in the Documents section of the customer portal, where you can preview and download them.'],
  ['How do I submit an insurance claim?', 'You can start a claim in the Claims section of the customer portal. You will need the policy number, the claimant’s details, the date of death, and supporting documents such as a death certificate.'],
  ['How long does the claims process take?', 'Timelines depend on the insurer, the completeness of the documents and the complexity of the claim. The insurer, not this platform, makes claim decisions.'],
  ['Does applying guarantee approval?', 'No. Submitting an enquiry or an application does not guarantee approval, coverage, or a particular price. Only the issuing insurer can approve coverage.'],
  ['What are insurance riders?', 'Riders are optional additions to a policy that can add benefits, such as an accelerated death benefit or a child term rider. Availability and cost depend on the insurer and the product.']
];

const POSTS = [
  { slug: 'life-insurance-basics', title: 'Life Insurance Basics: What Coverage Really Does', category: 'Life Insurance Basics', excerpt: 'A clear starting point for understanding what life insurance is, what it is not, and the questions to ask first.', body: 'Life insurance is a promise from an insurer. If the insured person dies while the policy is in force, the insurer pays a benefit to the people you name, as long as the conditions of the policy are met.\n\nIt is not a savings account, and it is not a guarantee of approval. Before you apply, it helps to understand three things: who depends on your income, what debts or obligations would remain, and how much you could reasonably pay each month.\n\nStart with the basics. Write down your monthly obligations, your mortgage balance, and the people who rely on you. That simple list is the foundation of any coverage decision.' },
  { slug: 'name-your-beneficiaries', title: 'How to Name and Update Your Beneficiaries', category: 'Beneficiaries', excerpt: 'Who should receive your benefit, how allocations work, and why you should keep your designations current.', body: 'Beneficiaries are the people or organizations that receive your death benefit. Most people choose a primary beneficiary, and some also name a contingent beneficiary who receives the benefit if the primary beneficiary is not available.\n\nWhen you name more than one beneficiary, you choose how to split the benefit. The total allocation must equal 100 percent. Life events such as marriage, divorce, or a birth are good moments to review your choices.\n\nBeneficiary changes must go through the issuing insurer. In the customer portal, you can submit a change request and track it until the insurer records the update.' },
  { slug: 'how-much-coverage', title: 'How Much Coverage Do I Need? A Simple Framework', category: 'Understanding Coverage', excerpt: 'Income replacement, debts, education, and final expenses: a practical way to think about your number.', body: 'There is no single right number. A useful starting point is to add up the costs your family would face without your income.\n\nConsider income replacement for the years your family would need it, your mortgage and other debts, future education costs, and final expenses. Then subtract savings and existing coverage.\n\nThe result is a planning estimate, not a quote. Final coverage amounts and prices are set by the insurer during underwriting.' },
  { slug: 'understanding-premiums', title: 'Understanding Premiums and Payment Options', category: 'Insurance Payments', excerpt: 'What premiums pay for, how payment frequency works, and what happens in a grace period.', body: 'A premium is the amount you pay to keep your policy in force. Insurers set premiums based on factors such as age, coverage amount, product type, and health information.\n\nMost policies offer several payment frequencies. Monthly payments are the most common because they fit a household budget. Automatic payments reduce the risk of a missed payment.\n\nIf a payment fails, the insurer’s grace period rules apply. The policy does not end automatically because one payment failed. Contact the insurer or your agent promptly to restore payments.' },
  { slug: 'family-protection-planning', title: 'Family Protection: Planning Ahead Without Fear', category: 'Family Protection', excerpt: 'How families can talk about money, risk, and protection in a calm, practical way.', body: 'Planning for the future is an act of care. It helps to make the conversation practical: what bills would continue, what goals your family has, and what support already exists.\n\nWrite down your goals together. Protect the essentials first, then consider optional riders that match your family’s needs.\n\nRemember that life insurance is one part of a financial plan. Emergency savings, retirement accounts, and estate documents work alongside it.' },
  { slug: 'claims-process-explained', title: 'The Claims Process, Step by Step', category: 'Claims and Benefits', excerpt: 'What happens after a claim is submitted, who reviews it, and how to help avoid delays.', body: 'A claim starts when a beneficiary or authorized claimant submits a claim with supporting documents, usually including a certified death certificate.\n\nThe insurer reviews the documents, may request more information, and makes the decision. This platform helps you submit documents and track the claim, but the insurer remains the source of truth for decisions and payment.\n\nTo avoid delays, provide complete documents early and respond quickly to any request for more information.' }
];

const CONTENT = {
  home_hero: {
    title: 'Protect Today. Secure Tomorrow.',
    body: JSON.stringify({
      eyebrow: 'Life insurance for US families',
      headline: 'Protect Today. Secure Tomorrow.',
      highlight: 'Secure Tomorrow.',
      sub: 'Helping you plan ahead with life insurance solutions designed around the people who matter most.',
      note: 'Educational information only. Coverage and prices are set by the issuing insurer after underwriting.'
    })
  },
  about: {
    title: 'About Vital Care Health',
    body: JSON.stringify({
      intro: 'Vital Care Health is building a simpler, clearer way for individuals and families to learn about life insurance, request information, apply for coverage, and manage their policies online.',
      mission: 'To help individuals and families prepare financially for the future with clear information, accessible tools, and dependable support.',
      vision: 'A future where every family can understand and access the financial protection it needs, with confidence and without confusion.',
      values: ['Clarity: we explain insurance in plain language.', 'Care: we treat every customer with respect and patience.', 'Integrity: we never promise outcomes we cannot confirm.', 'Security: we protect personal information with care.', 'Accountability: we track and review our work.'],
      commitment: 'We are committed to giving customers accurate information, honest expectations, and a secure place to manage their coverage. We do not guarantee approval of coverage or payment of claims. Only the issuing insurer makes those decisions.',
      approach: 'We start with education. We help you understand your options, then guide you through a clear process. When a product is approved and configured, we present its real terms. Until then, the plans shown are illustrative examples.',
      leadership_note: 'Leadership information will be published here once confirmed by the company. We do not list names or roles that have not been verified.',
      licensing_note: 'Licensing, registration, and carrier information will be published here once confirmed. Vital Care Health does not claim to be an insurance carrier or agency until its business model is confirmed.'
    })
  },
  privacy_policy: {
    title: 'Privacy Policy',
    body: JSON.stringify({
      intro: 'This is a template starting point for the Vital Care Health privacy policy. It is not legal advice. Compliance and legal professionals must review and approve it before production use.',
      sections: [
        ['Information we collect', 'We collect the information you provide when you create an account, request information, apply for coverage, make payments, or contact support. This can include contact details, date of birth, address, and policy information.'],
        ['How we use information', 'We use information to provide the services you request, communicate about your account and policies, meet legal obligations, and improve our services.'],
        ['How we protect information', 'We use administrative, technical, and physical safeguards designed to protect personal information. No method of transmission or storage is completely secure.'],
        ['Your choices', 'You can update your information in the customer portal and manage communication preferences in Settings. Some records must be kept to meet legal obligations.'],
        ['Contact', 'Privacy questions can be sent using the contact form on this website.']
      ]
    })
  },
  terms: {
    title: 'Terms and Conditions',
    body: JSON.stringify({
      intro: 'This is a template starting point for the Vital Care Health terms and conditions. It is not legal advice. Compliance and legal professionals must review and approve it before production use.',
      sections: [
        ['Use of this website', 'This website provides information and tools related to life insurance. It does not provide insurance coverage by itself.'],
        ['No guarantee of coverage', 'Submitting an enquiry or application does not guarantee approval, a particular price, or a particular coverage amount. Only the issuing insurer can approve coverage.'],
        ['Illustrative pricing', 'Sample plan prices and coverage amounts shown on this website are illustrative examples. They are not offers and are not guaranteed.'],
        ['Accounts', 'You are responsible for keeping your login details safe and for activity in your account.'],
        ['Claims', 'Claims are decided by the issuing insurer under the terms of the policy. This platform helps with submission and tracking only.']
      ]
    })
  },
  cookie_policy: {
    title: 'Cookie Policy',
    body: JSON.stringify({
      intro: 'This is a template starting point for the Vital Care Health cookie policy. It is not legal advice.',
      sections: [
        ['Essential cookies', 'We use an essential cookie to keep you signed in and to protect your session.'],
        ['Other cookies', 'Any analytics, marketing or other non-essential cookies will be listed here with their purpose and duration when added.'],
        ['Managing cookies', 'You can control cookies in your browser settings. Blocking essential cookies may stop the sign-in features from working.']
      ]
    })
  },
  accessibility: {
    title: 'Accessibility Statement',
    body: JSON.stringify({
      intro: 'Vital Care Health aims to make this website usable by everyone, including people who use assistive technology.',
      sections: [
        ['Our approach', 'We follow WCAG 2.2 AA principles where applicable: sufficient contrast, keyboard navigation, visible focus states, clear labels, and reduced-motion support.'],
        ['Status indicators', 'Policy, payment and claim statuses are shown with text labels and icons, not color alone.'],
        ['Feedback', 'If you find a barrier, send us a message using the contact form and we will work to fix it.']
      ]
    })
  },
  disclosures: {
    title: 'Licensing and Insurance Disclosures',
    body: JSON.stringify({
      intro: 'Important disclosures about the information on this website.',
      sections: [
        ['Illustrative plans', 'The five plans on this website (Basic, Bronze, Silver, Gold, Platinum) come from a sample benefits and coverage guide. Their coverage amounts and monthly premiums are illustrative examples only.'],
        ['Not an offer', 'Nothing on this website is an offer of insurance, a guaranteed premium, or a guarantee of coverage.'],
        ['Insurer decisions', 'Insurance products are issued, priced, approved and administered by the issuing insurer. Vital Care Health does not guarantee application approval, coverage, or claim payments.'],
        ['Carrier and licensing information', 'Carrier names, license numbers, registration details and approved products will be published here once confirmed. No such details are claimed until they are verified.']
      ]
    })
  }
};

function upsertUser(u) {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(u.email);
  if (existing) return existing.id;
  const hash = bcrypt.hashSync(u.password, 10);
  const info = db.prepare(
    `INSERT INTO users (email, password_hash, role, first_name, last_name, phone, email_verified, created_at)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(u.email, hash, u.role, u.first_name, u.last_name, u.phone || null, 1, u.created_at || new Date().toISOString());
  return Number(info.lastInsertRowid);
}

export function seed({ force = false } = {}) {
  migrate();
  if (force) {
    for (const t of ['sessions','audit_logs','webhook_events','consent_records','notifications','ticket_messages','support_tickets','claim_documents','claims','documents','billing_schedules','payment_methods','payments','beneficiary_requests','beneficiaries','insured_persons','policies','applications','quotes','agents','staff','customer_profiles','users','role_permissions','permissions','roles','products','content_pages','blog_posts','faqs','settings']) {
      db.exec(`DELETE FROM ${t}`);
    }
  }
  if (db.prepare('SELECT COUNT(*) c FROM products').get().c > 0) return false;

  // Roles and permissions
  const allPerms = new Set(['portal.self']);
  for (const list of Object.values(ROLE_PERMISSIONS)) list.forEach((p) => p !== '*' && allPerms.add(p));
  const roleIds = {};
  for (const [slug, name] of Object.entries(ROLE_LABELS)) {
    roleIds[slug] = Number(db.prepare('INSERT INTO roles (slug, name, description) VALUES (?,?,?)').run(slug, name, `${name} role`).lastInsertRowid);
  }
  for (const p of allPerms) {
    const pid = Number(db.prepare('INSERT INTO permissions (slug, description) VALUES (?,?)').run(p, p).lastInsertRowid);
    for (const [slug, list] of Object.entries(ROLE_PERMISSIONS)) {
      if (list.includes('*') || list.includes(p)) db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?,?)').run(roleIds[slug], pid);
    }
  }

  // Products
  const prodIds = {};
  for (const p of PLANS) {
    prodIds[p.slug] = Number(db.prepare(
      `INSERT INTO products (slug, name, positioning, description, audience, coverage_min, coverage_max, sample_coverage, sample_premium, benefits, riders, eligibility, active, visible, illustrative, approved_pricing, sort_order)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,1,1,0,?)`
    ).run(p.slug, p.name, p.positioning, p.description, p.audience, p.coverage, p.coverage, p.coverage, p.premium,
      JSON.stringify(p.benefits), JSON.stringify(RIDERS), JSON.stringify(ELIGIBILITY), p.order).lastInsertRowid);
  }

  // FAQs, posts, content
  FAQS.forEach(([q, a], i) => db.prepare('INSERT INTO faqs (question, answer, category, sort_order, published) VALUES (?,?,?,?,1)').run(q, a, i < 8 ? 'General' : 'Policies and Claims', i));
  POSTS.forEach((p, i) => db.prepare(
    `INSERT INTO blog_posts (slug, title, excerpt, body, category, author, image, read_minutes, status, published_at)
     VALUES (?,?,?,?,?,?,?,?, 'published', ?)`
  ).run(p.slug, p.title, p.excerpt, p.body, p.category, 'Vital Care Health Editorial Team', `https://images.unsplash.com/photo-${['1511895426328-dc8714191300','1609220136736-443140cffec6','1543269865-cbf427effbad','1554224155-6726b3ff858f','1476703993599-0035a21b17a9','1516627145497-ae6968895b74'][i]}?auto=format&fit=crop&w=900&q=80`, 4 + i, new Date(2026, 6 + i, 10).toISOString()));
  for (const [key, val] of Object.entries(CONTENT)) {
    db.prepare('INSERT INTO content_pages (key, title, body, status) VALUES (?,?,?,?)').run(key, val.title, val.body, 'published');
  }

  // Staff
  const adminId = upsertUser({ email: 'admin@vitalcare.demo', password: 'Demo!2345', role: 'super_admin', first_name: 'Avery', last_name: 'Morgan', phone: '555-0100', created_at: '2026-01-10T09:00:00Z' });
  const admin2Id = upsertUser({ email: 'administrator@vitalcare.demo', password: 'Demo!2345', role: 'administrator', first_name: 'Jordan', last_name: 'Reed', phone: '555-0101', created_at: '2026-02-02T09:00:00Z' });
  const agentId = upsertUser({ email: 'agent@vitalcare.demo', password: 'Demo!2345', role: 'insurance_agent', first_name: 'Taylor', last_name: 'Brooks', phone: '555-0102', created_at: '2026-03-05T09:00:00Z' });
  const claimsId = upsertUser({ email: 'claims@vitalcare.demo', password: 'Demo!2345', role: 'claims_officer', first_name: 'Morgan', last_name: 'Ellis', phone: '555-0103', created_at: '2026-03-20T09:00:00Z' });
  const financeId = upsertUser({ email: 'finance@vitalcare.demo', password: 'Demo!2345', role: 'finance_officer', first_name: 'Casey', last_name: 'Nguyen', phone: '555-0104', created_at: '2026-04-01T09:00:00Z' });
  const supportId = upsertUser({ email: 'support@vitalcare.demo', password: 'Demo!2345', role: 'customer_support', first_name: 'Riley', last_name: 'Carter', phone: '555-0105', created_at: '2026-04-12T09:00:00Z' });
  const contentId = upsertUser({ email: 'content@vitalcare.demo', password: 'Demo!2345', role: 'content_manager', first_name: 'Quinn', last_name: 'Hayes', phone: '555-0106', created_at: '2026-05-01T09:00:00Z' });
  for (const [id, title] of [[adminId, 'Operations Lead'], [admin2Id, 'Administrator'], [claimsId, 'Claims Officer'], [financeId, 'Finance Officer'], [supportId, 'Support Specialist'], [contentId, 'Content Manager']]) {
    db.prepare('INSERT INTO staff (user_id, title, region, active) VALUES (?,?,?,1)').run(id, title, 'New York');
  }
  db.prepare('INSERT INTO agents (user_id, license_status, region, active) VALUES (?,?,?,1)').run(agentId, 'demo - not verified', 'New York');

  // Demo customers
  const c1 = upsertUser({ email: 'customer@vitalcare.demo', password: 'Demo!2345', role: 'customer', first_name: 'Jamie', last_name: 'Rivera', phone: '555-0201', created_at: '2026-06-14T14:20:00Z' });
  const c2 = upsertUser({ email: 'customer2@vitalcare.demo', password: 'Demo!2345', role: 'customer', first_name: 'Alex', last_name: 'Chen', phone: '555-0202', created_at: '2026-08-03T11:05:00Z' });
  const c3 = upsertUser({ email: 'customer3@vitalcare.demo', password: 'Demo!2345', role: 'customer', first_name: 'Sam', last_name: 'Patel', phone: '555-0203', created_at: '2026-10-21T16:40:00Z' });
  db.prepare('INSERT INTO customer_profiles (user_id, date_of_birth, address, city, state, zip, profile_complete) VALUES (?,?,?,?,?,?,1)').run(c1, '1988-04-12', '128 Maple Street', 'Albany', 'NY', '12207');
  db.prepare('INSERT INTO customer_profiles (user_id, date_of_birth, address, city, state, zip, profile_complete) VALUES (?,?,?,?,?,?,0)').run(c2, '1991-09-30', '45 Harbor Lane', 'Buffalo', 'NY', '14202');
  db.prepare('INSERT INTO customer_profiles (user_id, date_of_birth, address, city, state, zip, profile_complete) VALUES (?,?,?,?,?,?,1)').run(c3, '1979-01-18', '9 Orchard Way', 'Rochester', 'NY', '14604');

  // Policies
  const pol = (num, cust, slug, cov, prem, status, eff, exp, provider) => Number(db.prepare(
    `INSERT INTO policies (policy_number, customer_id, product_id, coverage_amount, premium_amount, payment_frequency, status, effective_date, expiration_date, provider, created_at)
     VALUES (?,?,?,?,?, 'monthly', ?,?,?,?,?)`
  ).run(num, cust, prodIds[slug], cov, prem, status, eff, exp, provider, eff).lastInsertRowid);

  const p1 = pol('VCH-DEMO-100241', c1, 'silver', 500000, 150, 'active', '2026-07-01', null, 'Demo insurer record (simulated)');
  const p2 = pol('VCH-DEMO-100385', c1, 'bronze', 250000, 90, 'grace_period', '2026-05-15', '2046-05-15', 'Demo insurer record (simulated)');
  const p3 = pol('VCH-DEMO-100412', c2, 'basic', 100000, 50, 'active', '2026-09-01', '2056-09-01', 'Demo insurer record (simulated)');
  const p4 = pol('VCH-DEMO-100501', c2, 'gold', 750000, 240, 'underwriting', '2026-11-20', '2056-11-20', 'Demo insurer record (simulated)');
  const p5 = pol('VCH-DEMO-100520', c3, 'platinum', 1000000, 400, 'active', '2026-11-01', null, 'Demo insurer record (simulated)');

  const insured = (pid, name, dob, rel) => db.prepare('INSERT INTO insured_persons (policy_id, full_name, date_of_birth, relationship, email, phone) VALUES (?,?,?,?,?,?)').run(pid, name, dob, rel, 'insured@example.test', '555-0300');
  insured(p1, 'Jamie Rivera', '1988-04-12', 'Self');
  insured(p2, 'Jamie Rivera', '1988-04-12', 'Self');
  insured(p3, 'Alex Chen', '1991-09-30', 'Self');
  insured(p5, 'Sam Patel', '1979-01-18', 'Self');

  const ben = (pid, name, rel, type, alloc, date, status = 'designated') => db.prepare('INSERT INTO beneficiaries (policy_id, full_name, relationship, type, allocation, designation_date, status) VALUES (?,?,?,?,?,?,?)').run(pid, name, rel, type, alloc, date, status);
  ben(p1, 'Dana Rivera', 'Spouse', 'primary', 100, '2026-07-01');
  ben(p1, 'Eli Rivera', 'Child', 'contingent', 100, '2026-07-01');
  ben(p2, 'Dana Rivera', 'Spouse', 'primary', 60, '2026-05-15');
  ben(p2, 'Eli Rivera', 'Child', 'primary', 40, '2026-05-15');
  ben(p3, 'Rosa Chen', 'Mother', 'primary', 100, '2026-09-01');
  ben(p5, 'Priya Patel', 'Spouse', 'primary', 100, '2026-11-01');

  // Payment methods
  const pm = (cust, brand, last4, type, ap, def) => Number(db.prepare('INSERT INTO payment_methods (customer_id, provider, brand, last4, method_type, exp_month, exp_year, is_default, autopay, token) VALUES (?,?,?,?,?,?,?,?,?,?)').run(cust, 'demo_gateway', brand, last4, type, 12, 2029, def, ap, `tok_demo_${last4}`).lastInsertRowid);
  const pm1 = pm(c1, 'Visa', '4242', 'card', 1, 1);
  pm(c1, 'Chase', '6789', 'ach', 0, 0);
  const pm3 = pm(c2, 'Mastercard', '5555', 'card', 1, 1);
  pm(c3, 'Visa', '1881', 'card', 1, 1);

  // Billing schedules
  const sched = (pid, cust, amount, next, ap) => db.prepare('INSERT INTO billing_schedules (policy_id, customer_id, frequency, amount, next_payment_date, autopay, status) VALUES (?,?,?,?,?,?,?)').run(pid, cust, 'monthly', amount, next, ap, 'active');
  sched(p1, c1, 150, '2027-01-01', 1);
  sched(p2, c1, 90, '2026-12-15', 0);
  sched(p3, c2, 50, '2027-01-01', 1);
  sched(p5, c3, 400, '2027-01-01', 1);

  // Payments
  const pay = (ref, cust, pid, amount, status, label, date, desc, due, reason = null) => db.prepare(
    `INSERT INTO payments (reference, customer_id, policy_id, amount, status, method_type, method_label, description, due_date, paid_at, failure_reason, simulated, receipt_key, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?,?)`
  ).run(ref, cust, pid, amount, status, label.includes('ACH') ? 'ach' : 'card', label, desc, due, date, reason, `receipts/${ref}.txt`, date);
  for (let m = 6; m <= 11; m++) {
    const mm = String(m).padStart(2, '0');
    pay(`VCH-PAY-DEMO-${mm}01`, c1, p1, 150, 'succeeded', 'Visa •••• 4242', `2026-${mm}-01T09:12:00Z`, 'Monthly premium - Silver', `2026-${mm}-01`);
    if (m >= 5) pay(`VCH-PAY-DEMO-${mm}02`, c1, p2, 90, m === 11 ? 'failed' : 'succeeded', 'Chase •••• 6789 (ACH)', `2026-${mm}-15T10:02:00Z`, 'Monthly premium - Bronze', `2026-${mm}-15`, m === 11 ? 'Insufficient funds (simulated test decline)' : null);
  }
  for (let m = 9; m <= 11; m++) {
    const mm = String(m).padStart(2, '0');
    pay(`VCH-PAY-DEMO-${mm}03`, c2, p3, 50, 'succeeded', 'Mastercard •••• 5555', `2026-${mm}-01T08:30:00Z`, 'Monthly premium - Basic', `2026-${mm}-01`);
  }
  pay('VCH-PAY-DEMO-1104', c3, p5, 400, 'succeeded', 'Visa •••• 1881', '2026-11-01T07:45:00Z', 'Monthly premium - Platinum', '2026-11-01');
  pay('VCH-PAY-DEMO-1204', c3, p5, 400, 'succeeded', 'Visa •••• 1881', '2026-12-01T07:45:00Z', 'Monthly premium - Platinum', '2026-12-01');

  // Applications
  const app = (ref, cust, slug, cov, status, staff, sub) => Number(db.prepare(
    'INSERT INTO applications (reference, customer_id, product_id, coverage_amount, status, assigned_staff_id, submitted_at, updated_at) VALUES (?,?,?,?,?,?,?,?)'
  ).run(ref, cust, prodIds[slug], cov, status, staff, sub, sub).lastInsertRowid);
  app('VCH-APP-DEMO-2001', c1, 'silver', 500000, 'approved', agentId, '2026-06-20T10:00:00Z');
  app('VCH-APP-DEMO-2002', c2, 'gold', 750000, 'underwriting', admin2Id, '2026-11-18T13:30:00Z');
  app('VCH-APP-DEMO-2003', c3, 'platinum', 1000000, 'approved', agentId, '2026-10-25T09:15:00Z');
  const pendingApp = app('VCH-APP-DEMO-2004', c2, 'bronze', 300000, 'submitted', null, '2026-12-12T15:10:00Z');

  // Beneficiary change requests
  db.prepare('INSERT INTO beneficiary_requests (reference, policy_id, customer_id, change_type, details, allocation_json, status, created_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('VCH-BCR-DEMO-3001', p1, c1, 'allocation_change', 'Add Eli Rivera as a primary beneficiary with 25%, reduce Dana Rivera to 75%.', JSON.stringify([{ name: 'Dana Rivera', relationship: 'Spouse', type: 'primary', allocation: 75 }, { name: 'Eli Rivera', relationship: 'Child', type: 'primary', allocation: 25 }]), 'insurer_review', '2026-12-10T12:00:00Z');

  // Claims
  const cl = Number(db.prepare(
    `INSERT INTO claims (reference, policy_id, customer_id, claimant_name, relationship, contact_email, contact_phone, date_of_death, status, officer_id, latest_update, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).run('VCH-CLM-DEMO-4001', p1, c1, 'Dana Rivera', 'Spouse', 'dana.rivera@example.test', '555-0401', '2026-10-02', 'documents_required', claimsId, 'Certified death certificate received. Please upload a copy of the claimant’s photo ID.', '2026-10-20T09:00:00Z', '2026-11-02T15:30:00Z').lastInsertRowid);
  db.prepare('INSERT INTO claim_documents (claim_id, name, category, size, storage_key) VALUES (?,?,?,?,?)').run(cl, 'death-certificate-demo.pdf', 'Death certificate', 184320, 'demo/death-certificate-demo.pdf');
  db.prepare('INSERT INTO documents (customer_id, policy_id, category, title, description, storage_key, size) VALUES (?,?,?,?,?,?,?)').run(c1, p1, 'Claims', 'death-certificate-demo.pdf', 'Demo claim document (simulated)', 'demo/death-certificate-demo.pdf', 184320);

  // Documents
  const doc = (cust, pid, cat, title, desc, date) => db.prepare('INSERT INTO documents (customer_id, policy_id, category, title, description, storage_key, size, uploaded_at) VALUES (?,?,?,?,?,?,?,?)')
    .run(cust, pid, cat, title, desc, `demo/${title.replace(/\s+/g, '-').toLowerCase()}`, 240000, date);
  doc(c1, p1, 'Policy contract', 'Silver Policy Contract (Demo)', 'Demonstration policy contract record. Not a real insurance contract.', '2026-07-01T10:00:00Z');
  doc(c1, p1, 'Policy schedule', 'Silver Policy Schedule (Demo)', 'Policy schedule record for demonstration.', '2026-07-01T10:01:00Z');
  doc(c1, p1, 'Statements', 'Premium Statement November 2026 (Demo)', 'Monthly premium statement.', '2026-11-30T10:00:00Z');
  doc(c1, p2, 'Policy contract', 'Bronze Policy Contract (Demo)', 'Demonstration policy contract record.', '2026-05-15T10:00:00Z');
  doc(c2, p3, 'Policy contract', 'Basic Policy Contract (Demo)', 'Demonstration policy contract record.', '2026-09-01T10:00:00Z');
  doc(c3, p5, 'Policy contract', 'Platinum Policy Contract (Demo)', 'Demonstration policy contract record.', '2026-11-01T10:00:00Z');

  // Notifications
  notify(c1, 'payments', 'Payment failed for Bronze policy', 'Your payment of $90.00 on December 15 did not go through (simulated test decline). Your policy is in its grace period. Retry the payment or update your payment method.', '/portal/payments');
  notify(c1, 'beneficiaries', 'Beneficiary change request received', 'Your request VCH-BCR-DEMO-3001 was sent to the insurer for review.', '/portal/beneficiaries');
  notify(c1, 'claims', 'More documents needed for claim VCH-CLM-DEMO-4001', 'Please upload a copy of the claimant’s photo ID.', '/portal/claims');
  notify(c1, 'documents', 'New document available', 'Your November 2026 premium statement is ready to view.', '/portal/documents');
  notify(c2, 'applications', 'Application VCH-APP-DEMO-2004 received', 'We received your application for Bronze coverage and will review it shortly.', '/portal/applications');
  notify(c2, 'payments', 'Payment received', 'We received your $50.00 payment for policy VCH-DEMO-100412.', '/portal/payment-history');
  notify(c3, 'policy', 'Policy VCH-DEMO-100520 is active', 'Your Platinum policy record is now active.', '/portal/policies');
  db.prepare('UPDATE notifications SET read = 1 WHERE user_id = ? AND id <= 4').run(c1);

  // Support tickets
  const tk = Number(db.prepare('INSERT INTO support_tickets (reference, customer_id, category, subject, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
    .run('VCH-TKT-DEMO-5001', c1, 'Payments', 'My Bronze payment failed', 'awaiting_customer', '2026-12-16T09:00:00Z', '2026-12-16T11:00:00Z').lastInsertRowid);
  const msg = (tid, aid, name, staff, body, date) => db.prepare('INSERT INTO ticket_messages (ticket_id, author_id, author_name, is_staff, body, created_at) VALUES (?,?,?,?,?,?)').run(tid, aid, name, staff, body, date);
  msg(tk, c1, 'Jamie Rivera', 0, 'My December Bronze payment failed. Can I retry it with a different card?', '2026-12-16T09:00:00Z');
  msg(tk, supportId, 'Riley Carter', 1, 'Hello Jamie. Yes. Go to Payments, choose Bronze, and select another saved payment method. Your policy stays in its grace period while the insurer reviews the schedule.', '2026-12-16T11:00:00Z');
  db.prepare('INSERT INTO support_tickets (reference, customer_id, category, subject, status, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
    .run('VCH-TKT-DEMO-5002', c2, 'Policy information', 'When does my Gold application start underwriting?', 'in_progress', '2026-12-13T14:00:00Z', '2026-12-14T10:00:00Z');

  // Quotes
  db.prepare('INSERT INTO quotes (reference, first_name, last_name, email, phone, product_id, desired_coverage, payment_frequency, has_dependents, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    .run('VCH-QUO-DEMO-6001', 'Lee', 'Thompson', 'lee.thompson@example.test', '555-0601', prodIds.silver, 500000, 'monthly', 'yes', 'received', '2026-12-17T10:00:00Z');

  // Webhook events
  for (let m = 10; m <= 11; m++) {
    db.prepare('INSERT INTO webhook_events (provider, event_type, payload, status, simulated, created_at) VALUES (?,?,?,?,1,?)')
      .run('demo_gateway', 'payment.succeeded', JSON.stringify({ ref: `VCH-PAY-DEMO-${m}01`, simulated: true }), 'processed', `2026-${m}-01T09:12:05Z`);
  }

  // Consents & audit
  db.prepare('INSERT INTO consent_records (user_id, kind, version) VALUES (?,?,?)').run(c1, 'terms_and_privacy', '2026-06');
  db.prepare('INSERT INTO consent_records (user_id, kind, version) VALUES (?,?,?)').run(c1, 'electronic_communications', '2026-06');
  audit({ id: adminId, first_name: 'Avery', last_name: 'Morgan' }, 'seed', 'system', 'demo', 'Demo dataset loaded. All records are fictional and clearly labelled as simulated.');
  audit({ id: admin2Id, first_name: 'Jordan', last_name: 'Reed' }, 'application.status_changed', 'application', String(pendingApp), 'Status set to submitted (demo)', '127.0.0.1');

  // Settings
  setSetting('company_email', 'hello@vitalcare.example');
  setSetting('company_phone', '(555) 010-0140');
  setSetting('company_address', 'New York, NY (full address to be confirmed)');
  setSetting('company_hours', 'Monday to Friday, 9:00 AM to 6:00 PM ET');
  setSetting('company_name', 'Vital Care Health');
  setSetting('membership_enabled', 'false');
  setSetting('maintenance_banner', '');
  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const force = process.argv.includes('--force');
  const done = seed({ force });
  console.log(done ? 'Demo data seeded.' : 'Database already has data. Use "npm run seed -- --force" to reset.');
}
