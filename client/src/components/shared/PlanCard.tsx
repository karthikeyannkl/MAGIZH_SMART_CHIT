import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Calendar, CheckCircle2, Layers, Users } from 'lucide-react';
import type { PublicPlanSummary } from '@magizh/shared';
import { CurrencyDisplay } from '../shared/CurrencyDisplay';
import { StatusBadge } from '../ui/StatusBadge';
import { Card } from '../ui/Card';

interface PlanCardProps {
  plan: PublicPlanSummary;
  featured?: boolean;
}

/**
 * Displays every Blueprint Part 4 required card field:
 * Plan name, Monthly installment range, Number of months, Total scheduled contribution,
 * Plan description, Prize schedule summary, Important conditions, View Details & Activate CTAs.
 */
export function PlanCard({ plan, featured = false }: PlanCardProps) {
  const isFixedInstallment = plan.minInstallmentPaise === plan.maxInstallmentPaise;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="h-full"
    >
      <Card featured={featured} padding="none" className="flex h-full flex-col overflow-hidden">
        {/* Card Header */}
        <div className="border-b border-brand-border bg-brand-forest px-5 py-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-brand-gold/15 px-2.5 py-0.5 text-[11px] font-semibold text-brand-gold">
              <Layers className="h-3 w-3" />
              {plan.category}
            </span>
            <span className="font-mono text-xs text-white/75">{plan.planCode}</span>
          </div>
          <h3 className="text-lg font-bold text-white leading-snug">{plan.name}</h3>
        </div>

        {/* Financial Metrics Grid */}
        <div className="flex-1 p-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-control bg-brand-cream/80 border border-brand-border p-3.5">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-brand-muted">
                Monthly Installment
              </p>
              <p className="mt-1 text-base font-bold text-brand-ink">
                {isFixedInstallment ? (
                  <CurrencyDisplay paise={plan.minInstallmentPaise} />
                ) : (
                  <>
                    <CurrencyDisplay paise={plan.minInstallmentPaise} /> –{' '}
                    <CurrencyDisplay paise={plan.maxInstallmentPaise} />
                  </>
                )}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase tracking-wide text-brand-muted">
                Total Scheduled
              </p>
              <p className="mt-1 text-base font-bold text-brand-emerald">
                <CurrencyDisplay paise={plan.totalContributionPaise} />
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-brand-muted">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-emerald-soft px-2.5 py-1 text-brand-emerald">
              <Calendar className="h-3.5 w-3.5" />
              {plan.durationMonths} Months
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-cream px-2.5 py-1 text-brand-ink border border-brand-border">
              <Users className="h-3.5 w-3.5 text-brand-muted" />
              Max {plan.maxSeats} Seats
            </span>
            <StatusBadge status={plan.status} labelOverride="Published" />
          </div>

          <p className="text-sm text-brand-ink/85 leading-relaxed">{plan.shortDescription}</p>

          {/* Prize Schedule Summary */}
          <div className="rounded-control border border-brand-gold/40 bg-brand-gold-soft/65 px-3.5 py-2.5 text-xs text-brand-ink">
            <span className="font-semibold block text-brand-forest mb-0.5">
              Prize Schedule Summary
            </span>
            <span className="tabular-currency">{plan.prizeScheduleSummary}</span>
          </div>

          {/* Important Conditions */}
          {plan.importantConditions.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted">
                Key Conditions
              </p>
              <ul className="space-y-1.5">
                {plan.importantConditions.slice(0, 3).map((condition) => (
                  <li key={condition} className="flex items-start gap-2 text-xs text-brand-ink/85">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-brand-emerald mt-0.5" />
                    <span>{condition}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="border-t border-brand-border bg-brand-cream/40 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <Link
            to={`/plans/${plan.slug}`}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control border border-brand-border bg-brand-surface px-4 text-sm font-semibold text-brand-ink hover:border-brand-emerald/50 hover:bg-brand-cream transition-colors"
          >
            View Details
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            to={`/plans/${plan.slug}/activate`}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-control bg-brand-cta px-4 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors shadow-sm"
          >
            Activate Plan
          </Link>
        </div>
      </Card>
    </motion.div>
  );
}
