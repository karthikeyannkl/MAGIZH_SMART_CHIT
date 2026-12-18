import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Calendar, CheckCircle2, Clock, CreditCard, Wallet } from 'lucide-react';
import type { MemberPaymentHistoryItem, PublicMonthlyScheduleRow } from '@magizh/shared';
import { fetchMemberEnrollmentDetail } from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function MemberPlanDetailPage() {
  const { enrollmentId = '' } = useParams<{ enrollmentId: string }>();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['member-enrollment-detail', enrollmentId],
    queryFn: () => fetchMemberEnrollmentDetail(enrollmentId),
    enabled: Boolean(enrollmentId),
  });

  const scheduleColumns: DataColumn<PublicMonthlyScheduleRow>[] = [
    {
      key: 'month',
      header: 'Month',
      render: (r) => <span className="font-semibold">Month {r.monthNumber}</span>,
    },
    {
      key: 'due',
      header: 'Due Schedule',
      render: (r) => <span className="text-xs text-brand-muted">{r.dueDateLabel}</span>,
    },
    {
      key: 'installment',
      header: 'Installment',
      align: 'right',
      render: (r) => <CurrencyDisplay paise={r.installmentPaise} className="font-semibold" />,
    },
    {
      key: 'prize',
      header: 'Prize Schedule',
      align: 'right',
      render: (r) => (
        <CurrencyDisplay paise={r.prizePaise} className="font-semibold text-brand-emerald" />
      ),
    },
  ];

  const historyColumns: DataColumn<MemberPaymentHistoryItem>[] = [
    {
      key: 'month',
      header: 'Month',
      render: (r) => <span className="font-semibold">Month {r.paymentMonth}</span>,
    },
    {
      key: 'submitted',
      header: 'Submitted',
      align: 'right',
      render: (r) => <CurrencyDisplay paise={r.submittedAmountPaise} />,
    },
    {
      key: 'utr',
      header: 'UTR Reference',
      render: (r) => <span className="font-mono text-xs">{r.utrNumber}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      align: 'right',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'approved',
      header: 'Approved Amount',
      align: 'right',
      render: (r) =>
        r.approvedAmountPaise !== null ? (
          <CurrencyDisplay paise={r.approvedAmountPaise} className="font-semibold text-brand-emerald" />
        ) : (
          <span className="text-xs text-brand-muted">—</span>
        ),
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
        <div className="h-64 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      </div>
    );
  }

  if (isError || !data?.enrollment) {
    return (
      <div className="space-y-4">
        <Alert tone="danger" title="Plan Enrollment Not Found">
          This plan enrollment could not be found on your account.
        </Alert>
        <Link
          to="/member/plans"
          className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-brand-emerald px-5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to My Chit Plans
        </Link>
      </div>
    );
  }

  const enr = data.enrollment;

  return (
    <div className="space-y-6">
      <Link
        to="/member/plans"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-emerald hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to My Chit Plans
      </Link>

      <Card className="bg-brand-forest text-white border-brand-forest-light">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs text-brand-gold">{enr.enrollmentCode}</span>
              <StatusBadge
                status={enr.status === 'ACTIVE' ? 'ACTIVE' : 'CLOSED'}
                labelOverride={enr.status}
              />
              <span className="text-xs text-white/70">Locked Version v{enr.planVersionNumber}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold text-white">{enr.planName}</h2>
            <p className="text-xs sm:text-sm text-white/80">
              Current Month: <strong>Month {enr.currentMonth}</strong> of {enr.durationMonths}
            </p>
          </div>
          <Link
            to="/member/payments"
            className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-brand-cta px-5 text-sm font-semibold text-white hover:bg-brand-cta-dark transition-colors shrink-0"
          >
            Pay Monthly Installment
          </Link>
        </div>
      </Card>

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Current Month Installment"
          value={<CurrencyDisplay paise={enr.currentMonthInstallmentPaise} />}
          helper={`Month ${enr.currentMonth} of ${enr.durationMonths}`}
          icon={<Calendar className="h-4 w-4" />}
          tone="forest"
        />
        <StatCard
          label="Approved Contributions"
          value={<CurrencyDisplay paise={enr.totalApprovedPaidPaise} />}
          helper="Verified in official ledger"
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="emerald"
        />
        <StatCard
          label="Pending Verification"
          value={<CurrencyDisplay paise={enr.totalPendingPaidPaise} />}
          helper="Not yet credited"
          icon={<Clock className="h-4 w-4" />}
          tone="warning"
        />
        <StatCard
          label="Outstanding Amount"
          value={<CurrencyDisplay paise={enr.outstandingPaise} />}
          helper={`Total scheduled: ${(enr.totalScheduledPaise / 100).toLocaleString('en-IN')}`}
          icon={<Wallet className="h-4 w-4" />}
          tone="gold"
        />
      </section>

      {enr.currentMonthBreakdown && (
        <Card className="space-y-3">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-brand-emerald" />
            <h3 className="text-base font-bold text-brand-ink">
              Month {enr.currentMonthBreakdown.monthNumber} Payment Breakdown (
              {enr.currentMonthBreakdown.dueDateLabel})
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-control border border-brand-border bg-brand-cream/70 p-4">
            <div>
              <p className="text-xs text-brand-muted">Original Installment</p>
              <p className="mt-1 text-base font-bold text-brand-ink">
                <CurrencyDisplay paise={enr.currentMonthBreakdown.originalInstallmentPaise} />
              </p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Commission Deduction</p>
              <p className="mt-1 text-base font-bold text-brand-emerald">
                − <CurrencyDisplay paise={enr.currentMonthBreakdown.commissionDeductionPaise} />
              </p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Net Amount Due</p>
              <p className="mt-1 text-base font-bold text-brand-forest">
                <CurrencyDisplay paise={enr.currentMonthBreakdown.netAmountDuePaise} />
              </p>
            </div>
          </div>
        </Card>
      )}

      <section className="space-y-3">
        <h3 className="text-lg font-bold text-brand-ink">Plan-Specific Payment History</h3>
        <DataTable
          columns={historyColumns}
          data={enr.paymentHistory}
          rowKey={(r) => r.id}
          emptyMessage="No payments submitted yet for this plan enrollment."
        />
      </section>

      <section className="space-y-3">
        <h3 className="text-lg font-bold text-brand-ink">Published Month-by-Month Schedule</h3>
        <DataTable
          columns={scheduleColumns}
          data={enr.monthlySchedules}
          rowKey={(r) => String(r.monthNumber)}
        />
      </section>
    </div>
  );
}
