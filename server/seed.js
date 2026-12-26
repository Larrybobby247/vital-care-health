import bcrypt from 'bcryptjs';
import { add, one, many, upd, coll, count, migrate, setSetting, nowIso } from './db.js';
import { COMPANY } from './config.js';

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
    slug: 'platinum', name: 'Platinum', positioning: 'Highest Coverage Level',
    description: 'The highest coverage level offered, for people planning substantial financial protection.',
    audience: 'People seeking the highest coverage in our range.',
    coverage: 1000000, premium: 400, order: 5,
    benefits: ['Highest coverage amount', 'Support for complex financial responsibilities', 'Help toward long-term family planning goals']
  }
];

const RIDERS = [
  { name: 'Accelerated Death Benefit', description: 'Access to part of the benefit in specific qualifying situations, subject to the policy terms and applicable rules.' },
  { name: 'Accidental Death Rider', description: 'An additional benefit in the event of accidental death, subject to the policy terms.' },
  { name: 'Waiver of Premium Rider', description: 'Premium payments may be waived in specific qualifying situations, subject to the policy terms.' },
  { name: 'Child Term Rider', description: 'Term coverage for eligible children, subject to the policy terms.' }
];

const ELIGIBILITY = [
  'Applicant must be a US resident. Initial focus is New York.',
  'Applicant must be within the age limits set for the selected plan.',
  'Applicant must answer the health and lifestyle questions included in the application.',
  'Final eligibility and pricing are confirmed after underwriting.'
];

const FAQS = [
  ['What is life insurance?', 'Life insurance is a contract between a policyholder and an insurance company. In exchange for premium payments, the insurer promises to pay a benefit to named beneficiaries when the insured person dies, as long as the policy conditions are met.'],
  ['How does life insurance work?', 'You apply for coverage, the insurer reviews your information in a process called underwriting, and the insurer decides whether to offer a policy and at what price. Once a policy is active, you pay premiums to keep the coverage in force.'],
  ['What is a death benefit?', 'The death benefit is the amount the insurer pays to eligible beneficiaries when a claim is approved under the policy terms. It is separate from any living benefits or riders the policy may include.'],
  ['Who can be a beneficiary?', 'A beneficiary can be a person, such as a spouse, partner, child, family member or friend, or in some cases a trust, charity or estate. Beneficiary rules depend on the insurer and on applicable state law.'],
  ['How much life insurance coverage do I need?', 'A common approach is to consider income replacement, mortgage and other debts, education costs, and final expenses. The right amount also depends on existing savings and other coverage.'],
  ['What is the difference between term and whole life insurance?', 'Term life insurance covers a set period of years. Whole life insurance is a type of permanent coverage that can last for the insured person’s entire life and may build cash value. Each type has different costs and features.'],
  ['How are monthly premiums paid?', 'Premiums are paid monthly by card through our secure Stripe checkout. You can pay each month from the Payments page in your customer portal.'],
  ['What happens if I miss a payment?', 'Missing a payment does not automatically end your coverage. The grace period and its rules are set by the insurer and your policy contract.'],
  ['Can I change my beneficiary?', 'Yes, in most cases you can request a beneficiary change. The request goes to the issuing insurer and must follow its rules, forms and documentation requirements.'],
  ['How do I access my policy documents?', 'Once you create an account, your policy documents appear in the Documents section of the customer portal, where you can download them.'],
  ['How do I submit an insurance claim?', 'You can start a claim in the Claims section of the customer portal. You will need the policy number, the claimant’s details, the date of death, and supporting documents such as a death certificate.'],
  ['How long does the claims process take?', 'Timelines depend on the insurer, the completeness of the documents and the complexity of the claim. The insurer makes all claim decisions.'],
  ['Does applying guarantee approval?', 'No. Submitting an enquiry or an application does not guarantee approval, coverage, or a particular price. Only the issuing insurer can approve coverage.'],
  ['What are insurance riders?', 'Riders are optional additions to a policy that can add benefits, such as an accelerated death benefit or a child term rider. Availability and cost depend on the product.']
];

