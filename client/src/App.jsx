import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { AuthProvider, RequireCustomer, RequireCustomerAccount, RequireStaff, RequireAgent } from './lib/auth.jsx';
import PublicLayout from './components/PublicLayout.jsx';
import DashLayout from './components/DashLayout.jsx';
import Home from './pages/Home.jsx';
import { PlansPage, PlanDetail } from './pages/Plans.jsx';
import { About, HowItWorks, Benefits, FAQsPage, Contact, LegalPage } from './pages/Content.jsx';
import { ResourcesPage, ResourceDetail } from './pages/Resources.jsx';
import { Login, Register, ForgotPassword, ResetPassword, VerifyEmail } from './pages/AuthPages.jsx';
import Quote from './pages/Quote.jsx';
import PortalDashboard from './pages/portal/PortalDashboard.jsx';
import { PlanCheckout, PlanCheckoutSuccess } from './pages/portal/PortalCheckout.jsx';
import { PortalPolicies, PolicyDetail, PortalApplications } from './pages/portal/PortalPolicies.jsx';
import { PortalPayments, PortalPaymentHistory, PortalPaymentMethods } from './pages/portal/PortalPayments.jsx';
import PortalBeneficiaries from './pages/portal/PortalBeneficiaries.jsx';
import { PortalClaims, ClaimNew, ClaimDetail } from './pages/portal/PortalClaims.jsx';
import { PortalDocuments, PortalNotifications } from './pages/portal/PortalLibrary.jsx';
import { PortalSupport, PortalMessages } from './pages/portal/PortalSupport.jsx';
import { PortalProfile, PortalSecurity, PortalSettings } from './pages/portal/PortalAccount.jsx';
import AdminOverview from './pages/admin/AdminOverview.jsx';
import { AdminCustomers, AdminCustomerDetail } from './pages/admin/AdminCustomers.jsx';
import { AdminApplications, AdminPolicies, AdminClaims, AdminBeneficiaries } from './pages/admin/AdminOperations.jsx';
import { AdminPayments, AdminReports, AdminDocuments, AdminNotifications } from './pages/admin/AdminFinance.jsx';
import { AdminProducts, AdminStaff, AdminAgents } from './pages/admin/AdminCatalog.jsx';
import { AdminContent } from './pages/admin/AdminContent.jsx';
import { AdminSupport, AdminMessages, AdminAuditLogs, AdminSettings } from './pages/admin/AdminSystem.jsx';
import { AgentDashboard, AgentCustomers, AgentLeads, AgentApplications, AgentAppointments, AgentCommunications, AgentReports, AgentProfile } from './pages/agent/AgentPages.jsx';
import { Button, LinkButton } from './components/ui.jsx';

