import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X, ArrowRight, Mail, Phone, MapPin, Clock, ShieldCheck } from 'lucide-react';
import { Button, Logo, Disclaimer } from './ui.jsx';
import { useAuth } from '../lib/auth.jsx';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/about', label: 'About Us' },
  { to: '/plans', label: 'Insurance Plans' },
  { to: '/how-it-works', label: 'How It Works' },
  { to: '/benefits', label: 'Benefits' },
  { to: '/resources', label: 'Resources' },
  { to: '/faqs', label: 'FAQs' },
  { to: '/contact', label: 'Contact' }
];

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const location = useLocation();

  useEffect(() => {
    setOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [location.pathname]);

  const portalLink = user ? (user.role === 'customer' ? '/portal/dashboard' : '/admin/dashboard') : '/login';

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-navy focus:text-white focus:p-3">Skip to content</a>
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-line">
        <div className="container-page flex items-center gap-4 h-[70px]">
          <Link to="/" aria-label="Vital Care Health home"><Logo size={34} withText /></Link>
          <nav aria-label="Main navigation" className="hidden xl:flex items-center gap-0.5 ml-auto">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}
                className={({ isActive }) => `px-2.5 py-2 text-[13px] font-medium rounded-lg whitespace-nowrap transition-colors ${isActive ? 'text-navy bg-navy-50' : 'text-ink/80 hover:text-navy hover:bg-navy-50/60'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="hidden xl:flex items-center gap-2 ml-2">
            <Link to={portalLink} className="text-[13px] font-semibold text-navy px-2.5 py-2 hover:bg-navy-50 rounded-lg whitespace-nowrap">
              {user ? 'My Account' : 'Customer Login'}
            </Link>
            <Link to="/get-a-quote"><Button size="md">Get Started <ArrowRight size={15} /></Button></Link>
          </div>
          <button className="xl:hidden ml-auto p-2 rounded-lg hover:bg-navy-50" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-nav" aria-label="Toggle navigation">
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
        {open && (
          <div id="mobile-nav" className="xl:hidden border-t border-line bg-white px-4 pb-5 pt-2 max-h-[calc(100vh-70px)] overflow-y-auto">
            <nav className="flex flex-col" aria-label="Mobile navigation">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end={n.end}
                  className={({ isActive }) => `py-3 border-b border-line/70 text-[15px] font-medium ${isActive ? 'text-green-dark' : 'text-ink'}`}>{n.label}</NavLink>
              ))}
              <Link to={portalLink} className="py-3 border-b border-line/70 text-[15px] font-medium text-ink">{user ? 'My Account' : 'Customer Login'}</Link>
            </nav>
            <Link to="/get-a-quote" className="block mt-4"><Button className="w-full" size="lg">Get Started</Button></Link>
            <p className="mt-3 text-center text-xs text-muted">Not sure yet? <Link to="/plans" className="text-green-dark font-semibold underline underline-offset-2">Explore plans</Link></p>
          </div>
        )}
      </header>

      <main id="main" className="flex-1"><Outlet /></main>

      <footer className="bg-navy text-white/80 mt-20">
        <div className="container-page py-14 grid gap-10 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
          <div>
            <Logo size={40} tone="white" withText />
            <p className="mt-4 text-sm leading-relaxed text-white/70 max-w-xs">
              Vital Care Health helps individuals and families understand life insurance and manage their protection online, with clear information and careful support.
            </p>
            <p className="mt-4 inline-flex items-center gap-2 text-[11.5px] text-white/50 border border-white/15 rounded-lg px-2.5 py-1.5">
              <ShieldCheck size={13} /> Business, licensing and carrier details to be confirmed
            </p>
          </div>
          <div>
            <p className="font-display font-bold text-white text-sm mb-3">Company</p>
            <ul className="space-y-2 text-[13.5px]">
              {[['About Us', '/about'], ['How It Works', '/how-it-works'], ['Benefits', '/benefits'], ['Resources', '/resources'], ['FAQs', '/faqs'], ['Contact', '/contact']].map(([l, t]) => (
                <li key={t}><Link className="hover:text-white" to={t}>{l}</Link></li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-display font-bold text-white text-sm mb-3">Coverage</p>
            <ul className="space-y-2 text-[13.5px]">
              {['basic', 'bronze', 'silver', 'gold', 'platinum'].map((s) => (
                <li key={s}><Link className="hover:text-white capitalize" to={`/plans/${s}`}>{s} plan</Link></li>
              ))}
              <li><Link className="hover:text-white" to="/get-a-quote">Request information</Link></li>
              <li><Link className="hover:text-white" to="/login">Customer portal</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-display font-bold text-white text-sm mb-3">Contact</p>
            <ul className="space-y-2.5 text-[13.5px]">
              <li className="flex items-start gap-2"><Mail size={15} className="mt-0.5 text-green-300" /> hello@vitalcare.example <span className="text-white/40">(placeholder)</span></li>
              <li className="flex items-start gap-2"><Phone size={15} className="mt-0.5 text-green-300" /> (555) 010-0140 <span className="text-white/40">(placeholder)</span></li>
              <li className="flex items-start gap-2"><MapPin size={15} className="mt-0.5 text-green-300" /> New York, NY — full address to be confirmed</li>
              <li className="flex items-start gap-2"><Clock size={15} className="mt-0.5 text-green-300" /> Mon–Fri, 9:00 AM–6:00 PM ET</li>
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10">
          <div className="container-page py-6">
            <Disclaimer className="!text-white/50 max-w-4xl">
              Important: the Basic, Bronze, Silver, Gold and Platinum plans shown on this website come from a sample benefits guide. Coverage amounts and monthly premiums are illustrative examples only. They are not offers, guaranteed premiums, or approved products. Vital Care Health does not claim to be an insurance carrier, agency, or brokerage. No carrier partnership, licence number, or regulatory approval is claimed. Only the issuing insurer can approve coverage and claims. Compliance and legal review are required before production use.
            </Disclaimer>
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12.5px] text-white/60">
              <Link to="/privacy-policy" className="hover:text-white">Privacy Policy</Link>
              <Link to="/terms" className="hover:text-white">Terms and Conditions</Link>
              <Link to="/cookie-policy" className="hover:text-white">Cookie Policy</Link>
              <Link to="/accessibility" className="hover:text-white">Accessibility Statement</Link>
              <Link to="/disclosures" className="hover:text-white">Licensing Disclosures</Link>
              <span className="ml-auto">© {new Date().getFullYear()} Vital Care Health. All rights reserved.</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