const POSTS = [
  { slug: 'life-insurance-basics', title: 'Life Insurance Basics: What Coverage Really Does', category: 'Life Insurance Basics', excerpt: 'A clear starting point for understanding what life insurance is, what it is not, and the questions to ask first.', body: 'Life insurance is a promise from an insurer. If the insured person dies while the policy is in force, the insurer pays a benefit to the people you name, as long as the conditions of the policy are met.\n\nIt is not a savings account, and it is not a guarantee of approval. Before you apply, it helps to understand three things: who depends on your income, what debts or obligations would remain, and how much you could reasonably pay each month.\n\nStart with the basics. Write down your monthly obligations, your mortgage balance, and the people who rely on you. That simple list is the foundation of any coverage decision.' },
  { slug: 'name-your-beneficiaries', title: 'How to Name and Update Your Beneficiaries', category: 'Beneficiaries', excerpt: 'Who should receive your benefit, how allocations work, and why you should keep your designations current.', body: 'Beneficiaries are the people or organizations that receive your death benefit. Most people choose a primary beneficiary, and some also name a contingent beneficiary who receives the benefit if the primary beneficiary is not available.\n\nWhen you name more than one beneficiary, you choose how to split the benefit. The total allocation must equal 100 percent. Life events such as marriage, divorce, or a birth are good moments to review your choices.\n\nBeneficiary changes must go through the issuing insurer. In the customer portal, you can submit a change request and track it until the insurer records the update.' },
  { slug: 'how-much-coverage', title: 'How Much Coverage Do I Need? A Simple Framework', category: 'Understanding Coverage', excerpt: 'Income replacement, debts, education, and final expenses: a practical way to think about your number.', body: 'There is no single right number. A useful starting point is to add up the costs your family would face without your income.\n\nConsider income replacement for the years your family would need it, your mortgage and other debts, future education costs, and final expenses. Then subtract savings and existing coverage.\n\nThe result is a planning estimate. Final coverage amounts and prices are confirmed during underwriting.' },
  { slug: 'understanding-premiums', title: 'Understanding Premiums and Payment Options', category: 'Insurance Payments', excerpt: 'What premiums pay for, how payment frequency works, and what happens in a grace period.', body: 'A premium is the amount you pay to keep your policy in force. Insurers set premiums based on factors such as age, coverage amount, product type, and health information.\n\nMost policies offer several payment frequencies. Monthly payments are the most common because they fit a household budget. Automatic payments reduce the risk of a missed payment.\n\nIf a payment fails, the insurer’s grace period rules apply. The policy does not end automatically because one payment failed. Contact the insurer or your agent promptly to restore payments.' },
  { slug: 'family-protection-planning', title: 'Family Protection: Planning Ahead Without Fear', category: 'Family Protection', excerpt: 'How families can talk about money, risk, and protection in a calm, practical way.', body: 'Planning for the future is an act of care. It helps to make the conversation practical: what bills would continue, what goals your family has, and what support already exists.\n\nWrite down your goals together. Protect the essentials first, then consider optional riders that match your family’s needs.\n\nRemember that life insurance is one part of a financial plan. Emergency savings, retirement accounts, and estate documents work alongside it.' },
  { slug: 'claims-process-explained', title: 'The Claims Process, Step by Step', category: 'Claims and Benefits', excerpt: 'What happens after a claim is submitted, who reviews it, and how to help avoid delays.', body: 'A claim starts when a beneficiary or authorized claimant submits a claim with supporting documents, usually including a certified death certificate.\n\nThe insurer reviews the documents, may request more information, and makes the decision. Vital Care Health helps you submit documents and track the claim, while the insurer remains the source of truth for decisions and payment.\n\nTo avoid delays, provide complete documents early and respond quickly to any request for more information.' }
];

