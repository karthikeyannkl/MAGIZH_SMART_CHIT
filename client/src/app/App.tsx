import { lazy, Suspense } from 'react';
import { MotionConfig } from 'motion/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout } from '../components/layout/PublicLayout';
import { HomePage } from '../features/public/HomePage';

// Route-level code splitting so Public, Member, and Admin portals load independently
const PlansPage = lazy(() =>
  import('../features/public/PlansPage').then((m) => ({ default: m.PlansPage })),
);
const PlanDetailPage = lazy(() =>
  import('../features/public/PlanDetailPage').then((m) => ({ default: m.PlanDetailPage })),
);
const PlanActivatePage = lazy(() =>
  import('../features/public/PlanActivatePage').then((m) => ({ default: m.PlanActivatePage })),
);
const HowItWorksPage = lazy(() =>
  import('../features/public/HowItWorksPage').then((m) => ({ default: m.HowItWorksPage })),
);
const BenefitsPage = lazy(() =>
  import('../features/public/BenefitsPage').then((m) => ({ default: m.BenefitsPage })),
);
const TermsPage = lazy(() =>
  import('../features/public/TermsPage').then((m) => ({ default: m.TermsPage })),
);
const ContactPage = lazy(() =>
  import('../features/public/ContactPage').then((m) => ({ default: m.ContactPage })),
);
const MemberLoginPage = lazy(() =>
  import('../features/auth/MemberLoginPage').then((m) => ({ default: m.MemberLoginPage })),
);
const ForgotPasswordPage = lazy(() =>
  import('../features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })),
);
const ResetPasswordPage = lazy(() =>
  import('../features/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);

const MemberLayout = lazy(() =>
  import('../components/layout/MemberLayout').then((m) => ({ default: m.MemberLayout })),
);
const MemberDashboardPage = lazy(() =>
  import('../features/member/MemberDashboardPage').then((m) => ({
    default: m.MemberDashboardPage,
  })),
);
const MemberPlansPage = lazy(() =>
  import('../features/member/MemberPlansPage').then((m) => ({ default: m.MemberPlansPage })),
);
const MemberPlanDetailPage = lazy(() =>
  import('../features/member/MemberPlanDetailPage').then((m) => ({
    default: m.MemberPlanDetailPage,
  })),
);
const MemberBankDetailsPage = lazy(() =>
  import('../features/member/MemberBankDetailsPage').then((m) => ({
    default: m.MemberBankDetailsPage,
  })),
);
const MemberProfilePage = lazy(() =>
  import('../features/member/MemberProfilePage').then((m) => ({ default: m.MemberProfilePage })),
);
const MemberSupportPage = lazy(() =>
  import('../features/member/MemberSupportPage').then((m) => ({ default: m.MemberSupportPage })),
);
const MemberReferralsPage = lazy(() =>
  import('../features/member/MemberReferralsPage').then((m) => ({
    default: m.MemberReferralsPage,
  })),
);
const MemberPaymentsPage = lazy(() =>
  import('../features/member/MemberPaymentsPage').then((m) => ({ default: m.MemberPaymentsPage })),
);
const MemberAllocationsPage = lazy(() =>
  import('../features/member/MemberAllocationsPage').then((m) => ({
    default: m.MemberAllocationsPage,
  })),
);
const MemberCommissionsPage = lazy(() =>
  import('../features/member/MemberSectionPages').then((m) => ({
    default: m.MemberCommissionsPage,
  })),
);
const MemberPaymentHistoryPage = lazy(() =>
  import('../features/member/MemberSectionPages').then((m) => ({
    default: m.MemberPaymentHistoryPage,
  })),
);

const AdminLoginPage = lazy(() =>
  import('../features/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })),
);
const AdminLayout = lazy(() =>
  import('../components/layout/AdminLayout').then((m) => ({ default: m.AdminLayout })),
);
const AdminDashboardPage = lazy(() =>
  import('../features/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);
const AdminPlansPage = lazy(() =>
  import('../features/admin/AdminPlansPage').then((m) => ({ default: m.AdminPlansPage })),
);
const AdminPlanBuilderPage = lazy(() =>
  import('../features/admin/AdminPlanBuilderPage').then((m) => ({
    default: m.AdminPlanBuilderPage,
  })),
);
const AdminActivationsPage = lazy(() =>
  import('../features/admin/AdminActivationsPage').then((m) => ({
    default: m.AdminActivationsPage,
  })),
);
const AdminMembersPage = lazy(() =>
  import('../features/admin/AdminMembersPage').then((m) => ({ default: m.AdminMembersPage })),
);
const AdminPaymentsPage = lazy(() =>
  import('../features/admin/AdminPaymentsPage').then((m) => ({ default: m.AdminPaymentsPage })),
);
const AdminAllocationsPage = lazy(() =>
  import('../features/admin/AdminAllocationsPage').then((m) => ({
    default: m.AdminAllocationsPage,
  })),
);
const AdminReferralsPage = lazy(() =>
  import('../features/admin/AdminReferralsPage').then((m) => ({ default: m.AdminReferralsPage })),
);
const AdminCommissionsPage = lazy(() =>
  import('../features/admin/AdminCommissionsPage').then((m) => ({
    default: m.AdminCommissionsPage,
  })),
);
const AdminReportsPage = lazy(() =>
  import('../features/admin/AdminReportsPage').then((m) => ({ default: m.AdminReportsPage })),
);
const AdminNotificationsPage = lazy(() =>
  import('../features/admin/AdminNotificationsPage').then((m) => ({
    default: m.AdminNotificationsPage,
  })),
);
const AdminAuditPage = lazy(() =>
  import('../features/admin/AdminAuditPage').then((m) => ({ default: m.AdminAuditPage })),
);
const AdminSettingsPage = lazy(() =>
  import('../features/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage })),
);
const DesignSystemShowcase = lazy(() =>
  import('../features/design-system/DesignSystemShowcase').then((m) => ({
    default: m.DesignSystemShowcase,
  })),
);
const PreviewDemoBanner =
  import.meta.env.MODE === 'preview'
    ? lazy(() =>
        import('../components/shared/PreviewDemoBanner').then((m) => ({
          default: m.PreviewDemoBanner,
        })),
      )
    : null;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function RouteFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center p-6">
      <p className="text-sm font-medium text-brand-muted">Loading MAGIZH SMART CHIT...</p>
    </div>
  );
}

// Uses '/chit' in default/production builds and '/' only in isolated '--mode preview' builds.
const routerBasename = import.meta.env.BASE_URL.replace(/\/+$/, '') || '/';

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename={routerBasename}>
          {PreviewDemoBanner && (
            <Suspense fallback={null}>
              <PreviewDemoBanner />
            </Suspense>
          )}
          <Suspense fallback={<RouteFallback />}>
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
          </Suspense>
        </BrowserRouter>
      </QueryClientProvider>
    </MotionConfig>
  );
}
