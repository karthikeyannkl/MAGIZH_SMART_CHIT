import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, Eye } from 'lucide-react';
import type {
  MemberPaymentHistoryItem,
  ReferralCommissionLedgerView,
} from '@magizh/shared';
import {
  fetchMemberCommissions,
  fetchMemberPaymentHistory,
  getMemberPaymentProofUrl,
} from '../../services/memberApi';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { Modal } from '../../components/ui/Modal';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

export function MemberPaymentHistoryPage() {
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [previewItem, setPreviewItem] = useState<MemberPaymentHistoryItem | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['member-payment-history'],
    queryFn: fetchMemberPaymentHistory,
  });

  const rows = (data?.payments ?? []).filter(
    (p) => statusFilter === 'ALL' || p.status === statusFilter,
  );

  const columns: DataColumn<MemberPaymentHistoryItem>[] = [
    {
      key: 'plan',
      header: 'Plan & Month',
      render: (r) => (
        <div>
          <p className="font-semibold text-brand-ink">{r.planName}</p>
          <p className="text-xs text-brand-muted">
            Month {r.paymentMonth} · {new Date(r.submittedAt).toLocaleDateString('en-IN')}
          </p>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Submitted',
      align: 'right',
      render: (r) => <CurrencyDisplay paise={r.submittedAmountPaise} className="font-semibold" />,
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
          <CurrencyDisplay
            paise={r.approvedAmountPaise}
            className="font-bold text-brand-emerald"
          />
        ) : (
          <span className="text-xs text-brand-muted">—</span>
        ),
    },
    {
      key: 'remarks',
      header: 'Admin Remarks',
      render: (r) => <span className="text-xs text-brand-muted">{r.adminRemarks ?? '—'}</span>,
    },
    {
      key: 'proof',
      header: 'Proof',
      align: 'right',
      render: (r) => (
        <Button variant="secondary" size="sm" onClick={() => setPreviewItem(r)}>
          <Eye className="h-3.5 w-3.5" />
          Proof
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-brand-ink">Payment History</h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Complete record of submitted UPI proofs, UTRs, Admin remarks, and officially credited
            ledger entries.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(['ALL', 'PENDING', 'APPROVED', 'REJECTED'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`min-h-[36px] rounded-full px-3 text-xs font-semibold transition-colors ${
                statusFilter === tab
                  ? 'bg-brand-forest text-white'
                  : 'bg-brand-surface border border-brand-border text-brand-ink hover:bg-brand-emerald-soft'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="h-44 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : (
        <DataTable
          columns={columns}
          data={rows}
          rowKey={(r) => r.id}
          emptyMessage="No payment submissions match this filter yet."
        />
      )}

      <Modal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        size="lg"
        title={previewItem ? `Payment Proof — UTR ${previewItem.utrNumber}` : 'Payment Proof'}
        subtitle={
          previewItem
            ? `${previewItem.planName} · Month ${previewItem.paymentMonth} · Status: ${previewItem.status}`
            : undefined
        }
      >
        {previewItem && (
          <div className="space-y-3">
            <img
              src={getMemberPaymentProofUrl(previewItem.id)}
              alt={`Uploaded payment proof for UTR ${previewItem.utrNumber}`}
              className="max-h-[65vh] w-full rounded-control border border-brand-border bg-brand-cream/40 object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

export function MemberCommissionsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['member-commissions'],
    queryFn: fetchMemberCommissions,
  });

  const commissions = data?.commissions ?? [];
  const adjustments = data?.adjustments ?? [];

  const columns: DataColumn<ReferralCommissionLedgerView>[] = [
    {
      key: 'paying',
      header: 'Paying Member',
      render: (c) => (
        <div>
          <span className="font-mono text-xs font-bold text-brand-emerald">{c.payingMemberCode}</span>
          <p className="font-semibold text-brand-ink">{c.payingMemberName}</p>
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
      key: 'approvedPay',
      header: 'Approved Payment',
      align: 'right',
      render: (c) => <CurrencyDisplay paise={c.approvedPaymentPaise} />,
    },
    {
      key: 'rate',
      header: 'Rate',
      align: 'right',
      render: (c) => (
        <span className="font-semibold tabular-currency">
          {(c.commissionRateBps / 100).toFixed(0)}%
          {c.cutoffEligible ? ` (#${c.eligiblePaymentSeqNo})` : ' (After 15th)'}
        </span>
      ),
    },
    {
      key: 'commission',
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
      key: 'adjStatus',
      header: 'Adjustment Status',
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
                : '0% After Cut-Off'
              : 'On Hold (Policy)'
          }
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-brand-ink">Referral Commission Ledger</h2>
        <p className="text-xs sm:text-sm text-brand-muted">
          Immutable commission records generated strictly from qualifying Admin-approved referral
          payments (1st: 2% · 2nd: 3% · 3rd+: 5% · 15th IST monthly cut-off).
        </p>
      </div>

      {/* Same-Month Leader Installment Adjustments (Confirmed Q3 Display Rule) */}
      {adjustments.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-brand-muted">
            Same-Month Installment Deductions
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {adjustments.map((adj) => (
              <Card key={`${adj.leaderEnrollmentId}-${adj.targetMonth}`} featured className="space-y-3">
                <div>
                  <p className="font-mono text-xs text-brand-emerald font-semibold">
                    {adj.leaderEnrollmentCode} · Month {adj.targetMonth}
                  </p>
                  <h4 className="text-base font-bold text-brand-ink">{adj.leaderPlanName}</h4>
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-control border border-brand-border bg-brand-cream/70 p-3 text-xs">
                  <div>
                    <p className="text-brand-muted">Original</p>
                    <p className="font-bold text-brand-ink mt-0.5 text-sm">
                      <CurrencyDisplay paise={adj.originalInstallmentPaise} />
                    </p>
                  </div>
                  <div>
                    <p className="text-brand-muted">Deduction</p>
                    <p className="font-bold text-brand-emerald mt-0.5 text-sm">
                      − <CurrencyDisplay paise={adj.commissionDeductionPaise} />
                    </p>
                  </div>
                  <div>
                    <p className="text-brand-muted">Net Due</p>
                    <p className="font-bold text-brand-forest mt-0.5 text-sm">
                      <CurrencyDisplay paise={adj.netAmountDuePaise} />
                    </p>
                  </div>
                </div>
                {adj.surplusHeldPaise > 0 && (
                  <p className="text-xs text-semantic-warning font-medium">
                    Surplus held pending policy review:{' '}
                    <CurrencyDisplay paise={adj.surplusHeldPaise} />
                  </p>
                )}
              </Card>
            ))}
          </div>
        </section>
      )}

      {isLoading ? (
        <div className="h-44 animate-pulse rounded-card bg-brand-surface border border-brand-border" />
      ) : (
        <DataTable
          columns={columns}
          data={commissions}
          rowKey={(c) => c.id}
          emptyMessage="No commission ledger entries recorded yet. Commissions are generated automatically when referred members’ qualifying payments are approved by Admin."
        />
      )}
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
