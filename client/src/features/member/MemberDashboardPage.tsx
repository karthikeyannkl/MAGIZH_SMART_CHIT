import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  FileSpreadsheet,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { fetchMemberDashboard } from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function MemberDashboardPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['member-dashboard'],
    queryFn: fetchMemberDashboard,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-28 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data?.dashboard) {
    return (
      <Alert tone="danger" title="Dashboard Unavailable">
        Unable to load your Member Dashboard right now. Please refresh.
      </Alert>
    );
  }

  const d = data.dashboard;

  return (
    <div className="space-y-6">
      {/* Member Identity Header Card */}
      <Card className="bg-brand-forest text-white border-brand-forest-light">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-brand-gold bg-brand-forest-light border border-brand-gold/40 px-2.5 py-0.5 rounded-full">
                {d.memberCode}
              </span>
              <StatusBadge status={d.accountStatus} labelOverride="Active Member" />
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">Welcome, {d.fullName}</h2>
            <p className="text-xs sm:text-sm text-white/75">
              Approved payments, pending verifications, and outstanding dues are displayed
              separately for complete financial accuracy.
            </p>
          </div>
          <Link
            to="/member/plans"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-brand-cta px-5 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors shrink-0"
          >
            View My Chit Plans
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </Card>

      {/* Strictly Separated Financial & Plan KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          label="Active Chit Plans"
          value={String(d.activePlanCount)}
          helper="Independently tracked enrollments"
          icon={<FileSpreadsheet className="h-4 w-4" />}
          tone="forest"
        />
        <StatCard
          label="Pending Activation Requests"
          value={String(d.pendingActivationCount)}
          helper="Awaiting Admin approval"
          icon={<Clock className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Total Approved Payments"
          value={<CurrencyDisplay paise={d.totalApprovedPaymentsPaise} />}
          helper="Official Admin-verified ledger credits"
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="emerald"
        />
        <StatCard
          label="Total Pending Payments"
          value={<CurrencyDisplay paise={d.totalPendingPaymentsPaise} />}
          helper="Submitted proofs awaiting Admin review (not yet credited)"
          icon={<CreditCard className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Total Outstanding Scheduled Amount"
          value={<CurrencyDisplay paise={d.totalOutstandingPaise} />}
          helper="Across all active enrollments minus approved credits"
          icon={<Wallet className="h-4 w-4" />}
          tone="gold"
        />
        <StatCard
          label="Account Security"
          value="Verified"
          helper={`Member ID ${d.memberCode} · Server-protected`}
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="neutral"
        />
      </section>

      {/* Next Payment Due Breakdown (Confirmed Q3 Display Rule) */}
      {d.nextPaymentDue ? (
        <Card featured className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-emerald">
                Next Scheduled Payment Due
              </p>
              <h3 className="text-lg font-bold text-brand-ink mt-0.5">
                {d.nextPaymentDue.planName} — Month {d.nextPaymentDue.monthNumber}
              </h3>
              <p className="text-xs text-brand-muted flex items-center gap-1.5 mt-0.5">
                <Calendar className="h-3.5 w-3.5" />
                {d.nextPaymentDue.dueDateLabel} · Enrollment {d.nextPaymentDue.enrollmentCode}
              </p>
            </div>
            <Link
              to="/member/payments"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-control bg-brand-cta px-5 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors shrink-0"
            >
              Proceed to Monthly Payment
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-control border border-brand-border bg-brand-cream/70 p-4">
            <div>
              <p className="text-xs text-brand-muted">Original Installment</p>
              <p className="mt-1 text-lg font-bold text-brand-ink">
                <CurrencyDisplay paise={d.nextPaymentDue.originalInstallmentPaise} />
              </p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Same-Month Commission Deduction</p>
              <p className="mt-1 text-lg font-bold text-brand-emerald">
                − <CurrencyDisplay paise={d.nextPaymentDue.commissionDeductionPaise} />
              </p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Net Amount Due</p>
              <p className="mt-1 text-lg font-bold text-brand-forest">
                <CurrencyDisplay paise={d.nextPaymentDue.netAmountDuePaise} />
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <Alert tone="info" title="No Active Payment Due">
          You have no active scheduled dues at the moment. Visit{' '}
          <Link to="/member/plans" className="font-semibold text-brand-emerald underline">
            My Chit Plans
          </Link>{' '}
          to view your plans or request activation for another plan.
        </Alert>
      )}
    </div>
  );
}
