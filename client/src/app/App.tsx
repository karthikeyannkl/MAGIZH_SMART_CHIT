import { MotionConfig } from 'motion/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout } from '../components/layout/PublicLayout';
import { MemberLayout } from '../components/layout/MemberLayout';
import { AdminLayout } from '../components/layout/AdminLayout';
import { HomePage } from '../features/public/HomePage';
import { PlansPage } from '../features/public/PlansPage';
import { PlanDetailPage } from '../features/public/PlanDetailPage';
import { PlanActivatePage } from '../features/public/PlanActivatePage';
import { HowItWorksPage } from '../features/public/HowItWorksPage';
import { BenefitsPage } from '../features/public/BenefitsPage';
import { TermsPage } from '../features/public/TermsPage';
import { ContactPage } from '../features/public/ContactPage';
import { MemberLoginPage } from '../features/auth/MemberLoginPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { MemberDashboardPage } from '../features/member/MemberDashboardPage';
import { MemberPlansPage } from '../features/member/MemberPlansPage';
import { MemberPlanDetailPage } from '../features/member/MemberPlanDetailPage';
import { MemberBankDetailsPage } from '../features/member/MemberBankDetailsPage';
import { MemberProfilePage } from '../features/member/MemberProfilePage';
import { MemberSupportPage } from '../features/member/MemberSupportPage';
import { MemberReferralsPage } from '../features/member/MemberReferralsPage';
import { MemberPaymentsPage } from '../features/member/MemberPaymentsPage';
import { MemberAllocationsPage } from '../features/member/MemberAllocationsPage';
import {
  MemberCommissionsPage,
  MemberPaymentHistoryPage,
} from '../features/member/MemberSectionPages';
import { AdminLoginPage } from '../features/admin/AdminLoginPage';
import { AdminDashboardPage } from '../features/admin/AdminDashboardPage';
import { AdminPlansPage } from '../features/admin/AdminPlansPage';
import { AdminPlanBuilderPage } from '../features/admin/AdminPlanBuilderPage';
import { AdminActivationsPage } from '../features/admin/AdminActivationsPage';
import { AdminMembersPage } from '../features/admin/AdminMembersPage';
import { AdminPaymentsPage } from '../features/admin/AdminPaymentsPage';
import { AdminAllocationsPage } from '../features/admin/AdminAllocationsPage';
import { AdminReferralsPage } from '../features/admin/AdminReferralsPage';
import { AdminCommissionsPage } from '../features/admin/AdminCommissionsPage';
import { AdminReportsPage } from '../features/admin/AdminReportsPage';
import { AdminNotificationsPage } from '../features/admin/AdminNotificationsPage';
import { AdminAuditPage } from '../features/admin/AdminAuditPage';
import { AdminSettingsPage } from '../features/admin/AdminSettingsPage';
import { DesignSystemShowcase } from '../features/design-system/DesignSystemShowcase';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename="/chit">
          <Routes>
            {/* Public Website (100% accessible without login) */}
            <Route element={<PublicLayout />}>
              <Route index element={<HomePage />} />
              <Route path="plans" element={<PlansPage />} />
              <Route path="plans/:slug" element={<PlanDetailPage />} />
              <Route path="plans/:slug/activate" element={<PlanActivatePage />} />
              <Route path="how-it-works" element={<HowItWorksPage />} />
              <Route path="benefits" element={<BenefitsPage />} />
              <Route path="terms" element={<TermsPage />} />
              <Route path="contact" element={<ContactPage />} />
              <Route path="login" element={<MemberLoginPage />} />
              <Route path="forgot-password" element={<ForgotPasswordPage />} />
              <Route path="reset-password" element={<ResetPasswordPage />} />
            </Route>

            {/* Separate Protected Member Portal — Single Slide-Out Sidebar ONLY */}
            <Route path="member" element={<MemberLayout />}>
              <Route index element={<MemberDashboardPage />} />
              <Route path="plans" element={<MemberPlansPage />} />
              <Route path="plans/:enrollmentId" element={<MemberPlanDetailPage />} />
              <Route path="payments" element={<MemberPaymentsPage />} />
              <Route path="payment-history" element={<MemberPaymentHistoryPage />} />
              <Route path="allocations" element={<MemberAllocationsPage />} />
              <Route path="referrals" element={<MemberReferralsPage />} />
              <Route path="commissions" element={<MemberCommissionsPage />} />
              <Route path="bank-details" element={<MemberBankDetailsPage />} />
              <Route path="profile" element={<MemberProfilePage />} />
              <Route path="support" element={<MemberSupportPage />} />
            </Route>

            {/* Separate Protected Admin Portal — Single Slide-Out 14-Item Sidebar ONLY */}
            <Route path="admin/login" element={<AdminLoginPage />} />
            <Route path="admin" element={<AdminLayout />}>
              <Route index element={<AdminDashboardPage />} />
              <Route path="plans" element={<AdminPlansPage />} />
              <Route path="plans/new" element={<AdminPlanBuilderPage />} />
              <Route path="plans/:id/edit" element={<AdminPlanBuilderPage />} />
              <Route path="activations" element={<AdminActivationsPage />} />
              <Route path="members" element={<AdminMembersPage />} />
              <Route path="payments" element={<AdminPaymentsPage />} />
              <Route path="allocations" element={<AdminAllocationsPage />} />
              <Route path="referrals" element={<AdminReferralsPage />} />
              <Route path="commissions" element={<AdminCommissionsPage />} />
              <Route path="reports" element={<AdminReportsPage />} />
              <Route path="notifications" element={<AdminNotificationsPage />} />
              <Route path="audit" element={<AdminAuditPage />} />
              <Route path="settings" element={<AdminSettingsPage />} />
            </Route>

            {/* Internal Phase 1 Design System Reference */}
            <Route path="design-system" element={<DesignSystemShowcase />} />

            {/* Safe Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </MotionConfig>
  );
}
