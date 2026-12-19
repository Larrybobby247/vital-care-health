import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, ShieldCheck, ClipboardCheck, CreditCard, AlertTriangle, ClipboardList, LifeBuoy, TrendingUp, Wallet, Info
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import { Card, PageHeader, StatCard, Alert, Skeleton, Badge, LinkButton } from '../../components/ui.jsx';
import { api, money, money2, label, date } from '../../lib/api.js';

const NAVY = '#002D6B';
const GREEN = '#159B35';
const ACCENT = '#2BA82E';
const COLORS = [NAVY, GREEN, ACCENT, '#7FA6D8', '#94A3B8', '#D97706'];

export default function AdminOverview() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [range, setRange] = useState('all');

  useEffect(() => {
    api.get('/admin/stats').then(setData).catch((e) => setError(e.message));
  }, []);

  if (error) return <Alert tone="danger">{error}</Alert>;
  if (!data) return <div className="space-y-4"><div className="skeleton h-10 w-64 rounded-lg" /><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="skeleton h-24 rounded-2xl" />)}</div></div>;

  const c = data.cards;
  const premiumSeries = data.series.premiums.map((p) => ({ month: p.m, collected: p.s, failed: p.f || 0 }));
  const customerSeries = data.series.customers.map((p) => ({ month: p.m, customers: p.c }));
  const appSeries = data.series.applications.map((p) => ({ month: p.m, applications: p.c }));

  return (
    <div>
      <PageHeader title="Operations overview" sub="Live figures from the demo database. Premium collections are customer payments, not business revenue."
        actions={<><Badge tone="warn">Demo data</Badge><select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value)} className="rounded-lg border border-line px-2.5 py-1.5 text-[12px]">
          <option value="all">All time</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="year">This year</option>
        </select></>} />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={Users} label="Registered customers" value={c.totalCustomers} hint="All customer accounts" to="/admin/customers" />
        <StatCard icon={ShieldCheck} label="Active policies" value={c.activePolicies} hint={`${data.totals.totalPolicies} policy records`} to="/admin/policies" tone="green" />
        <StatCard icon={ClipboardCheck} label="Pending applications" value={c.pendingApplications} hint={`${c.underwriting} in underwriting`} to="/admin/applications" />
        <StatCard icon={LifeBuoy} label="Open support tickets" value={c.openTickets} hint="Awaiting staff action" to="/admin/support" />
        <StatCard icon={Wallet} label="Premiums received" value={money2(c.premiumCollected)} hint="Simulated premium payments" tone="green" to="/admin/payments" />
        <StatCard icon={CreditCard} label="Outstanding premiums" value={money2(c.outstanding)} hint="Failed or pending transactions" />
        <StatCard icon={AlertTriangle} label="Failed payments" value={c.failedPayments} hint="Review and retry" to="/admin/payments" />
        <StatCard icon={ClipboardList} label="Pending claims" value={c.pendingClaims} hint={`${c.approvedClaims} approved or paid`} to="/admin/claims" />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-[14px] font-extrabold">Premium collections</h2>
            <span className="text-[11px] text-muted">Simulated gateway</span>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={premiumSeries} margin={{ left: -16, right: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF1F6" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} tickFormatter={(v) => `$${v >= 1000 ? `${v / 1000}k` : v}`} />
                <Tooltip formatter={(v) => money2(v)} contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="collected" name="Collected" fill={GREEN} radius={[4, 4, 0, 0]} />
                <Bar dataKey="failed" name="Failed" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-3">Customer growth</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={customerSeries} margin={{ left: -20, right: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF1F6" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Line type="monotone" dataKey="customers" name="New customers" stroke={NAVY} strokeWidth={2.5} dot={{ r: 3, fill: NAVY }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-3">Policy distribution by product</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.policyDist} dataKey="c" nameKey="name" innerRadius={45} outerRadius={78} paddingAngle={2}>
                  {data.policyDist.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-3">Application activity</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={appSeries} margin={{ left: -24, right: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EDF1F6" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="applications" name="Applications" fill={NAVY} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-2">Policy status</h2>
          <ul className="space-y-1.5">
            {data.statusDist.map((s) => (
              <li key={s.status} className="flex items-center justify-between text-[12.5px]"><span className="text-muted">{label(s.status)}</span><span className="font-bold">{s.c}</span></li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-2">Payment performance</h2>
          <ul className="space-y-1.5">
            {data.payStatus.map((s) => (
              <li key={s.status} className="flex items-center justify-between text-[12.5px]"><span className="text-muted">{label(s.status)}</span><span className="font-bold">{s.c}</span></li>
            ))}
          </ul>
          <LinkButton to="/admin/payments" variant="outline" size="sm" className="mt-3 w-full">Open payments</LinkButton>
        </Card>
        <Card className="p-5">
          <h2 className="text-[14px] font-extrabold mb-2">Quick links</h2>
          <div className="grid grid-cols-2 gap-2">
            {[['Applications', '/admin/applications'], ['Claims', '/admin/claims'], ['Products', '/admin/products'], ['Reports', '/admin/reports'], ['Staff', '/admin/staff'], ['Audit logs', '/admin/audit-logs']].map(([l, to]) => (
              <Link key={to} to={to} className="rounded-lg border border-line px-2.5 py-2 text-[12px] font-semibold hover:border-green/60 hover:bg-green-50/30">{l}</Link>
            ))}
          </div>
        </Card>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-xl bg-navy-50 p-3.5 text-navy">
        <Info size={15} className="mt-0.5 shrink-0" />
        <p className="text-[11.5px] leading-relaxed">Premium collections are customer premium payments held for insurance billing. They are not business revenue. Charts use demo data. Retention charts require a defined measurement period and are intentionally not invented here.</p>
      </div>
    </div>
  );
}
