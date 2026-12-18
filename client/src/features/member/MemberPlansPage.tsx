import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Calendar, Layers, Plus, ShieldCheck } from 'lucide-react';
import type { PublicPlanSummary } from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import { fetchMemberPlans, requestAdditionalMemberPlan } from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

/**
 * Multi-Plan Membership screen (Blueprint Part 6 & Part 7):
 * - Shows every active plan as a separate card opening its dedicated dashboard.
 * - Shows pending activation requests cleanly.
 * - Allows requesting additional published plans under the SAME Member Account.
 */
export function MemberPlansPage() {
  const queryClient = useQueryClient();
  const [browseOpen, setBrowseOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; text: string } | null>(
    null,
  );

  const { data, isLoading, isError } = useQuery({
    queryKey: ['member-plans'],
    queryFn: fetchMemberPlans,
  });

  const requestPlanMutation = useMutation({
    mutationFn: (planSlug: string) => requestAdditionalMemberPlan({ planSlug }),
    onSuccess: (res) => {
      setBrowseOpen(false);
      setFeedback({ tone: 'success', text: res.message });
      void queryClient.invalidateQueries({ queryKey: ['member-plans'] });
      void queryClient.invalidateQueries({ queryKey: ['member-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['member-session'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'danger',
        text: err instanceof ApiError ? err.message : 'Unable to submit plan activation request.',
      });
    },
  });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {[1, 2].map((n) => (
          <div key={n} className="h-56 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
        ))}
      </div>
    );
  }

  if (isError || !data) {
    return (
      <Alert tone="danger" title="Unable to Load Chit Plans">
        Could not fetch your chit plan enrollments. Please try again.
      </Alert>
    );
  }

  const { enrollments, pendingRequests, availablePlans } = data;
  const pendingPlanIds = new Set(pendingRequests.map((r) => r.planId));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-ink">My Chit Plans</h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Each active plan has its own independent schedule, payment history, and ledger under
            your single Member Account.
          </p>
        </div>
        <Button variant="cta" onClick={() => setBrowseOpen(true)}>
          <Plus className="h-4 w-4" />
          Request Another Plan
        </Button>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.text}</Alert>}

      {/* Active Enrollments */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-brand-muted">
          Active Enrollments ({enrollments.length})
        </h3>
        {enrollments.length === 0 ? (
          <Card className="text-center py-8 space-y-2">
            <p className="text-sm font-medium text-brand-ink">No active plans yet.</p>
            <p className="text-xs text-brand-muted">
              Request activation for any published chit plan above.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {enrollments.map((enr) => (
              <Card key={enr.id} padding="none" className="overflow-hidden flex flex-col">
                <div className="bg-brand-forest px-5 py-4 text-white flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs text-brand-gold">{enr.enrollmentCode}</p>
                    <h4 className="text-base sm:text-lg font-bold text-white mt-0.5">
                      {enr.planName}
                    </h4>
                  </div>
                  <StatusBadge
                    status={enr.status === 'ACTIVE' ? 'ACTIVE' : 'CLOSED'}
                    labelOverride={enr.status}
                  />
                </div>

                <div className="p-5 flex-1 space-y-4">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-brand-muted">
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-emerald-soft px-2.5 py-0.5 font-semibold text-brand-emerald">
                      <Calendar className="h-3.5 w-3.5" />
                      Month {enr.currentMonth} of {enr.durationMonths}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-cream border border-brand-border px-2.5 py-0.5 text-brand-ink">
                      <Layers className="h-3.5 w-3.5 text-brand-muted" />
                      Version v{enr.planVersionNumber}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-control border border-brand-border bg-brand-cream/70 p-3.5 text-xs">
                    <div>
                      <p className="text-brand-muted">Approved Contributions</p>
                      <p className="mt-1 text-base font-bold text-brand-emerald">
                        <CurrencyDisplay paise={enr.totalApprovedPaidPaise} />
                      </p>
                    </div>
                    <div>
                      <p className="text-brand-muted">Outstanding Scheduled</p>
                      <p className="mt-1 text-base font-bold text-brand-ink">
                        <CurrencyDisplay paise={enr.outstandingPaise} />
                      </p>
                    </div>
                    <div>
                      <p className="text-brand-muted">Current Month Amount</p>
                      <p className="mt-1 text-sm font-semibold text-brand-ink">
                        <CurrencyDisplay paise={enr.currentMonthInstallmentPaise} />
                      </p>
                    </div>
                    <div>
                      <p className="text-brand-muted">Pending Verification</p>
                      <p className="mt-1 text-sm font-semibold text-semantic-warning">
                        <CurrencyDisplay paise={enr.totalPendingPaidPaise} />
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-brand-border bg-brand-cream/40 px-5 py-3.5 flex items-center justify-between gap-2">
                  <Link
                    to={`/member/plans/${enr.id}`}
                    className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-control bg-brand-emerald px-4 text-sm font-semibold text-white hover:bg-brand-emerald-dark transition-colors"
                  >
                    Open Plan Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Pending Additional Plan Requests */}
      {pendingRequests.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-brand-muted">
            Pending Activation Requests ({pendingRequests.length})
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {pendingRequests.map((req) => (
              <Card key={req.id} className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <StatusBadge status="PENDING" labelOverride="Pending Admin Approval" />
                  <h4 className="text-base font-bold text-brand-ink pt-1">{req.planName}</h4>
                  <p className="text-xs text-brand-muted">
                    {req.planCode} · {req.durationMonths} Months · Requested{' '}
                    {new Date(req.createdAt).toLocaleDateString('en-IN')}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Browse & Request Additional Plan Modal */}
      <Modal
        open={browseOpen}
        onClose={() => setBrowseOpen(false)}
        title="Request Additional Chit Plan"
        subtitle="Added under your existing Member Account — existing active plans remain unaffected."
      >
        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          {availablePlans.map((plan: PublicPlanSummary) => {
            const hasPending = pendingPlanIds.has(plan.id);
            return (
              <div
                key={plan.id}
                className="rounded-control border border-brand-border bg-brand-cream/50 p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-mono text-brand-emerald font-semibold">
                      {plan.planCode} · {plan.durationMonths} Months
                    </p>
                    <h4 className="text-sm font-bold text-brand-ink">{plan.name}</h4>
                  </div>
                  <CurrencyDisplay
                    paise={plan.totalContributionPaise}
                    className="text-sm font-bold text-brand-forest"
                  />
                </div>
                <p className="text-xs text-brand-muted">{plan.prizeScheduleSummary}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Link
                    to={`/plans/${plan.slug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-semibold text-brand-emerald hover:underline"
                  >
                    Inspect Full Schedule
                  </Link>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={hasPending || requestPlanMutation.isPending}
                    onClick={() => requestPlanMutation.mutate(plan.slug)}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {hasPending ? 'Already Pending' : 'Request Activation'}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Modal>
    </div>
  );
}
