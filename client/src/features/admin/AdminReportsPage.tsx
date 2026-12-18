import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  CreditCard,
  Download,
  FilterX,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import {
  formatINRFromPaise,
  type CommissionReportRow,
  type MemberReportRow,
  type PaymentReportRow,
  type ReferralReportRow,
  type ReportType,
} from '@magizh/shared';
import { fetchAdminReport, getAdminReportCsvUrl } from '../../services/adminApi';
import { Card } from '../../components/ui/Card';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { Button } from '../../components/ui/Button';
import { Alert } from '../../components/ui/Alert';

const REPORT_VIEWS: Array<{ id: ReportType; label: string; icon: React.ReactNode }> = [
  { id: 'members', label: 'Members', icon: <Users className="h-4 w-4" /> },
  { id: 'payments', label: 'Payments', icon: <CreditCard className="h-4 w-4" /> },
  { id: 'referrals', label: 'Referrals', icon: <BarChart3 className="h-4 w-4" /> },
  { id: 'commissions', label: 'Commissions', icon: <Wallet className="h-4 w-4" /> },
];

const STATUS_OPTIONS_BY_REPORT: Record<ReportType, Array<{ value: string; label: string }>> = {
  members: [
    { value: 'ALL', label: 'All Statuses' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'PENDING', label: 'Pending Approval' },
    { value: 'REJECTED', label: 'Rejected' },
    { value: 'SUSPENDED', label: 'Suspended' },
  ],
  payments: [
    { value: 'ALL', label: 'All Statuses' },
    { value: 'APPROVED', label: 'Approved' },
    { value: 'PENDING', label: 'Pending Verification' },
    { value: 'REJECTED', label: 'Rejected' },
  ],
  referrals: [
    { value: 'ALL', label: 'All Referred Statuses' },
    { value: 'ACTIVE', label: 'Active' },
    { value: 'PENDING', label: 'Pending Approval' },
    { value: 'REJECTED', label: 'Rejected' },
  ],
  commissions: [
    { value: 'ALL', label: 'All Entries' },
    { value: 'ELIGIBLE', label: 'Cut-Off Eligible (≤ 15th IST)' },
    { value: 'POST_CUTOFF', label: 'Post Cut-Off (0%)' },
    { value: 'APPLIED_TO_SAME_MONTH_INSTALLMENT', label: 'Applied to Same-Month Installment' },
    { value: 'ON_HOLD_PENDING_POLICY', label: 'On Hold (Pending Policy)' },
    { value: 'PENDING', label: 'Pending Adjustment' },
  ],
};

function formatShortDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function AdminReportsPage() {
  const [reportType, setReportType] = useState<ReportType>('payments');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [planId, setPlanId] = useState('ALL');
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const filterParams = {
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    planId,
    status,
    search,
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['admin-report', reportType, fromDate, toDate, planId, status, search],
    queryFn: () => fetchAdminReport(reportType, filterParams),
  });

  function handleSwitchReport(next: ReportType) {
    setReportType(next);
    setStatus('ALL');
    setExportMessage(null);
    setExportError(null);
  }

  function handleResetFilters() {
    setFromDate('');
    setToDate('');
    setPlanId('ALL');
    setStatus('ALL');
    setSearch('');
    setExportMessage(null);
    setExportError(null);
  }

  async function handleExportCsv() {
    setExporting(true);
    setExportMessage(null);
    setExportError(null);
    try {
      const url = getAdminReportCsvUrl(reportType, filterParams);
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(body.message ?? 'Could not export CSV report.');
      }
      const csvText = await res.text();
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = `magizh-chit-${reportType}-report.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(objectUrl);
      setExportMessage(`Exported ${reportType} report CSV reconciled from live database records.`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  }

  const memberColumns: DataColumn<MemberReportRow>[] = [
    {
      key: 'member',
      header: 'Member',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-brand-emerald">{r.memberCode}</p>
          <p className="font-medium text-brand-ink">{r.fullName}</p>
          <p className="text-xs text-brand-muted">{r.townCity}</p>
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Contact',
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono text-brand-ink">{r.mobile}</p>
          <p className="text-brand-muted break-all">{r.email}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'plans',
      header: 'Plans',
      align: 'right',
      render: (r) => (
        <span className="text-xs font-medium text-brand-ink">
          {r.activePlanCount} Active · {r.pendingPlanCount} Pending
        </span>
      ),
    },
    {
      key: 'approved',
      header: 'Approved Paid',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-brand-emerald tabular-currency">
          {formatINRFromPaise(r.totalApprovedPaymentsPaise)}
        </span>
      ),
    },
    {
      key: 'pending',
      header: 'Pending Review',
      align: 'right',
      render: (r) => (
        <span className="font-medium text-amber-700 tabular-currency">
          {formatINRFromPaise(r.totalPendingPaymentsPaise)}
        </span>
      ),
    },
    {
      key: 'registered',
      header: 'Registered',
      align: 'right',
      render: (r) => <span className="text-xs text-brand-muted">{formatShortDate(r.registeredAt)}</span>,
    },
  ];

  const paymentColumns: DataColumn<PaymentReportRow>[] = [
    {
      key: 'member',
      header: 'Member',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-brand-emerald">{r.memberCode}</p>
          <p className="font-medium text-brand-ink">{r.memberName}</p>
        </div>
      ),
    },
    {
      key: 'plan',
      header: 'Plan & Month',
      render: (r) => (
        <div>
          <p className="font-medium text-brand-ink">{r.planName}</p>
          <p className="text-xs text-brand-muted">
            Month {r.installmentMonth} · <span className="font-mono">{r.enrollmentCode}</span>
          </p>
        </div>
      ),
    },
    {
      key: 'utr',
      header: 'UTR / Ledger',
      render: (r) => (
        <div className="text-xs">
          <p className="font-mono text-brand-ink">{r.utrNumber}</p>
          <p className="font-mono text-[11px] text-brand-muted">
            {r.ledgerId ? `Ledger: ${r.ledgerId}` : 'Not posted to ledger'}
          </p>
        </div>
      ),
    },
    {
      key: 'submitted',
      header: 'Submitted',
      align: 'right',
      render: (r) => (
        <span className="font-medium text-brand-ink tabular-currency">
          {formatINRFromPaise(r.submittedAmountPaise)}
        </span>
      ),
    },
    {
      key: 'approved',
      header: 'Approved Ledger',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-brand-emerald tabular-currency">
          {r.approvedAmountPaise !== null ? formatINRFromPaise(r.approvedAmountPaise) : '—'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'date',
      header: 'Submitted Date',
      align: 'right',
      render: (r) => <span className="text-xs text-brand-muted">{formatShortDate(r.submittedAt)}</span>,
    },
  ];

  const referralColumns: DataColumn<ReferralReportRow>[] = [
    {
      key: 'referrer',
      header: 'Referring Leader',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-brand-emerald">{r.referrerMemberCode}</p>
          <p className="font-medium text-brand-ink">{r.referrerName}</p>
        </div>
      ),
    },
    {
      key: 'referred',
      header: 'Referred Member',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-brand-ink">{r.referredMemberCode}</p>
          <p className="text-xs text-brand-muted">{r.referredName}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Member Status',
      render: (r) => <StatusBadge status={r.referredStatus} />,
    },
    {
      key: 'payments',
      header: 'Approved Payments',
      align: 'right',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-brand-ink tabular-currency">
            {formatINRFromPaise(r.totalApprovedPaymentPaise)}
          </p>
          <p className="text-brand-muted">{r.approvedPaymentsCount} payment(s)</p>
        </div>
      ),
    },
    {
      key: 'commission',
      header: 'Commission Earned',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-brand-emerald tabular-currency">
          {formatINRFromPaise(r.totalCommissionEarnedPaise)}
        </span>
      ),
    },
    {
      key: 'linked',
      header: 'Linked Date',
      align: 'right',
      render: (r) => <span className="text-xs text-brand-muted">{formatShortDate(r.lockedAt)}</span>,
    },
  ];

  const commissionColumns: DataColumn<CommissionReportRow>[] = [
    {
      key: 'leader',
      header: 'Referring Leader',
      render: (r) => (
        <div>
          <p className="font-mono text-xs font-semibold text-brand-emerald">
            {r.referringMemberCode}
          </p>
          <p className="font-medium text-brand-ink">{r.referringMemberName}</p>
        </div>
      ),
    },
    {
      key: 'payer',
      header: 'Paying Member & Plan',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-brand-ink">
            {r.payingMemberName} ({r.payingMemberCode})
          </p>
          <p className="text-brand-muted">
            {r.planName} · M{r.paymentMonth} · Seq #{r.eligiblePaymentSeqNo}
          </p>
        </div>
      ),
    },
    {
      key: 'approvedPayment',
      header: 'Approved Payment',
      align: 'right',
      render: (r) => (
        <span className="font-medium text-brand-ink tabular-currency">
          {formatINRFromPaise(r.approvedPaymentPaise)}
        </span>
      ),
    },
    {
      key: 'rate',
      header: 'Tier / Cut-Off',
      align: 'right',
      render: (r) => (
        <div className="text-xs">
          <p className="font-semibold text-brand-ink">{(r.commissionRateBps / 100).toFixed(0)}%</p>
          <p className="text-brand-muted">
            {r.cutoffEligible ? `≤15th (${r.cutoffEvaluatedDateIst})` : `Post-15th (${r.cutoffEvaluatedDateIst})`}
          </p>
        </div>
      ),
    },
    {
      key: 'commission',
      header: 'Commission',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-brand-emerald tabular-currency">
          {formatINRFromPaise(r.commissionPaise)}
        </span>
      ),
    },
    {
      key: 'adjustment',
      header: 'Adjustment',
      render: (r) => (
        <span className="inline-flex rounded-full border border-brand-border bg-brand-cream px-2.5 py-0.5 text-[11px] font-semibold text-brand-ink">
          {r.adjustmentStatus.replace(/_/g, ' ')}
        </span>
      ),
    },
  ];

  const planOptions = data?.planOptions ?? [];

  return (
    <div className="space-y-6">
      {/* Header & CSV Export */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-brand-ink">Financial &amp; Operational Reports</h2>
          <p className="text-xs sm:text-sm text-brand-muted mt-0.5">
            Ledger-reconciled Member, Payment, Referral, and Commission reports with auditable CSV export.
          </p>
        </div>
        <Button
          variant="primary"
          onClick={handleExportCsv}
          disabled={exporting || isLoading}
          className="shrink-0"
        >
          <Download className="h-4 w-4" />
          {exporting ? 'Exporting CSV...' : 'Export CSV'}
        </Button>
      </div>

      {/* Report Dataset Selector */}
      <div className="flex flex-wrap items-center gap-2">
        {REPORT_VIEWS.map((view) => {
          const active = reportType === view.id;
          return (
            <button
              key={view.id}
              type="button"
              onClick={() => handleSwitchReport(view.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-control px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors ${
                active
                  ? 'bg-brand-forest text-white'
                  : 'border border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-cream'
              }`}
            >
              {view.icon}
              {view.label}
            </button>
          );
        })}
      </div>

      {exportMessage && <Alert tone="success" title="CSV Exported">{exportMessage}</Alert>}
      {exportError && <Alert tone="danger" title="Export Failed">{exportError}</Alert>}
      {isError && (
        <Alert tone="danger" title="Could not load report">
          {error instanceof Error ? error.message : 'Unable to fetch report data.'}
        </Alert>
      )}

      {/* Filter Bar */}
      <Card className="space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative">
            <label htmlFor="report-search" className="block text-xs font-medium text-brand-muted mb-1">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
              <input
                id="report-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Member ID, name, UTR..."
                className="w-full rounded-control border border-brand-border bg-brand-surface pl-9 pr-3 py-2 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="report-plan" className="block text-xs font-medium text-brand-muted mb-1">
              Chit Plan
            </label>
            <select
              id="report-plan"
              value={planId}
              onChange={(e) => setPlanId(e.target.value)}
              className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
            >
              <option value="ALL">All Plans</option>
              {planOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.planCode})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-status" className="block text-xs font-medium text-brand-muted mb-1">
              Status
            </label>
            <select
              id="report-status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
            >
              {STATUS_OPTIONS_BY_REPORT[reportType].map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="report-from" className="block text-xs font-medium text-brand-muted mb-1">
              From Date (IST)
            </label>
            <input
              id="report-from"
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="report-to" className="block text-xs font-medium text-brand-muted mb-1">
              To Date (IST)
            </label>
            <input
              id="report-to"
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-control border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-ink focus:border-brand-emerald focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-brand-border/60">
          <p className="text-xs text-brand-muted">
            {data
              ? `Showing ${data.rows.length} reconciled record${data.rows.length === 1 ? '' : 's'} · Generated ${new Date(data.generatedAt).toLocaleTimeString('en-IN')}`
              : 'Loading report records...'}
          </p>
          <Button variant="ghost" size="sm" onClick={handleResetFilters}>
            <FilterX className="h-3.5 w-3.5" />
            Reset Filters
          </Button>
        </div>
      </Card>

      {/* Reconciled KPI Summary Cards */}
      {data?.reportType === 'members' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Members in Report"
            value={String(data.summary.totalMembers)}
            helper={`${data.summary.activeMembers} active · ${data.summary.pendingMembers} pending`}
            tone="emerald"
          />
          <StatCard
            label="Active Plan Enrollments"
            value={String(data.summary.totalActiveEnrollments)}
            helper="Approved multi-plan seats"
          />
          <StatCard
            label="Approved Payments (Ledger)"
            value={formatINRFromPaise(data.summary.totalApprovedPaymentsPaise)}
            helper="Verified immutable ledger total"
            tone="emerald"
          />
          <StatCard
            label="Pending Payment Review"
            value={formatINRFromPaise(data.summary.totalPendingPaymentsPaise)}
            helper="Awaiting admin approval (separate)"
            tone="warning"
          />
        </div>
      )}

      {data?.reportType === 'payments' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Approved Ledger Total"
            value={formatINRFromPaise(data.summary.totalApprovedLedgerPaise)}
            helper={`${data.summary.approvedCount} verified ledger entry(s)`}
            tone="emerald"
          />
          <StatCard
            label="Pending Verification Total"
            value={formatINRFromPaise(data.summary.totalPendingSubmissionsPaise)}
            helper={`${data.summary.pendingCount} awaiting verification`}
            tone="warning"
          />
          <StatCard
            label="Rejected Submissions"
            value={formatINRFromPaise(data.summary.totalRejectedSubmissionsPaise)}
            helper={`${data.summary.rejectedCount} rejected submission(s)`}
          />
          <StatCard
            label="Total Submissions"
            value={String(data.summary.totalSubmissions)}
            helper="Filtered payment submissions"
          />
        </div>
      )}

      {data?.reportType === 'referrals' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Referral Relationships"
            value={String(data.summary.totalRelationships)}
            helper={`${data.summary.activeReferredMembers} active · ${data.summary.pendingReferredMembers} pending`}
            tone="emerald"
          />
          <StatCard
            label="Approved Payments by Referrals"
            value={String(data.summary.totalQualifyingPayments)}
            helper="Verified ledger entries"
          />
          <StatCard
            label="Total Commission Earned"
            value={formatINRFromPaise(data.summary.totalCommissionEarnedPaise)}
            helper="From immutable commission ledger"
            tone="emerald"
          />
          <StatCard
            label="Rule Safeguard"
            value="2% / 3% / 5%"
            helper="15th IST cut-off enforced"
            tone="gold"
          />
        </div>
      )}

      {data?.reportType === 'commissions' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Total Commission (Ledger)"
            value={formatINRFromPaise(data.summary.totalApprovedCommissionPaise)}
            helper={`${data.summary.eligibleEntries} eligible · ${data.summary.postCutoffZeroEntries} post-15th (0%)`}
            tone="emerald"
          />
          <StatCard
            label="Adjusted in Leader Installment"
            value={formatINRFromPaise(data.summary.adjustedCommissionPaise)}
            helper="Same-month installment deduction"
            tone="emerald"
          />
          <StatCard
            label="Pending Adjustment"
            value={formatINRFromPaise(data.summary.pendingCommissionPaise)}
            helper="Not yet deducted"
            tone="warning"
          />
          <StatCard
            label="Surplus Held for Review"
            value={formatINRFromPaise(data.summary.totalHeldSurplusPaise)}
            helper="Q3-Open (no unapproved payout)"
            tone="gold"
          />
        </div>
      )}

      {/* Report Data Table */}
      {isLoading ? (
        <Card className="py-10 text-center text-sm text-brand-muted">
          Generating reconciled report...
        </Card>
      ) : data?.reportType === 'members' ? (
        <DataTable
          columns={memberColumns}
          data={data.rows}
          rowKey={(r) => r.memberId}
          emptyMessage="No member records match the selected filters."
        />
      ) : data?.reportType === 'payments' ? (
        <DataTable
          columns={paymentColumns}
          data={data.rows}
          rowKey={(r) => r.submissionId}
          emptyMessage="No payment records match the selected filters."
        />
      ) : data?.reportType === 'referrals' ? (
        <DataTable
          columns={referralColumns}
          data={data.rows}
          rowKey={(r) => r.relationshipId}
          emptyMessage="No referral relationships match the selected filters."
        />
      ) : data?.reportType === 'commissions' ? (
        <DataTable
          columns={commissionColumns}
          data={data.rows}
          rowKey={(r) => r.commissionId}
          emptyMessage="No commission ledger entries match the selected filters."
        />
      ) : null}
    </div>
  );
}
