import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ShieldCheck, FileText, CreditCard, History, Wallet, Users, ClipboardList,
  FolderOpen, Bell, MessageCircle, LifeBuoy, User, Settings, Lock, Menu, X, LogOut, ChevronDown,
  Search, ChartColumn, Package, Briefcase, Handshake, Mail, ScrollText, FileCheck2, ClipboardCheck, PieChart, CalendarClock
} from 'lucide-react';
import { Logo, Badge } from './ui.jsx';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';

const PORTAL_NAV = [
  { group: 'Account', items: [
    { to: '/portal/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/portal/policies', label: 'My Policies', icon: ShieldCheck },
    { to: '/portal/applications', label: 'Applications', icon: FileText }
  ] },
  { group: 'Billing', items: [
    { to: '/portal/payments', label: 'Payments', icon: CreditCard },
    { to: '/portal/payment-history', label: 'Payment History', icon: History },
    { to: '/portal/payment-methods', label: 'Payment Methods', icon: Wallet }
  ] },
  { group: 'Coverage', items: [
    { to: '/portal/beneficiaries', label: 'Beneficiaries', icon: Users },
    { to: '/portal/claims', label: 'Claims', icon: ClipboardList },
    { to: '/portal/documents', label: 'Documents', icon: FolderOpen }
  ] },
  { group: 'Support', items: [
    { to: '/portal/notifications', label: 'Notifications', icon: Bell },
    { to: '/portal/messages', label: 'Messages', icon: MessageCircle },
    { to: '/portal/support', label: 'Help & Support', icon: LifeBuoy }
  ] },
  { group: 'Personal', items: [
    { to: '/portal/profile', label: 'Profile', icon: User },
    { to: '/portal/security', label: 'Security', icon: Lock },
    { to: '/portal/settings', label: 'Settings', icon: Settings }
  ] }
];

const ADMIN_NAV = [
  { group: 'Overview', items: [{ to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard }] },
  { group: 'Customers and policies', items: [
    { to: '/admin/customers', label: 'Customers', icon: Users, perm: 'customers.read' },
    { to: '/admin/applications', label: 'Applications', icon: ClipboardCheck, perm: 'applications.read' },
    { to: '/admin/policies', label: 'Policies', icon: ShieldCheck, perm: 'policies.read' },
    { to: '/admin/beneficiaries', label: 'Beneficiaries', icon: Handshake, perm: 'beneficiaries.read' }
  ] },
  { group: 'Operations', items: [
    { to: '/admin/payments', label: 'Payments', icon: CreditCard, perm: 'payments.read' },
    { to: '/admin/claims', label: 'Claims', icon: ClipboardList, perm: 'claims.read' },
    { to: '/admin/support', label: 'Support', icon: LifeBuoy, perm: 'support.read' },
    { to: '/admin/documents', label: 'Documents', icon: FolderOpen, perm: 'documents.read' }
  ] },
  { group: 'Catalogue and people', items: [
    { to: '/admin/products', label: 'Insurance Products', icon: Package, perm: 'products.read' },
    { to: '/admin/agents', label: 'Agents', icon: Briefcase, perm: 'customers.read' },
    { to: '/admin/staff', label: 'Staff', icon: Users, perm: 'staff.read' },
    { to: '/admin/messages', label: 'Messages', icon: Mail, perm: 'support.read' }
  ] },
  { group: 'Insights and content', items: [
    { to: '/admin/reports', label: 'Reports', icon: PieChart, perm: 'reports.read' },
    { to: '/admin/content', label: 'Website Content', icon: FileCheck2, perm: 'content.read' },
    { to: '/admin/notifications', label: 'Notifications', icon: Bell, perm: 'customers.read' }
  ] },
  { group: 'System', items: [
    { to: '/admin/settings', label: 'Settings', icon: Settings, perm: 'settings.read' },
    { to: '/admin/audit-logs', label: 'Audit Logs', icon: ScrollText, perm: 'audit.read' }
  ] }
];

const AGENT_NAV = [
  { group: 'Workspace', items: [
    { to: '/agent/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/agent/customers', label: 'Assigned Customers', icon: Users },
    { to: '/agent/leads', label: 'Leads', icon: ClipboardCheck },
    { to: '/agent/applications', label: 'Applications', icon: FileText }
  ] },
  { group: 'Activity', items: [
    { to: '/agent/appointments', label: 'Appointments', icon: CalendarClock },
    { to: '/agent/communications', label: 'Communications', icon: MessageCircle },
    { to: '/agent/reports', label: 'Reports', icon: ChartColumn },
    { to: '/agent/profile', label: 'Profile', icon: User }
  ] }
];