function NotFound() {
  return (
    <div className="container-page py-24 text-center">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-green">404</p>
      <h1 className="text-[32px] font-extrabold mt-2">Page not found</h1>
      <p className="text-muted mt-2">The page may have moved, or the link is not correct.</p>
      <div className="mt-6 flex justify-center gap-2.5"><LinkButton to="/">Back to home</LinkButton><LinkButton to="/contact" variant="outline">Contact us</LinkButton></div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<Home />} />
            <Route path="/about" element={<About />} />
            <Route path="/plans" element={<PlansPage />} />
            <Route path="/plans/:slug" element={<PlanDetail />} />
            <Route path="/get-a-quote" element={<Quote />} />
            <Route path="/how-it-works" element={<HowItWorks />} />
            <Route path="/benefits" element={<Benefits />} />
            <Route path="/resources" element={<ResourcesPage />} />
            <Route path="/resources/:slug" element={<ResourceDetail />} />
            <Route path="/faqs" element={<FAQsPage />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/privacy-policy" element={<LegalPage contentKey="privacy_policy" />} />
            <Route path="/terms" element={<LegalPage contentKey="terms" />} />
            <Route path="/cookie-policy" element={<LegalPage contentKey="cookie_policy" />} />
            <Route path="/accessibility" element={<LegalPage contentKey="accessibility" />} />
            <Route path="/disclosures" element={<LegalPage contentKey="disclosures" />} />
          </Route>

          {/* Auth */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/verify-email" element={<VerifyEmail />} />

          {/* Plan checkout (before dashboard access) */}
          <Route path="/portal/checkout" element={<RequireCustomerAccount><PlanCheckout /></RequireCustomerAccount>} />
          <Route path="/portal/checkout/success" element={<RequireCustomerAccount><PlanCheckoutSuccess /></RequireCustomerAccount>} />

          {/* Customer portal */}
          <Route path="/portal" element={<RequireCustomer><DashLayout variant="portal" /></RequireCustomer>}>
            <Route index element={<Navigate to="/portal/dashboard" replace />} />
            <Route path="dashboard" element={<PortalDashboard />} />
            <Route path="policies" element={<PortalPolicies />} />
            <Route path="policies/:id" element={<PolicyDetail />} />
            <Route path="applications" element={<PortalApplications />} />
            <Route path="payments" element={<PortalPayments />} />
            <Route path="payment-history" element={<PortalPaymentHistory />} />
            <Route path="payment-methods" element={<PortalPaymentMethods />} />
            <Route path="beneficiaries" element={<PortalBeneficiaries />} />
            <Route path="claims" element={<PortalClaims />} />
            <Route path="claims/new" element={<ClaimNew />} />
            <Route path="claims/:id" element={<ClaimDetail />} />
            <Route path="documents" element={<PortalDocuments />} />
            <Route path="notifications" element={<PortalNotifications />} />
            <Route path="messages" element={<PortalMessages />} />
            <Route path="support" element={<PortalSupport />} />
            <Route path="profile" element={<PortalProfile />} />
            <Route path="security" element={<PortalSecurity />} />
            <Route path="settings" element={<PortalSettings />} />
          </Route>

          {/* Admin */}
          <Route path="/admin" element={<RequireStaff><DashLayout variant="admin" /></RequireStaff>}>
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<AdminOverview />} />
            <Route path="customers" element={<RequireStaff permission="customers.read"><AdminCustomers /></RequireStaff>} />
            <Route path="customers/:id" element={<RequireStaff permission="customers.read"><AdminCustomerDetail /></RequireStaff>} />
            <Route path="applications" element={<RequireStaff permission="applications.read"><AdminApplications /></RequireStaff>} />
            <Route path="policies" element={<RequireStaff permission="policies.read"><AdminPolicies /></RequireStaff>} />
            <Route path="payments" element={<RequireStaff permission="payments.read"><AdminPayments /></RequireStaff>} />
            <Route path="claims" element={<RequireStaff permission="claims.read"><AdminClaims /></RequireStaff>} />
            <Route path="beneficiaries" element={<RequireStaff permission="beneficiaries.read"><AdminBeneficiaries /></RequireStaff>} />
            <Route path="products" element={<RequireStaff permission="products.read"><AdminProducts /></RequireStaff>} />
            <Route path="agents" element={<AdminAgents />} />
            <Route path="staff" element={<RequireStaff permission="staff.read"><AdminStaff /></RequireStaff>} />
            <Route path="support" element={<RequireStaff permission="support.read"><AdminSupport /></RequireStaff>} />
            <Route path="messages" element={<RequireStaff permission="support.read"><AdminMessages /></RequireStaff>} />
            <Route path="documents" element={<RequireStaff permission="documents.read"><AdminDocuments /></RequireStaff>} />
            <Route path="reports" element={<RequireStaff permission="reports.read"><AdminReports /></RequireStaff>} />
            <Route path="content" element={<RequireStaff permission="content.read"><AdminContent /></RequireStaff>} />
            <Route path="notifications" element={<AdminNotifications />} />
            <Route path="settings" element={<RequireStaff permission="settings.read"><AdminSettings /></RequireStaff>} />
            <Route path="audit-logs" element={<RequireStaff permission="audit.read"><AdminAuditLogs /></RequireStaff>} />
          </Route>

          {/* Agent */}
          <Route path="/agent" element={<RequireAgent><DashLayout variant="agent" /></RequireAgent>}>
            <Route index element={<Navigate to="/agent/dashboard" replace />} />
            <Route path="dashboard" element={<AgentDashboard />} />
            <Route path="customers" element={<AgentCustomers />} />
            <Route path="leads" element={<AgentLeads />} />
            <Route path="applications" element={<AgentApplications />} />
            <Route path="appointments" element={<AgentAppointments />} />
            <Route path="communications" element={<AgentCommunications />} />
            <Route path="reports" element={<AgentReports />} />
            <Route path="profile" element={<AgentProfile />} />
          </Route>

          <Route path="*" element={<PublicLayout />}>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
