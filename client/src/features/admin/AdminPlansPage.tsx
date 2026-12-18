import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Edit3, ExternalLink, FilePlus2, Globe, Layers, Lock, Users } from 'lucide-react';
import type { PlanStatus } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { fetchAdminPlans, updateAdminPlanStatus } from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function AdminPlansPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-plans'],
    queryFn: fetchAdminPlans,
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { id: string; status: PlanStatus; reason: string }) =>
      updateAdminPlanStatus(vars.id, vars.status, vars.reason),
    onSuccess: (res) => {
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['public-plans'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to update plan status.',
      });
    },
  });

  const plans = data?.plans ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-ink">Chit Plan Management</h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Create, edit (versioned), publish, or close chit plans. Published plans appear
            immediately on the Public Website without login.
          </p>
        </div>
        <Link
          to="/admin/plans/new"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-brand-cta px-5 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors shrink-0"
        >
          <FilePlus2 className="h-4 w-4" />
          Create New Plan
        </Link>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      {isLoading ? (
        <div className="h-56 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : isError ? (
        <Alert tone="danger">Unable to load chit plans.</Alert>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {plans.map((plan) => (
            <Card key={plan.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand-emerald bg-brand-emerald-soft px-2 py-0.5 rounded">
                      {plan.planCode}
                    </span>
                    <StatusBadge status={plan.status} />
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-cream border border-brand-border px-2.5 py-0.5 text-[11px] font-semibold text-brand-ink">
                      <Layers className="h-3 w-3 text-brand-muted" />v{plan.activeVersionNumber} (
                      {plan.versions.length} {plan.versions.length === 1 ? 'version' : 'versions'})
                    </span>
                  </div>
                  <span className="text-xs text-brand-muted">{plan.category}</span>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-brand-ink">{plan.name}</h3>
                  <p className="text-xs text-brand-muted mt-1 line-clamp-2">
                    {plan.shortDescription}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold border ${
                      plan.additionalBiddingEnabled
                        ? 'bg-brand-emerald-soft text-brand-emerald border-brand-emerald/30'
                        : 'bg-brand-surface text-brand-muted border-brand-border'
                    }`}
                  >
                    {plan.additionalBiddingEnabled && plan.additionalBiddingAmountPaise ? (
                      <>
                        Additional Bid: +<CurrencyDisplay paise={plan.additionalBiddingAmountPaise} />
                      </>
                    ) : (
                      'Additional Bid: OFF'
                    )}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold border ${
                      plan.referralCommissionEnabled
                        ? 'bg-brand-gold-soft text-brand-ink border-brand-gold/40'
                        : 'bg-brand-surface text-brand-muted border-brand-border'
                    }`}
                  >
                    {plan.referralCommissionEnabled
                      ? `Referral: 2% (Cut-off Day ${plan.referralCutoffDay ?? 15})`
                      : 'Referral: OFF'}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-control border border-brand-border bg-brand-cream/70 p-3 text-xs">
                  <div>
                    <p className="text-brand-muted">Months</p>
                    <p className="font-bold text-brand-ink mt-0.5 flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-brand-emerald" />
                      {plan.activeVersion.monthCount}
                    </p>
                  </div>
                  <div>
                    <p className="text-brand-muted">Total Scheduled</p>
                    <p className="font-bold text-brand-emerald mt-0.5">
                      <CurrencyDisplay paise={plan.activeVersion.totalContributionPaise} />
                    </p>
                  </div>
                  <div>
                    <p className="text-brand-muted">Total Prizes</p>
                    <p className="font-bold text-brand-ink mt-0.5">
                      <CurrencyDisplay paise={plan.activeVersion.totalPrizeSchedulePaise} />
                    </p>
                  </div>
                  <div>
                    <p className="text-brand-muted">Enrolled</p>
                    <p className="font-bold text-brand-ink mt-0.5 flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-brand-muted" />
                      {plan.enrolledCount} / {plan.maxSeats}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-border pt-3">
                <div className="flex flex-wrap gap-2">
                  <Link
                    to={`/admin/plans/${plan.id}/edit`}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-brand-border bg-brand-surface px-3.5 text-xs font-semibold text-brand-ink hover:bg-brand-cream"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    {plan.enrolledCount > 0 || plan.status === 'PUBLISHED'
                      ? 'Edit (New Version)'
                      : 'Edit Draft'}
                  </Link>

                  {plan.status === 'PUBLISHED' && (
                    <Link
                      to={`/plans/${plan.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-brand-border bg-brand-surface px-3.5 text-xs font-semibold text-brand-emerald hover:bg-brand-emerald-soft"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Public View
                    </Link>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {plan.status !== 'PUBLISHED' ? (
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({
                          id: plan.id,
                          status: 'PUBLISHED',
                          reason: 'Published to Public Website by Admin',
                        })
                      }
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Publish Live
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({
                          id: plan.id,
                          status: 'CLOSED',
                          reason: 'Closed for new enrollments by Admin',
                        })
                      }
                    >
                      <Lock className="h-3.5 w-3.5" />
                      Close Plan
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
