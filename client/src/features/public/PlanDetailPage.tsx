import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  IndianRupee,
  Layers,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { PublicMonthlyScheduleRow } from '@magizh/shared';
import { ApiError, fetchPublishedPlanDetail } from '../../services/publicApi';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

/**
 * Full Plan Details Page (100% public, no login required).
 * Displays all 12 Master Blueprint Part 4 items from the published plan API.
 */
export function PlanDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();

  const {
    data: plan,
    isLoading,
    error,
  } = useQuery({
    queryKey: ['public-plan-detail', slug],
    queryFn: () => fetchPublishedPlanDetail(slug),
    enabled: Boolean(slug),
  });

  const scheduleColumns: DataColumn<PublicMonthlyScheduleRow>[] = [
    {
      key: 'month',
      header: 'Month',
      render: (r) => <span className="font-semibold text-brand-ink">Month {r.monthNumber}</span>,
    },
    {
      key: 'due',
      header: 'Due Schedule',
      render: (r) => <span className="text-brand-muted text-xs sm:text-sm">{r.dueDateLabel}</span>,
    },
    {
      key: 'installment',
      header: 'Monthly Installment',
      align: 'right',
      render: (r) => (
        <CurrencyDisplay paise={r.installmentPaise} className="font-semibold text-brand-ink" />
      ),
    },
    {
      key: 'prize',
      header: 'Scheduled Prize / Benefit',
      align: 'right',
      render: (r) => (
        <CurrencyDisplay paise={r.prizePaise} className="font-bold text-brand-emerald" />
      ),
    },
    {
      key: 'notes',
      header: 'Special Benefit / Notes',
      render: (r) =>
        r.specialBenefit || r.description ? (
          <span className="text-xs text-brand-ink/85">{r.specialBenefit ?? r.description}</span>
        ) : (
          <span className="text-xs text-brand-muted">—</span>
        ),
    },
  ];

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-6">
        <div className="h-44 animate-pulse rounded-card bg-brand-forest/20" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-card bg-brand-surface" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-card bg-brand-surface" />
      </div>
    );
  }

  if (error || !plan) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 space-y-6">
        <Alert
          tone={isNotFound ? 'warning' : 'danger'}
          title={isNotFound ? 'Chit Plan Not Found' : 'Unable to Load Plan Details'}
        >
          {isNotFound
            ? 'This chit plan either does not exist or is not currently published for public viewing.'
            : 'An unexpected error occurred while fetching this plan. Please try again.'}
        </Alert>
        <Link
          to="/plans"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-brand-emerald px-5 text-sm font-semibold text-white hover:bg-brand-emerald-dark"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Available Plans
        </Link>
      </div>
    );
  }

  const isFixedInstallment = plan.minInstallmentPaise === plan.maxInstallmentPaise;

  return (
    <div className="pb-16 space-y-8">
      {/* Plan Header Banner */}
      <section className="bg-brand-forest text-white border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 sm:py-12 space-y-5">
          <Link
            to="/plans"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-gold hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Available Chit Plans
          </Link>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-3 max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-gold/15 px-3 py-0.5 text-xs font-semibold text-brand-gold">
                  <Layers className="h-3.5 w-3.5" />
                  {plan.category}
                </span>
                <span className="rounded-full border border-white/20 px-2.5 py-0.5 font-mono text-xs text-white/85">
                  {plan.planCode} · v{plan.versionNumber}
                </span>
                <StatusBadge status={plan.status} labelOverride="Published Plan" />
              </div>

              {/* 1. Plan Name */}
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
                {plan.name}
              </h1>

              {/* 2. Full Description */}
              <p className="text-sm sm:text-base text-white/85 leading-relaxed">
                {plan.fullDescription}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link
                to={`/plans/${plan.slug}/activate`}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-control bg-brand-cta px-6 text-base font-semibold text-white hover:bg-brand-cta-dark transition-colors shadow-sm"
              >
                Activate This Plan
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-8">
        {plan.isIllustrativeDevCatalog && (
          <Alert tone="info" title="Illustrative Development Schedule">
            This plan schedule is from the Phase 2 development API catalog for verification. In
            live operation, all installment and prize schedules come exclusively from Admin-published
            plans.
          </Alert>
        )}

        {/* Key Plan Summary Cards (3 & 6) */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Duration (Months)"
            value={`${plan.durationMonths} Months`}
            helper={`${plan.startDateLabel} → ${plan.endDateLabel}`}
            icon={<Calendar className="h-4 w-4" />}
            tone="forest"
          />
          <StatCard
            label="Monthly Installment Range"
            value={
              isFixedInstallment ? (
                <CurrencyDisplay paise={plan.minInstallmentPaise} />
              ) : (
                <>
                  <CurrencyDisplay paise={plan.minInstallmentPaise} /> –{' '}
                  <CurrencyDisplay paise={plan.maxInstallmentPaise} />
                </>
              )
            }
            helper="Month-by-month exact amounts below"
            icon={<IndianRupee className="h-4 w-4" />}
            tone="emerald"
          />
          <StatCard
            label="Total Scheduled Contribution"
            value={<CurrencyDisplay paise={plan.totalContributionPaise} />}
            helper="Sum of all active monthly installments"
            icon={<ShieldCheck className="h-4 w-4" />}
            tone="gold"
          />
          <StatCard
            label="Seat Capacity & Prize Range"
            value={`Max ${plan.maxSeats} Seats`}
            helper={plan.prizeScheduleSummary}
            icon={<Users className="h-4 w-4" />}
            tone="neutral"
          />
        </section>

        {/* 4 & 5. Month-by-Month Installment & Prize Schedule */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-brand-ink">
                Month-by-Month Installment &amp; Prize Schedule
              </h2>
              <p className="text-xs sm:text-sm text-brand-muted">
                Every installment and scheduled prize amount for all {plan.durationMonths} months,
                published openly with zero hidden terms.
              </p>
            </div>
            <span className="text-xs font-semibold text-brand-emerald">
              Plan Version v{plan.versionNumber}
            </span>
          </div>

          <DataTable
            columns={scheduleColumns}
            data={plan.monthlySchedules}
            rowKey={(r) => String(r.monthNumber)}
          />
        </section>

        {/* 7–11. Rules, Fees, Deadlines, Eligibility & Cancellation */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* 7. Applicable Fees & 9. Payment Deadlines */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                <Clock className="h-4 w-4" />
              </span>
              <h3 className="text-base font-semibold text-brand-ink">
                Applicable Fees &amp; Payment Deadlines
              </h3>
            </div>
            <div className="space-y-3 text-sm text-brand-ink/85 leading-relaxed">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted mb-1">
                  Applicable Fees
                </p>
                <p>{plan.applicableFees}</p>
              </div>
              <div className="border-t border-brand-border pt-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted mb-1">
                  Payment Deadlines &amp; Verification
                </p>
                <p>{plan.paymentDeadlines}</p>
              </div>
            </div>
          </Card>

          {/* 8. Allocation & Selection Rules */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-emerald-soft text-brand-emerald">
                <Scale className="h-4 w-4" />
              </span>
              <h3 className="text-base font-semibold text-brand-ink">
                Allocation &amp; Selection Rules
              </h3>
            </div>
            <ul className="space-y-2.5 text-sm text-brand-ink/85">
              {plan.allocationAndSelectionRules.map((rule) => (
                <li key={rule} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-emerald mt-0.5" />
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* 10. Prize Eligibility */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-gold-soft text-brand-ink border border-brand-gold/40">
                <Award className="h-4 w-4 text-brand-forest" />
              </span>
              <h3 className="text-base font-semibold text-brand-ink">Prize Eligibility</h3>
            </div>
            <ul className="space-y-2.5 text-sm text-brand-ink/85">
              {plan.prizeEligibility.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-brand-emerald mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* 11. Cancellation & Default Rules */}
          <Card className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-semantic-warning-soft text-semantic-warning">
                <ShieldAlert className="h-4 w-4" />
              </span>
              <h3 className="text-base font-semibold text-brand-ink">
                Cancellation &amp; Default Rules
              </h3>
            </div>
            <ul className="space-y-2.5 text-sm text-brand-ink/85">
              {plan.cancellationAndDefaultRules.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-semantic-warning mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        {/* 12. Plan Terms & Conditions */}
        <Card className="space-y-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-control bg-brand-forest text-brand-gold">
              <FileText className="h-4 w-4" />
            </span>
            <h3 className="text-base font-semibold text-brand-ink">Plan Terms &amp; Conditions</h3>
          </div>
          <ol className="list-decimal pl-5 space-y-2 text-sm text-brand-ink/85 leading-relaxed">
            {plan.termsAndConditions.map((term) => (
              <li key={term}>{term}</li>
            ))}
          </ol>
        </Card>

        {/* Bottom Sticky-Style Activation Callout */}
        <Card className="bg-brand-forest text-white border-brand-forest-light flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">Ready to request activation for {plan.name}?</h3>
            <p className="text-sm text-white/80">
              No prior login needed. Submit your registration request (Referral ID optional) for
              Admin review and activation.
            </p>
          </div>
          <Link
            to={`/plans/${plan.slug}/activate`}
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-control bg-brand-cta px-6 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors shrink-0"
          >
            Activate This Plan
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Card>
      </div>
    </div>
  );
}
