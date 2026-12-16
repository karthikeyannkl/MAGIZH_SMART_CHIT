import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, CreditCard, Wallet } from 'lucide-react';
import type { MemberPaymentHistoryItem } from '@magizh/shared';
import { fetchMemberPaymentHistory, fetchMemberPlans } from '../../services/memberApi';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function MemberPaymentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['member-plans'],
    queryFn: fetchMemberPlans,
  });

  const enrollments = data?.enrollments ?? [];
  const [selectedId, setSelectedId] = useState<string>('');
  const activeEnrollment =
    enrollments.find((e) => e.id === selectedId) ?? enrollments[0] ?? null;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Monthly Payments</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Review your Original Installment, Same-Month Commission Deduction, and Net Amount Due
          separately before initiating a manual UPI payment.
        </p>
      </div>

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : !activeEnrollment ? (
        <Alert tone="info">You have no active chit plans requiring payment right now.</Alert>
      ) : (
        <Card className="space-y-5">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="payment-plan-select" className="text-sm font-medium text-brand-ink">
              Select Active Chit Plan
            </label>
            <select
              id="payment-plan-select"
              value={activeEnrollment.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="min-h-[44px] rounded-control border border-brand-border bg-brand-surface px-3.5 text-sm text-brand-ink focus:border-brand-emerald"
            >
              {enrollments.map((enr) => (
                <option key={enr.id} value={enr.id}>
                  {enr.planName} ({enr.enrollmentCode}) — Month {enr.currentMonth}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-control border border-brand-border bg-brand-cream/70 p-4">
            <div>
              <p className="text-xs text-brand-muted">Original Installment</p>
              <p className="mt-1 text-lg font-bold text-brand-ink">
                <CurrencyDisplay paise={activeEnrollment.currentMonthInstallmentPaise} />
              </p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Commission Deduction</p>
              <p className="mt-1 text-lg font-bold text-brand-emerald">
                − <CurrencyDisplay paise={0} />
              </p>
            </div>
            <div>
              <p className="text-xs text-brand-muted">Net Amount Due</p>
              <p className="mt-1 text-lg font-bold text-brand-forest">
                <CurrencyDisplay paise={activeEnrollment.currentMonthInstallmentPaise} />
              </p>
            </div>
          </div>

          <Alert tone="info" title="Manual UPI Launch & Proof Verification Activate in Phase 6">
            <span className="inline-flex items-center gap-1.5">
              <CreditCard className="h-4 w-4 text-brand-emerald shrink-0" />
              Amount entry, UPI intent launch, private screenshot upload, UTR submission, and Admin
              atomic ledger verification are delivered in <strong>Phase 6 (Payment System)</strong>.
              No automatic bank debit ever occurs.
            </span>
          </Alert>
        </Card>
      )}
    </div>
  );
}

export function MemberPaymentHistoryPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['member-payment-history'],
    queryFn: fetchMemberPaymentHistory,
  });

  const columns: DataColumn<MemberPaymentHistoryItem>[] = [
    {
      key: 'plan',
      header: 'Plan Name',
      render: (r) => <span className="font-semibold text-brand-ink">{r.planName}</span>,
    },
    {
      key: 'month',
      header: 'Month',
      render: (r) => <span>Month {r.paymentMonth}</span>,
    },
    {
      key: 'amount',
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
      header: 'Approval Status',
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
    {
      key: 'remarks',
      header: 'Admin Remarks',
      render: (r) => <span className="text-xs text-brand-muted">{r.adminRemarks ?? '—'}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Payment History</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Complete record of all submitted UPI proofs, UTRs, Admin remarks, and officially verified
          credits.
        </p>
      </div>

      {isLoading ? (
        <div className="h-44 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : (
        <DataTable
          columns={columns}
          data={data?.payments ?? []}
          rowKey={(r) => r.id}
          emptyMessage="No payment submissions recorded yet. Submitted proofs and Admin-approved ledger entries will appear here."
        />
      )}
    </div>
  );
}

export function MemberCommissionsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Referral Commission Ledger</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Immutable commission records generated strictly from qualifying Admin-approved referral
          payments (2% / 3% / 5% payment-sequence tiers · 15th monthly cut-off).
        </p>
      </div>

      <Card className="space-y-3 py-8 text-center">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-card bg-brand-emerald-soft text-brand-emerald mx-auto">
          <Wallet className="h-5 w-5" />
        </span>
        <h3 className="text-base font-bold text-brand-ink">No Commission Entries Yet</h3>
        <p className="text-xs sm:text-sm text-brand-muted max-w-lg mx-auto">
          Once your referred members’ qualifying monthly payments are verified and approved by the
          Administrator (Phase 6 &amp; Phase 7), every immutable commission entry and same-month
          deduction will be logged here.
        </p>
      </Card>
    </div>
  );
}

export function MemberAllocationsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Seat / Prize Allocation</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          View plan-specific seat eligibility, submit allocation requests, and track official Admin
          decisions.
        </p>
      </div>

      <Card className="space-y-3 py-8 text-center">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-card bg-brand-gold-soft text-brand-forest border border-brand-gold/40 mx-auto">
          <Award className="h-5 w-5" />
        </span>
        <h3 className="text-base font-bold text-brand-ink">Allocation Requests Open in Phase 8</h3>
        <p className="text-xs sm:text-sm text-brand-muted max-w-lg mx-auto">
          Seat &amp; prize allocation eligibility verification, request submission, and Admin
          allocation history will activate in <strong>Phase 8</strong> strictly according to your
          confirmed plan rules.
        </p>
      </Card>
    </div>
  );
}
