import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { fetchPublishedPlanDetail } from '../../services/publicApi';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

/**
 * Clean Phase 3 handoff screen so every "Activate Plan" CTA on the Public Website resolves
 * with full selected plan context before Phase 3 server-side Argon2id registration & Admin approval.
 */
export function PlanActivatePreviewPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { data: plan } = useQuery({
    queryKey: ['public-plan-detail', slug],
    queryFn: () => fetchPublishedPlanDetail(slug),
    enabled: Boolean(slug),
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14 space-y-6">
      <Link
        to={plan ? `/plans/${plan.slug}` : '/plans'}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-emerald hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Plan Details
      </Link>

      <Card className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-emerald">
              Plan Activation Request
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-brand-ink">
              {plan ? plan.name : 'Selected Chit Plan'}
            </h1>
            {plan && (
              <p className="mt-1 text-xs sm:text-sm text-brand-muted tabular-currency">
                {plan.durationMonths} Months · Total Scheduled Contribution:{' '}
                <CurrencyDisplay paise={plan.totalContributionPaise} className="font-semibold text-brand-ink" />
              </p>
            )}
          </div>
        </div>

        <Alert tone="info" title="Live Registration Activates in Phase 3">
          Per the approval-gated roadmap, server-side Argon2id password hashing, Member ID
          generation, optional Referral ID resolution, and Admin approval queues are implemented in{' '}
          <strong>Phase 3 (Registration &amp; Approval)</strong>. No dummy account creation is
          permitted in Phase 2.
        </Alert>

        <div className="space-y-2.5 text-sm text-brand-ink/85">
          <p className="font-semibold text-brand-ink">
            Fields collected when Phase 3 Registration goes live:
          </p>
          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {[
              'Full Name (Required)',
              'Mobile Number (Required)',
              'Town / City (Required)',
              'Email Address (Required)',
              'Password & Confirm Password (Required)',
              'Referral ID (Optional — never mandatory)',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2 text-xs sm:text-sm">
                <CheckCircle2 className="h-4 w-4 text-brand-emerald shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}