const CONTENT = {
  home_hero: {
    title: 'Protect Today. Secure Tomorrow.',
    body: JSON.stringify({
      eyebrow: 'Life insurance for US families',
      headline: 'Protect Today. Secure Tomorrow.',
      highlight: 'Secure Tomorrow.',
      sub: 'Helping you plan ahead with life insurance solutions designed around the people who matter most.',
      note: 'Coverage, eligibility and final pricing are confirmed by the issuing insurer after underwriting.'
    })
  },
  about: {
    title: 'About Vital Care Health',
    body: JSON.stringify({
      intro: 'Vital Care Health is a simpler, clearer way for individuals and families to learn about life insurance, apply for coverage, and manage their policies online.',
      mission: 'To help individuals and families prepare financially for the future with clear information, accessible tools, and dependable support.',
      vision: 'A future where every family can understand and access the financial protection it needs, with confidence and without confusion.',
      values: ['Clarity: we explain insurance in plain language.', 'Care: we treat every customer with respect and patience.', 'Integrity: we never promise outcomes we cannot confirm.', 'Security: we protect personal information with care.', 'Accountability: we track and review our work.'],
      commitment: 'We are committed to giving customers accurate information, honest expectations, and a secure place to manage their coverage. Only the issuing insurer makes coverage and claim decisions.',
      approach: 'We start with education. We help you understand your options, then guide you through a clear process with real prices and clear terms.',
      contact: `Email ${COMPANY.email} or call ${COMPANY.phone}. Our team is available Monday to Friday, 9:00 AM to 6:00 PM ET.`
    })
  },
  privacy_policy: {
    title: 'Privacy Policy',
    body: JSON.stringify({
      intro: 'This Privacy Policy explains how Vital Care Health collects, uses and protects your personal information when you use vitalcareh.com.',
      sections: [
        ['Information we collect', 'We collect the information you provide when you create an account, request information, apply for coverage, make payments, or contact support. This can include contact details, date of birth, address, and policy information. Card payments are processed by Stripe and full card numbers are never stored on our servers.'],
        ['How we use information', 'We use information to provide the services you request, communicate about your account and policies, process payments, meet legal obligations, and improve our services.'],
        ['How we protect information', 'We use administrative, technical, and physical safeguards designed to protect personal information. No method of transmission or storage is completely secure.'],
        ['Your choices', 'You can update your information in the customer portal and manage communication preferences in Settings. Some records must be kept to meet legal obligations.'],
        ['Contact', `Privacy questions can be sent to ${COMPANY.email} or ${COMPANY.phone}.`]
      ]
    })
  },
  terms: {
    title: 'Terms and Conditions',
    body: JSON.stringify({
      intro: `These Terms and Conditions govern your use of the Vital Care Health website at ${COMPANY.domain} and the customer portal.`,
      sections: [
        ['Use of this website', 'This website provides information and tools related to life insurance. It does not provide insurance coverage by itself.'],
        ['No guarantee of coverage', 'Submitting an enquiry or application does not guarantee approval, a particular price, or a particular coverage amount. Only the issuing insurer can approve coverage.'],
        ['Plan prices', 'Monthly premiums and coverage amounts are shown for each plan on this website. Card payments are processed securely by Stripe.'],
        ['Accounts', 'You are responsible for keeping your login details safe and for activity in your account.'],
        ['Claims', 'Claims are decided by the issuing insurer under the terms of the policy. This platform helps with submission and tracking.']
      ]
    })
  },
  cookie_policy: {
    title: 'Cookie Policy',
    body: JSON.stringify({
      intro: 'This Cookie Policy explains how Vital Care Health uses cookies on vitalcareh.com.',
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
        ['Feedback', `If you find a barrier, email ${COMPANY.email} or call ${COMPANY.phone} and we will work to fix it.`]
      ]
    })
  },
  disclosures: {
    title: 'Licensing and Insurance Disclosures',
    body: JSON.stringify({
      intro: 'Important disclosures about the information and services on this website.',
      sections: [
        ['Our plans', 'The five plans on this website are Basic, Bronze, Silver, Gold and Platinum. Each plan shows its coverage amount and monthly premium.'],
        ['No guaranteed outcome', 'Nothing on this website is a guaranteed premium or a guarantee of coverage.'],
        ['Insurer decisions', 'Insurance products are issued, priced, approved and administered by the issuing insurer. Vital Care Health does not guarantee application approval, coverage, or claim payments.'],
        ['Contact', `Questions about these disclosures can be sent to ${COMPANY.email} or ${COMPANY.phone}.`]
      ]
    })
  }
};

const OWNED_KEYS = ['home_hero', 'about', 'privacy_policy', 'terms', 'cookie_policy', 'accessibility', 'disclosures'];

async function upsertProducts() {
  for (const p of PLANS) {
    const doc = {
      name: p.name, positioning: p.positioning, description: p.description, audience: p.audience,
      coverage_min: p.coverage, coverage_max: p.coverage, sample_coverage: p.coverage, sample_premium: p.premium,
      benefits: JSON.stringify(p.benefits), riders: JSON.stringify(RIDERS), eligibility: JSON.stringify(ELIGIBILITY),
      illustrative: 0, approved_pricing: 1, active: 1, visible: 1, sort_order: p.order
    };
    const existing = await one('products', { slug: p.slug });
    if (existing) await upd('products', { slug: p.slug }, doc);
    else await add('products', { slug: p.slug, ...doc });
  }
}

