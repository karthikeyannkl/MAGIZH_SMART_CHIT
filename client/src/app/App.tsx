import { MotionConfig } from 'motion/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PublicLayout } from '../components/layout/PublicLayout';
import { HomePage } from '../features/public/HomePage';
import { PlansPage } from '../features/public/PlansPage';
import { PlanDetailPage } from '../features/public/PlanDetailPage';
import { HowItWorksPage } from '../features/public/HowItWorksPage';
import { BenefitsPage } from '../features/public/BenefitsPage';
import { TermsPage } from '../features/public/TermsPage';
import { ContactPage } from '../features/public/ContactPage';
import { PlanActivatePreviewPage } from '../features/public/PlanActivatePreviewPage';
import { MemberLoginPreviewPage } from '../features/public/MemberLoginPreviewPage';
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
              <Route path="plans/:slug/activate" element={<PlanActivatePreviewPage />} />
              <Route path="how-it-works" element={<HowItWorksPage />} />
              <Route path="benefits" element={<BenefitsPage />} />
              <Route path="terms" element={<TermsPage />} />
              <Route path="contact" element={<ContactPage />} />
              <Route path="login" element={<MemberLoginPreviewPage />} />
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