export default function DashLayout({ variant = 'portal' }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();
  const menuRef = useRef(null);

  const nav = variant === 'admin' ? ADMIN_NAV : variant === 'agent' ? AGENT_NAV : PORTAL_NAV;
  const home = variant === 'admin' ? '/admin/dashboard' : variant === 'agent' ? '/agent/dashboard' : '/portal/dashboard';

  useEffect(() => {
    setOpen(false);
    setMenu(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        if (variant === 'portal') {
          const d = await api.get('/portal/notifications');
          if (alive) setUnread(d.unread || 0);
        }
      } catch { /* ignore */ }
    };
    load();
    return () => { alive = false; };
  }, [variant, location.pathname]);

  useEffect(() => {
    const onDoc = (e) => { if (menuRef.current && !menuRef.current.contains(e.target)) setMenu(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const canSee = (item) => !item.perm || user?.permissions?.includes('*') || user?.permissions?.includes(item.perm);
  const initials = `${user?.firstName?.[0] || ''}${user?.lastName?.[0] || ''}`;

  const SidebarContent = (
    <>
      <div className="h-[68px] flex items-center px-5 border-b border-line/80">
        <Link to={home} aria-label="Vital Care Health home"><Logo size={30} withText /></Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Dashboard navigation">
        {nav.map((group) => {
          const items = group.items.filter(canSee);
          if (!items.length) return null;
          return (
            <div key={group.group}>
              <p className="px-2.5 mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-muted/80">{group.group}</p>
              <ul className="space-y-0.5">
                {items.map((item) => (
                  <li key={item.to}>
                    <NavLink to={item.to}
                      className={({ isActive }) => `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors ${isActive ? 'bg-navy text-white shadow-sm' : 'text-ink/80 hover:bg-navy-50 hover:text-navy'}`}>
                      <item.icon size={16} className="shrink-0" />
                      <span className="flex-1">{item.label}</span>
                      {item.label === 'Notifications' && unread > 0 && <span className="rounded-full bg-green text-white text-[10px] px-1.5 font-bold">{unread}</span>}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>
      <div className="border-t border-line p-3">
        <div className="flex items-center gap-2.5 rounded-xl bg-soft px-2.5 py-2.5">
          <span className="size-9 rounded-full bg-navy text-white grid place-items-center text-xs font-bold">{initials || 'VC'}</span>
          <div className="min-w-0 flex-1">
            <p className="text-[12.5px] font-semibold truncate">{user?.firstName} {user?.lastName}</p>
            <p className="text-[10.5px] text-muted truncate">{user?.roleLabel}</p>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <Link to="/" className="flex-1 text-center text-[11px] font-medium text-muted hover:text-navy py-1.5 rounded-lg hover:bg-soft">Public site</Link>
          <button onClick={async () => { await logout(); navigate('/'); }} className="flex-1 flex items-center justify-center gap-1 text-[11px] font-medium text-muted hover:text-danger py-1.5 rounded-lg hover:bg-red-50">
            <LogOut size={12} /> Sign out
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-soft flex">
      <aside className="hidden lg:flex flex-col w-[258px] shrink-0 bg-white border-r border-line sticky top-0 h-screen print:hidden">
        {SidebarContent}
      </aside>

      {open && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <button className="absolute inset-0 bg-navy/40" onClick={() => setOpen(false)} aria-label="Close menu" />
          <aside className="relative w-[280px] bg-white h-full flex flex-col shadow-xl">
            <button onClick={() => setOpen(false)} className="absolute right-3 top-4 p-1.5" aria-label="Close"><X size={18} /></button>
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-line">
          <div className="flex items-center gap-3 px-4 sm:px-6 h-[68px]">
            <button className="lg:hidden p-2 -ml-2 rounded-lg hover:bg-navy-50" onClick={() => setOpen(true)} aria-label="Open navigation">
              <Menu size={20} />
            </button>
            <div className="hidden sm:flex items-center gap-2 text-[12.5px] text-muted">
              <Badge tone={variant === 'admin' ? 'navy' : variant === 'agent' ? 'green' : 'green'}>
                {variant === 'admin' ? 'Administration' : variant === 'agent' ? 'Agent workspace' : 'Customer portal'}
              </Badge>
              <span className="hidden md:inline">·</span>
              <span className="hidden md:inline">Demo environment — data is fictional</span>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <Link to={variant === 'portal' ? '/portal/support' : '/admin/support'} className="hidden sm:inline-flex items-center gap-1.5 text-[12.5px] font-medium text-muted hover:text-navy px-2.5 py-2 rounded-lg hover:bg-soft">
                <LifeBuoy size={15} /> Help
              </Link>
              {variant === 'portal' && (
                <Link to="/portal/notifications" className="relative p-2 rounded-lg hover:bg-soft" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}>
                  <Bell size={18} className="text-ink/80" />
                  {unread > 0 && <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-green ring-2 ring-white" />}
                </Link>
              )}
              <div className="relative" ref={menuRef}>
                <button onClick={() => setMenu(!menu)} className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-soft" aria-expanded={menu} aria-haspopup="menu">
                  <span className="size-8 rounded-full bg-navy text-white grid place-items-center text-[11px] font-bold">{initials || 'VC'}</span>
                  <ChevronDown size={14} className="text-muted" />
                </button>
                {menu && (
                  <div role="menu" className="absolute right-0 mt-2 w-56 rounded-xl border border-line bg-white shadow-lg py-1.5 z-40">
                    <div className="px-3 py-2 border-b border-line">
                      <p className="text-[13px] font-semibold truncate">{user?.firstName} {user?.lastName}</p>
                      <p className="text-[11px] text-muted truncate">{user?.email}</p>
                    </div>
                    {variant === 'portal' && <Link to="/portal/profile" role="menuitem" className="block px-3 py-2 text-[13px] hover:bg-soft">Profile</Link>}
                    {variant === 'portal' && <Link to="/portal/settings" role="menuitem" className="block px-3 py-2 text-[13px] hover:bg-soft">Settings</Link>}
                    {variant !== 'portal' && <Link to="/admin/settings" role="menuitem" className="block px-3 py-2 text-[13px] hover:bg-soft">Settings</Link>}
                    <button role="menuitem" onClick={async () => { await logout(); navigate('/'); }} className="w-full text-left px-3 py-2 text-[13px] text-danger hover:bg-red-50 flex items-center gap-2">
                      <LogOut size={14} /> Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>
        <div className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto"><Outlet /></div>
      </div>
    </div>
  );
}