async function upsertContent(setting) {
  for (const key of OWNED_KEYS) {
    const val = CONTENT[key];
    const existing = await one('content_pages', { key });
    if (!existing) {
      await add('content_pages', { key, title: val.title, body: val.body, status: 'published' });
    } else if (setting || /template starting point|will be published here once confirmed|to be confirmed|placeholder|illustrative/i.test(existing.body || '')) {
      await upd('content_pages', { key }, { title: val.title, body: val.body, status: 'published' });
    }
  }
}

async function upsertUsers() {
  // Staff accounts are created only when an admin password is supplied in the environment.
  const adminEmail = (process.env.ADMIN_EMAIL || COMPANY.email).toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const existing = await one('users', { email_lower: adminEmail });
  if (existing || !adminPassword) return;
  const user = await add('users', {
    email: adminEmail, email_lower: adminEmail, password_hash: bcrypt.hashSync(adminPassword, 10),
    role: 'super_admin', first_name: process.env.ADMIN_FIRST_NAME || 'Site', last_name: process.env.ADMIN_LAST_NAME || 'Administrator',
    phone: null, status: 'active', email_verified: 1
  });
  await add('staff', { user_id: user.id, title: 'Administrator', region: 'United States', active: 1 });
}

async function defaultSettings() {
  await setSetting('company_email', COMPANY.email);
  await setSetting('company_phone', COMPANY.phone);
  await setSetting('company_name', COMPANY.name);
  await setSetting('company_address', 'New York, NY, United States');
  await setSetting('company_hours', 'Monday to Friday, 9:00 AM to 6:00 PM ET');
}

/** Bring older databases in line with current production content. */
export async function upgradeExisting() {
  await upsertProducts();
  await upsertContent(false);
  await defaultSettings();
}

export async function seed({ force = false } = {}) {
  await migrate();
  if (force) {
    for (const t of ['sessions', 'audit_logs', 'webhook_events', 'consent_records', 'notifications', 'ticket_messages', 'support_tickets', 'claim_documents', 'claims', 'documents', 'billing_schedules', 'payment_methods', 'payments', 'subscriptions', 'beneficiary_requests', 'beneficiaries', 'insured_persons', 'policies', 'applications', 'quotes', 'agents', 'staff', 'customer_profiles', 'users', 'products', 'content_pages', 'blog_posts', 'faqs', 'settings']) {
      await coll(t).deleteMany({});
    }
  }
  if ((await count('products')) > 0) {
    await upgradeExisting();
    await upsertUsers();
    return false;
  }

  await upsertProducts();

  if ((await count('faqs')) === 0) {
    for (let i = 0; i < FAQS.length; i += 1) {
      const [q, a] = FAQS[i];
      await add('faqs', { question: q, answer: a, category: i < 8 ? 'General' : 'Policies and Claims', sort_order: i, published: 1 });
    }
  }
  if ((await count('blog_posts')) === 0) {
    const images = ['1511895426328-dc8714191300', '1609220136736-443140cffec6', '1543269865-cbf427effbad', '1554224155-6726b3ff858f', '1476703993599-0035a21b17a9', '1516627145497-ae6968895b74'];
    for (let i = 0; i < POSTS.length; i += 1) {
      const p = POSTS[i];
      await add('blog_posts', {
        slug: p.slug, title: p.title, excerpt: p.excerpt, body: p.body, category: p.category,
        author: 'Vital Care Health Editorial Team',
        image: `https://images.unsplash.com/photo-${images[i]}?auto=format&fit=crop&w=900&q=80`,
        read_minutes: 4 + i, status: 'published', published_at: new Date(2026, 6 + i, 10).toISOString()
      });
    }
  }
  await upsertContent(true);
  await defaultSettings();
  await setSetting('membership_enabled', 'false');
  await setSetting('maintenance_banner', '');
  await upsertUsers();
  return true;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const { connect } = await import('./db.js');
  await connect();
  const force = process.argv.includes('--force');
  const done = await seed({ force });
  console.log(done ? 'Production data seeded.' : 'Database already has data. Content and pricing were refreshed.');
  process.exit(0);
}
