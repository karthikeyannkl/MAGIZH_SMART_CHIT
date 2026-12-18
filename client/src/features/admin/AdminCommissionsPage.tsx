import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck, Wallet } from 'lucide-react';
import type { LeaderAdjustmentView, ReferralCommissionLedgerView } from '@magizh/shared';
import { fetchAdminCommissions } from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function AdminCommissionsPage() {
  const [filter, setFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE' | 'ON_HOLD'>('ALL');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-commissions', filter],
    queryFn: () => fetchAdminCommissions(filter),
  });

  const commissions = data?.commissions ?? [];
  const adjustments = data?.adjustments ?? [];
  const summary = data?.summary;
  const policy = data?.policy;

  const commColumns: DataColumn<ReferralCommissionLedgerView>[] = [
    {
      key: 'paying',
      header: 'Paying Member',
      render: (c) => (
        <div className="text-xs">
          <span className="font-mono font-bold text-brand-emerald">{c.payingMemberCode}</span>
          <p className="font-semibold text-brand-ink">{c.payingMemberName}</p>
        </div>
      ),
    },
    {
      key: 'leader',
      header: 'Referring Leader',
      render: (c) => (
        <div className="text-xs">
          <span className="font-mono font-bold text-brand-forest">{c.referringMemberCode}</span>
          <p className="font-semibold text-brand-ink">{c.referringMemberName}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan & Month',
      render: (c) => (
        <div className="text-xs">
          <p className="font-semibold text-brand-ink">{c.planName}</p>
          <p className="text-brand-muted">
            Month {c.paymentMonth} · {c.cutoffEvaluatedDateIst}
          </p>
        </div>
      ),
    },
    {
      key: 'approved',
      header: 'Approved Amt',
      align: 'right',
      render: (c) => <CurrencyDisplay paise={c.approvedPaymentPaise} />,
    },
    {
      key: 'rate',
      header: 'Tier',
      align: 'right',
      render: (c) => (
        <span className="font-semibold text-xs tabular-currency">
          {(c.commissionRateBps / 100).toFixed(0)}%
          {c.cutoffEligible ? ` (Seq #${c.eligiblePaymentSeqNo})` : ' (After 15th)'}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Commission',
      align: 'right',
      render: (c) => (
        <CurrencyDisplay
          paise={c.commissionPaise}
          className={c.commissionPaise > 0 ? 'font-bold text-brand-emerald' : 'text-brand-muted'}
        />
      ),
    },
    {
      key: 'status',
      header: 'Adjustment',
      align: 'right',
      render: (c) => (
        <StatusBadge
          status={
            c.adjustmentStatus === 'APPLIED_TO_SAME_MONTH_INSTALLMENT' ? 'APPROVED' : 'PENDING'
          }
          labelOverride={
            c.adjustmentStatus === 'APPLIED_TO_SAME_MONTH_INSTALLMENT'
              ? c.cutoffEligible
                ? 'Applied Same Month'
                : '0% Cut-Off'
              : 'Held (Policy)'
          }
        />
      ),
    },
  ];

  const adjColumns: DataColumn<LeaderAdjustmentView>[] = [
    {
      key: 'plan',
      header: 'Leader Plan & Month',
      render: (a) => (
        <div className="text-xs">
          <p className="font-semibold text-brand-ink">{a.leaderPlanName}</p>
          <p className="font-mono text-brand-muted">
            {a.leaderEnrollmentCode} · Month {a.targetMonth}
          </p>
        </div>
      ),
    },
    {
      key: 'orig',
      header: 'Original Installment',
      align: 'right',
      render: (a) => <CurrencyDisplay paise={a.originalInstallmentPaise} className="font-semibold" />,
    },
    {
      key: 'ded',
      header: 'Commission Deduction',
      align: 'right',
      render: (a) => (
        <span className="font-bold text-brand-emerald">
          − <CurrencyDisplay paise={a.commissionDeductionPaise} />
        </span>
      ),
    },
    {
      key: 'net',
      header: 'Net Amount Due',
      align: 'right',
      render: (a) => <CurrencyDisplay paise={a.netAmountDuePaise} className="font-bold text-brand-forest" />,
    },
    {
      key: 'held',
      header: 'Surplus Held',
      align: 'right',
      render: (a) =>
        a.surplusHeldPaise > 0 ? (
          <CurrencyDisplay paise={a.surplusHeldPaise} className="font-semibold text-semantic-warning" />
        ) : (
          <span className="text-xs text-brand-muted">₹0</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-ink flex items-center gap-2">
            <Wallet className="h-5 w-5 text-brand-emerald" />
            Commission Management &amp; Leader Deductions
          </h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Immutable referral commission ledger generated strictly from Admin-approved payments.
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap shrink-0 gap-1.5">
          {(['ALL', 'ELIGIBLE', 'INELIGIBLE', 'ON_HOLD'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[36px] rounded-full px-3 text-xs font-semibold transition-colors ${
                filter === tab
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-surface border border-brand-border text-brand-ink hover:bg-brand-emerald-soft'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {summary && (
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="Total Commission Ledger Entries"
            value={String(summary.totalEntries)}
            icon={<ShieldCheck className="h-4 w-4" />}
            tone="forest"
          />
          <StatCard
            label="Total Calculated Commissions"
            value={<CurrencyDisplay paise={summary.totalCommissionPaise} />}
            helper="Confirmed 2% / 3% / 5% payment-sequence tiers"
            icon={<Wallet className="h-4 w-4" />}
            tone="emerald"
          />
          <StatCard
            label="Surplus Held Pending Policy"
            value={<CurrencyDisplay paise={summary.totalHeldSurplusPaise} />}
            helper="Zero unapproved carry-forward or auto-payout"
            tone="warning"
          />
        </section>
      )}

      {policy && (
        <Alert tone="info" title="Active Commission Policy Rules">
          Confirmed Tiers: <strong>1st = 2%, 2nd = 3%, 3rd+ = 5%</strong> · Cut-Off:{' '}
          <strong>15th IST (0% after)</strong> · Configurable Policy Switches:{' '}
          <code>{policy.sequenceScope}</code> · <code>{policy.cutoffDateBasis}</code> ·{' '}
          <code>{policy.surplusPolicy}</code> · <code>{policy.partialPaymentTrigger}</code>.
        </Alert>
      )}

      <section className="space-y-3">
        <h3 className="text-base font-bold text-brand-ink">Immutable Commission Ledger</h3>
        {isLoading ? (
          <div className="h-44 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
        ) : (
          <DataTable
            columns={commColumns}
            data={commissions}
            rowKey={(c) => c.id}
            emptyMessage="No commission ledger entries match this filter yet."
          />
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-bold text-brand-ink">
          Same-Month Leader Installment Deductions (Original − Deduction = Net Due)
        </h3>
        {adjustments.length === 0 ? (
          <Card className="text-center py-8 text-sm text-brand-muted">
            No leader installment deductions applied yet.
          </Card>
        ) : (
          <DataTable
            columns={adjColumns}
            data={adjustments}
            rowKey={(a) => `${a.leaderEnrollmentId}-${a.targetMonth}`}
          />
        )}
      </section>
    </div>
  );
}
