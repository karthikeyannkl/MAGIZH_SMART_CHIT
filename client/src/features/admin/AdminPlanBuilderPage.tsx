import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Calculator,
  Eye,
  Plus,
  Save,
  Send,
  Trash2,
} from 'lucide-react';
import {
  adminUpsertPlanSchema,
  computeScheduleTotals,
  paiseToRupees,
  rupeesToPaise,
  type PlanStatus,
} from '@magizh/shared';
import { ApiError } from '../../services/publicApi';
import {
  createAdminPlan,
  fetchAdminPlanById,
  updateAdminPlan,
} from '../../services/adminApi';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataColumn } from '../../components/ui/DataTable';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatCard } from '../../components/ui/StatCard';
import { CurrencyDisplay } from '../../components/shared/CurrencyDisplay';

interface EditableMonthRow {
  uid: string;
  monthNumber: number;
  installmentRupees: string;
  prizeRupees: string;
  dueDateLabel: string;
  specialBenefit: string;
  description: string;
  isActive: boolean;
}

function generateMonthRows(
  count: number,
  defaultInstallment = 5000,
  defaultPrize = 50000,
): EditableMonthRow[] {
  return Array.from({ length: count }, (_, idx) => {
    const m = idx + 1;
    return {
      uid: `m_${m}_${Math.random().toString(36).slice(2, 7)}`,
      monthNumber: m,
      installmentRupees: String(defaultInstallment),
      prizeRupees: String(defaultPrize + idx * 1000),
      dueDateLabel: `Month ${m} · 10th`,
      specialBenefit: '',
      description: '',
      isActive: true,
    };
  });
}

/**
 * Advanced Dynamic Chit Plan & Monthly Schedule Builder (Blueprint Part 9):
 * - Supports 10, 12, 15, 20, or custom month durations
 * - Add / Edit / Delete individual month rows dynamically
 * - Independent Installment, Prize, Due Date, Benefit, Description, Active status per month
 * - Live exact-paise automatic calculations + Preview before Publishing
 * - Automatic immutable Plan Versioning when editing published/enrolled plans
 */
export function AdminPlanBuilderPage() {
  const { id } = useParams<{ id?: string }>();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: existingData, isLoading: loadingExisting } = useQuery({
    queryKey: ['admin-plan-detail', id],
    queryFn: () => fetchAdminPlanById(id!),
    enabled: isEditMode,
  });

  const [name, setName] = useState('');
  const [planCode, setPlanCode] = useState('');
  const [category, setCategory] = useState('Festival & Seasonal');
  const [shortDescription, setShortDescription] = useState('');
  const [fullDescription, setFullDescription] = useState('');
  const [maxSeats, setMaxSeats] = useState('25');
  const [startDateLabel, setStartDateLabel] = useState('1st of Active Cycle');
  const [endDateLabel, setEndDateLabel] = useState('Final Cycle Settlement');
  const [upiId, setUpiId] = useState('magizhchit@upi');
  const [applicableFees, setApplicableFees] = useState(
    'No separate joining fee. Applicable charges, if any, are disclosed before enrollment.',
  );
  const [paymentDeadlines, setPaymentDeadlines] = useState(
    'Monthly installments are due by the 10th of each cycle month. Manual UPI screenshot & UTR verification by Admin is mandatory.',
  );
  const [termsText, setTermsText] = useState(
    'All installment and prize figures reflect this Admin-published plan version.\nOfficial ledger updates occur only upon Admin verification of uploaded UPI screenshot and UTR.\nPublished plan schedules are version-locked for enrolled members.',
  );
  const [changeReason, setChangeReason] = useState('');
  const [additionalBiddingEnabled, setAdditionalBiddingEnabled] = useState(false);
  const [additionalBiddingAmountRupees, setAdditionalBiddingAmountRupees] = useState('1000');
  const [referralCommissionEnabled, setReferralCommissionEnabled] = useState(true);
  const [referralCutoffDay, setReferralCutoffDay] = useState('15');
  const [customMonthCount, setCustomMonthCount] = useState('10');
  const [rows, setRows] = useState<EditableMonthRow[]>(() => generateMonthRows(10, 5000, 50000));

  const [previewOpen, setPreviewOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  // Populate form when editing an existing plan
  useEffect(() => {
    const plan = existingData?.plan;
    if (!plan) return;
    setName(plan.name);
    setPlanCode(plan.planCode);
    setCategory(plan.category);
    setShortDescription(plan.shortDescription);
    setFullDescription(plan.fullDescription);
    setMaxSeats(String(plan.maxSeats));
    setStartDateLabel(plan.startDateLabel);
    setEndDateLabel(plan.endDateLabel);
    setUpiId(plan.upiId);
    setApplicableFees(plan.applicableFees);
    setPaymentDeadlines(plan.paymentDeadlines);
    setTermsText(plan.termsAndConditions.join('\n'));
    setAdditionalBiddingEnabled(Boolean(plan.additionalBiddingEnabled));
    setAdditionalBiddingAmountRupees(
      plan.additionalBiddingAmountPaise
        ? String(paiseToRupees(plan.additionalBiddingAmountPaise))
        : '1000',
    );
    setReferralCommissionEnabled(Boolean(plan.referralCommissionEnabled));
    setReferralCutoffDay(String(plan.referralCutoffDay ?? 15));
    setCustomMonthCount(String(plan.activeVersion.monthlySchedules.length));
    setRows(
      plan.activeVersion.monthlySchedules.map((r) => ({
        uid: `ex_${r.monthNumber}_${Math.random().toString(36).slice(2, 6)}`,
        monthNumber: r.monthNumber,
        installmentRupees: String(paiseToRupees(r.installmentPaise)),
        prizeRupees: String(paiseToRupees(r.prizePaise)),
        dueDateLabel: r.dueDateLabel,
        specialBenefit: r.specialBenefit ?? '',
        description: r.description ?? '',
        isActive: r.isActive,
      })),
    );
  }, [existingData]);

  const mustVersion =
    isEditMode &&
    Boolean(
      existingData?.plan &&
        (existingData.plan.enrolledCount > 0 || existingData.plan.status === 'PUBLISHED'),
    );

  // Live exact-paise calculations
  const liveTotals = useMemo(() => {
    const parsedRows = rows.map((r) => ({
      installmentPaise: Number.isFinite(Number(r.installmentRupees)) && Number(r.installmentRupees) > 0
        ? rupeesToPaise(Number(r.installmentRupees))
        : 0,
      prizePaise: Number.isFinite(Number(r.prizeRupees)) && Number(r.prizeRupees) >= 0
        ? rupeesToPaise(Number(r.prizeRupees))
        : 0,
      isActive: r.isActive,
    }));
    const totals = computeScheduleTotals(parsedRows);
    const seats = Math.max(0, Number(maxSeats) || 0);
    return {
      ...totals,
      totalPlannedCollectionsPaise: totals.totalContributionPaise * seats,
    };
  }, [rows, maxSeats]);

  function handleApplyDurationPreset(months: number) {
    if (!Number.isInteger(months) || months < 1 || months > 120) return;
    setCustomMonthCount(String(months));
    setRows((prev) => {
      if (months === prev.length) return prev;
      if (months < prev.length) return prev.slice(0, months);
      const last = prev[prev.length - 1];
      const baseInstallment = last ? Number(last.installmentRupees) || 5000 : 5000;
      const basePrize = last ? Number(last.prizeRupees) || 50000 : 50000;
      const extra: EditableMonthRow[] = [];
      for (let i = prev.length; i < months; i++) {
        const m = i + 1;
        extra.push({
          uid: `m_${m}_${Math.random().toString(36).slice(2, 7)}`,
          monthNumber: m,
          installmentRupees: String(baseInstallment),
          prizeRupees: String(basePrize + (m - prev.length) * 1000),
          dueDateLabel: `Month ${m} · 10th`,
          specialBenefit: '',
          description: '',
          isActive: true,
        });
      }
      return [...prev, ...extra];
    });
  }

  function handleAddOneMonth() {
    handleApplyDurationPreset(rows.length + 1);
  }

  function handleDeleteRow(uid: string) {
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      const filtered = prev.filter((r) => r.uid !== uid);
      const renumbered = filtered.map((r, idx) => ({
        ...r,
        monthNumber: idx + 1,
      }));
      setCustomMonthCount(String(renumbered.length));
      return renumbered;
    });
  }

  function updateRow(uid: string, patch: Partial<EditableMonthRow>) {
    setRows((prev) => prev.map((r) => (r.uid === uid ? { ...r, ...patch } : r)));
  }

  const saveMutation = useMutation({
    mutationFn: async (targetStatus: PlanStatus) => {
      const termsList = termsText
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length >= 3);

      const payload = {
        name,
        planCode: planCode.toUpperCase(),
        category,
        shortDescription,
        fullDescription,
        maxSeats: Number(maxSeats),
        startDateLabel,
        endDateLabel,
        upiId,
        status: targetStatus,
        applicableFees,
        paymentDeadlines,
        termsAndConditions: termsList,
        importantConditions: [
          'Admin approval is mandatory before account and plan activation.',
          'Manual UPI payment requires screenshot upload and UTR verification.',
          'Published schedule is version-locked for enrolled members.',
        ],
        allocationAndSelectionRules: [
          'Seat and prize allocations follow published plan schedule terms and Admin verification.',
        ],
        prizeEligibility: ['Active enrollment with verified payment ledger up to date.'],
        cancellationAndDefaultRules: [
          'Pending or rejected proofs do not count toward paid contributions.',
        ],
        additionalBiddingEnabled,
        additionalBiddingAmountRupees: additionalBiddingEnabled
          ? Number(additionalBiddingAmountRupees)
          : 0,
        referralCommissionEnabled,
        referralCommissionRatePercent: 2,
        referralCutoffDay: Number(referralCutoffDay) || 15,
        changeReason: changeReason.trim() || undefined,
        monthlySchedules: rows.map((r) => ({
          monthNumber: Number(r.monthNumber),
          installmentRupees: Number(r.installmentRupees),
          prizeRupees: Number(r.prizeRupees),
          dueDateLabel: r.dueDateLabel,
          specialBenefit: r.specialBenefit || null,
          description: r.description || null,
          isActive: r.isActive,
        })),
      };

      const parsed = adminUpsertPlanSchema.safeParse(payload);
      if (!parsed.success) {
        const flat = parsed.error.flatten().fieldErrors;
        setFieldErrors({
          name: flat.name?.[0],
          planCode: flat.planCode?.[0],
          category: flat.category?.[0],
          shortDescription: flat.shortDescription?.[0],
          fullDescription: flat.fullDescription?.[0],
          maxSeats: flat.maxSeats?.[0],
          upiId: flat.upiId?.[0],
          additionalBiddingAmountRupees: flat.additionalBiddingAmountRupees?.[0],
          referralCutoffDay: flat.referralCutoffDay?.[0],
          changeReason: flat.changeReason?.[0],
          monthlySchedules: flat.monthlySchedules?.[0],
        });
        throw new Error(
          flat.additionalBiddingAmountRupees?.[0] ??
            flat.referralCutoffDay?.[0] ??
            flat.monthlySchedules?.[0] ??
            flat.name?.[0] ??
            flat.planCode?.[0] ??
            'Please fix the highlighted plan fields before saving.',
        );
      }

      setFieldErrors({});
      if (isEditMode && id) {
        return updateAdminPlan(id, parsed.data);
      }
      return createAdminPlan(parsed.data);
    },
    onSuccess: () => {
      setPreviewOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['admin-plans'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['public-plans'] });
      navigate('/admin/plans');
    },
    onError: (err) => {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors({
          planCode: err.fieldErrors.planCode?.[0],
          changeReason: err.fieldErrors.changeReason?.[0],
        });
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save chit plan.');
    },
  });

  function handleFormSubmit(e: FormEvent, status: PlanStatus) {
    e.preventDefault();
    setErrorMsg(null);
    saveMutation.mutate(status);
  }

  const previewColumns: DataColumn<EditableMonthRow>[] = [
    {
      key: 'month',
      header: 'Month',
      render: (r) => <span className="font-semibold">Month {r.monthNumber}</span>,
    },
    {
      key: 'due',
      header: 'Due Date',
      render: (r) => <span className="text-xs text-brand-muted">{r.dueDateLabel}</span>,
    },
    {
      key: 'inst',
      header: 'Installment',
      align: 'right',
      render: (r) => (
        <CurrencyDisplay
          paise={rupeesToPaise(Number(r.installmentRupees) || 0)}
          className="font-semibold"
        />
      ),
    },
    {
      key: 'prize',
      header: 'Prize Amount',
      align: 'right',
      render: (r) => (
        <CurrencyDisplay
          paise={rupeesToPaise(Number(r.prizeRupees) || 0)}
          className="font-semibold text-brand-emerald"
        />
      ),
    },
    {
      key: 'benefit',
      header: 'Benefit / Notes',
      render: (r) => (
        <span className="text-xs text-brand-muted">
          {r.specialBenefit || r.description || '—'}
        </span>
      ),
    },
  ];

  if (isEditMode && loadingExisting) {
    return <div className="h-64 animate-pulse rounded-card bg-brand-surface border border-brand-border" />;
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            to="/admin/plans"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-emerald hover:underline mb-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Chit Plan Management
          </Link>
          <h2 className="text-xl sm:text-2xl font-bold text-brand-ink">
            {isEditMode
              ? `Edit Plan — ${existingData?.plan.name ?? ''}`
              : 'Create New Chit Plan & Dynamic Schedule'}
          </h2>
          <p className="text-xs sm:text-sm text-brand-muted">
            Configure plan terms and build independent month-by-month installments &amp; prize
            schedules with live automatic calculations.
          </p>
        </div>

        <Button variant="secondary" onClick={() => setPreviewOpen(true)}>
          <Eye className="h-4 w-4" />
          Preview Schedule
        </Button>
      </div>

      {mustVersion && (
        <Alert tone="warning" title="Plan Versioning Protection Active">
          This plan is currently published or has{' '}
          <strong>{existingData?.plan.enrolledCount}</strong> enrolled member(s). Saving changes
          will create a <strong>new version (v{(existingData?.plan.activeVersionNumber ?? 1) + 1})</strong>{' '}
          with audit history without altering existing members’ locked schedules.
        </Alert>
      )}

      {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

      {/* Live Auto-Calculations Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatCard
          label="Active Months"
          value={String(liveTotals.monthCount)}
          icon={<Calculator className="h-4 w-4" />}
          tone="forest"
        />
        <StatCard
          label="Total Scheduled Installments"
          value={<CurrencyDisplay paise={liveTotals.totalContributionPaise} />}
          tone="emerald"
        />
        <StatCard
          label="Installment Range"
          value={
            <span className="text-base sm:text-lg">
              <CurrencyDisplay paise={liveTotals.minInstallmentPaise} /> –{' '}
              <CurrencyDisplay paise={liveTotals.maxInstallmentPaise} />
            </span>
          }
          tone="neutral"
        />
        <StatCard
          label="Total Prize Schedule"
          value={<CurrencyDisplay paise={liveTotals.totalPrizeSchedulePaise} />}
          tone="gold"
        />
        <StatCard
          label="Planned Collections"
          value={<CurrencyDisplay paise={liveTotals.totalPlannedCollectionsPaise} />}
          helper={`${maxSeats || 0} max seats`}
          tone="forest"
        />
      </section>

      <form onSubmit={(e) => handleFormSubmit(e, 'DRAFT')} noValidate className="space-y-6">
        {/* Basic Plan Details */}
        <Card className="space-y-4">
          <h3 className="text-base font-bold text-brand-ink">1. Plan Basic Details</h3>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              label="Plan Name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Diwali Prosperity Chit (15 Months)"
              error={fieldErrors.name}
            />
            <Input
              label="Plan Code"
              required
              disabled={isEditMode}
              value={planCode}
              onChange={(e) => setPlanCode(e.target.value.toUpperCase())}
              placeholder="e.g., MSC-DIW-15"
              hint="Unique uppercase code"
              error={fieldErrors.planCode}
            />
            <Input
              label="Plan Category"
              required
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Festival & Seasonal / Regular Monthly"
              error={fieldErrors.category}
            />
            <Input
              label="Maximum Members / Seats"
              type="number"
              min={2}
              max={500}
              required
              value={maxSeats}
              onChange={(e) => setMaxSeats(e.target.value)}
              error={fieldErrors.maxSeats}
            />
            <Input
              label="Start Date / Cycle"
              required
              value={startDateLabel}
              onChange={(e) => setStartDateLabel(e.target.value)}
            />
            <Input
              label="End Date / Settlement"
              required
              value={endDateLabel}
              onChange={(e) => setEndDateLabel(e.target.value)}
            />
            <Input
              label="Plan UPI ID"
              required
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="magizhchit@upi"
              error={fieldErrors.upiId}
            />
            <div className="sm:col-span-2">
              <Input
                label="Short Summary Description"
                required
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="One-line clear summary shown on public plan cards"
                error={fieldErrors.shortDescription}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="plan-full-desc" className="text-sm font-medium text-brand-ink">
                Full Plan Description <span className="text-semantic-danger">*</span>
              </label>
              <textarea
                id="plan-full-desc"
                rows={3}
                value={fullDescription}
                onChange={(e) => setFullDescription(e.target.value)}
                placeholder="Detailed description displayed on the public Plan Details page..."
                className="w-full rounded-control border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink focus:border-brand-emerald"
              />
              {fieldErrors.fullDescription && (
                <p className="text-xs font-medium text-semantic-danger">
                  {fieldErrors.fullDescription}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="plan-terms" className="text-sm font-medium text-brand-ink">
                Terms &amp; Conditions (one per line) <span className="text-semantic-danger">*</span>
              </label>
              <textarea
                id="plan-terms"
                rows={3}
                value={termsText}
                onChange={(e) => setTermsText(e.target.value)}
                className="w-full rounded-control border border-brand-border bg-brand-surface p-3 text-sm text-brand-ink focus:border-brand-emerald"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Applicable Fees Disclosure"
              required
              value={applicableFees}
              onChange={(e) => setApplicableFees(e.target.value)}
            />
            <Input
              label="Payment Deadlines"
              required
              value={paymentDeadlines}
              onChange={(e) => setPaymentDeadlines(e.target.value)}
            />
          </div>

          {mustVersion && (
            <Input
              label="Version Change Reason (Mandatory for Audit History)"
              required
              value={changeReason}
              onChange={(e) => setChangeReason(e.target.value)}
              placeholder="e.g., Adjusted prize schedule for new upcoming cycle enrollments"
              error={fieldErrors.changeReason}
            />
          )}

          {/* Per-Plan Feature Settings: Additional Bidding Amount & Referral Commission (2%) */}
          <div className="border-t border-brand-border pt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Setting 1: Additional Bidding Amount */}
            <div className="rounded-control border border-brand-border bg-brand-cream/50 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-brand-ink">Additional Bidding Amount</h4>
                  <p className="text-xs text-brand-muted mt-0.5">
                    When ON, adds the configured amount from the next month after Admin confirms
                    prize payout for that member only.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={additionalBiddingEnabled}
                  aria-label="Toggle Additional Bidding Amount"
                  onClick={() => setAdditionalBiddingEnabled((v) => !v)}
                  className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-bold transition-colors border ${
                    additionalBiddingEnabled
                      ? 'bg-brand-emerald text-white border-brand-emerald'
                      : 'bg-brand-surface text-brand-muted border-brand-border'
                  }`}
                >
                  {additionalBiddingEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              {additionalBiddingEnabled ? (
                <div className="space-y-2">
                  <Input
                    label="Additional Bidding Amount (₹ / Month)"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={additionalBiddingAmountRupees}
                    onChange={(e) => setAdditionalBiddingAmountRupees(e.target.value)}
                    placeholder="e.g., 1000"
                    hint="Member Dashboard, Monthly Payment & Reminders show only the combined total (e.g., ₹5,000 + ₹1,000 = ₹6,000). Other members in this plan remain unchanged."
                    error={fieldErrors.additionalBiddingAmountRupees}
                  />
                </div>
              ) : (
                <p className="text-xs text-brand-muted">
                  OFF: Regular monthly installment only — no extra amount is added even after a
                  member receives the chit prize.
                </p>
              )}
            </div>

            {/* Setting 2: Referral Commission (Flat 2% + Cut-Off Date) */}
            <div className="rounded-control border border-brand-border bg-brand-cream/50 p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-brand-ink">Referral Commission – 2%</h4>
                  <p className="text-xs text-brand-muted mt-0.5">
                    Per-plan flat 2% commission for all qualifying referrals (no Level 1/2/3 split)
                    when payment is approved within the cut-off day.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={referralCommissionEnabled}
                  aria-label="Toggle Referral Commission"
                  onClick={() => setReferralCommissionEnabled((v) => !v)}
                  className={`inline-flex shrink-0 items-center rounded-full px-3 py-1 text-xs font-bold transition-colors border ${
                    referralCommissionEnabled
                      ? 'bg-brand-emerald text-white border-brand-emerald'
                      : 'bg-brand-surface text-brand-muted border-brand-border'
                  }`}
                >
                  {referralCommissionEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              {referralCommissionEnabled ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    label="Commission Rate (%)"
                    type="text"
                    value="2% (Flat Default)"
                    disabled
                    hint="Uniform 2% on actual Admin-approved payment"
                  />
                  <Input
                    label="Payment Cut-Off Day (1–31)"
                    type="number"
                    min={1}
                    max={31}
                    required
                    value={referralCutoffDay}
                    onChange={(e) => setReferralCutoffDay(e.target.value)}
                    placeholder="15"
                    hint="Approved ≤ cut-off day = 2%; past cut-off = 0%"
                    error={fieldErrors.referralCutoffDay}
                  />
                </div>
              ) : (
                <p className="text-xs text-brand-muted">
                  OFF: Referral commission is disabled for payments under this plan.
                </p>
              )}
            </div>
          </div>
        </Card>

        {/* 2. Dynamic Monthly Schedule Builder */}
        <Card className="space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="text-base font-bold text-brand-ink">
                2. Dynamic Monthly Schedule Builder ({rows.length} Months)
              </h3>
              <p className="text-xs text-brand-muted">
                Choose a preset or custom duration, then add, edit, or delete individual month rows.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[10, 12, 15, 20].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleApplyDurationPreset(preset)}
                  className={`min-h-[38px] rounded-control px-3 text-xs font-semibold border transition-colors ${
                    rows.length === preset
                      ? 'bg-brand-forest text-white border-brand-forest'
                      : 'bg-brand-surface text-brand-ink border-brand-border hover:bg-brand-emerald-soft'
                  }`}
                >
                  {preset} Months
                </button>
              ))}

              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={120}
                  aria-label="Custom month duration"
                  value={customMonthCount}
                  onChange={(e) => setCustomMonthCount(e.target.value)}
                  className="h-[38px] w-16 rounded-control border border-brand-border bg-brand-surface px-2 text-center text-xs font-semibold tabular-currency"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleApplyDurationPreset(Number(customMonthCount))}
                >
                  Apply
                </Button>
              </div>

              <Button type="button" variant="primary" size="sm" onClick={handleAddOneMonth}>
                <Plus className="h-3.5 w-3.5" />
                Add Month
              </Button>
            </div>
          </div>

          {fieldErrors.monthlySchedules && (
            <Alert tone="danger">{fieldErrors.monthlySchedules}</Alert>
          )}

          {/* Responsive Editable Rows */}
          <div className="space-y-3">
            {rows.map((row) => (
              <div
                key={row.uid}
                className="rounded-control border border-brand-border bg-brand-cream/40 p-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
              >
                <div className="lg:col-span-1">
                  <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                    Month #
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={row.monthNumber}
                    onChange={(e) => updateRow(row.uid, { monthNumber: Number(e.target.value) })}
                    aria-label={`Month number for row ${row.monthNumber}`}
                    className="h-[40px] w-full rounded-control border border-brand-border bg-brand-surface px-2.5 text-sm font-bold text-brand-ink tabular-currency"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                    Installment (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={row.installmentRupees}
                    onChange={(e) => updateRow(row.uid, { installmentRupees: e.target.value })}
                    aria-label={`Installment rupees for month ${row.monthNumber}`}
                    className="h-[40px] w-full rounded-control border border-brand-border bg-brand-surface px-2.5 text-sm font-semibold text-brand-ink tabular-currency"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                    Prize Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={row.prizeRupees}
                    onChange={(e) => updateRow(row.uid, { prizeRupees: e.target.value })}
                    aria-label={`Prize rupees for month ${row.monthNumber}`}
                    className="h-[40px] w-full rounded-control border border-brand-border bg-brand-surface px-2.5 text-sm font-semibold text-brand-emerald tabular-currency"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                    Due Date
                  </label>
                  <input
                    type="text"
                    value={row.dueDateLabel}
                    onChange={(e) => updateRow(row.uid, { dueDateLabel: e.target.value })}
                    className="h-[40px] w-full rounded-control border border-brand-border bg-brand-surface px-2.5 text-xs text-brand-ink"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                    Special Benefit (Opt.)
                  </label>
                  <input
                    type="text"
                    value={row.specialBenefit}
                    onChange={(e) => updateRow(row.uid, { specialBenefit: e.target.value })}
                    placeholder="Optional"
                    className="h-[40px] w-full rounded-control border border-brand-border bg-brand-surface px-2.5 text-xs text-brand-ink"
                  />
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-brand-muted mb-1">
                    Description (Opt.)
                  </label>
                  <input
                    type="text"
                    value={row.description}
                    onChange={(e) => updateRow(row.uid, { description: e.target.value })}
                    placeholder="Optional"
                    className="h-[40px] w-full rounded-control border border-brand-border bg-brand-surface px-2.5 text-xs text-brand-ink"
                  />
                </div>

                <div className="lg:col-span-1 flex items-center justify-between lg:justify-end gap-2">
                  <label className="inline-flex items-center gap-1 text-xs text-brand-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={row.isActive}
                      onChange={(e) => updateRow(row.uid, { isActive: e.target.checked })}
                      className="h-4 w-4 accent-brand-emerald"
                    />
                    <span className="lg:hidden">Active</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => handleDeleteRow(row.uid)}
                    disabled={rows.length <= 1}
                    aria-label={`Delete month ${row.monthNumber}`}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-control text-semantic-danger hover:bg-semantic-danger-soft disabled:opacity-35 transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-brand-border">
            <Button type="button" variant="secondary" onClick={handleAddOneMonth}>
              <Plus className="h-4 w-4" />
              Add Another Month Row (Month {rows.length + 1})
            </Button>

            <div className="flex flex-wrap gap-2.5">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPreviewOpen(true)}
              >
                <Eye className="h-4 w-4" />
                Preview Before Publishing
              </Button>
              <Button
                type="submit"
                variant="forest"
                disabled={saveMutation.isPending}
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending ? 'Saving...' : 'Save as Draft'}
              </Button>
              <Button
                type="button"
                variant="cta"
                disabled={saveMutation.isPending}
                onClick={(e) => handleFormSubmit(e, 'PUBLISHED')}
              >
                <Send className="h-4 w-4" />
                {isEditMode ? 'Publish New Version' : 'Publish Plan Live'}
              </Button>
            </div>
          </div>
        </Card>
      </form>

      {/* Preview Modal */}
      <Modal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        size="lg"
        title={`Public Preview — ${name || 'Untitled Plan'}`}
        subtitle={`${planCode || 'NO-CODE'} · ${liveTotals.monthCount} Active Months · Max ${maxSeats} Seats`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
              Back to Editor
            </Button>
            <Button
              variant="cta"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate('PUBLISHED')}
            >
              <Send className="h-4 w-4" />
              Confirm &amp; Publish Live
            </Button>
          </>
        }
      >
        <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3 rounded-control bg-brand-cream/70 border border-brand-border p-3 text-xs">
            <div>
              <p className="text-brand-muted">Total Scheduled Contribution</p>
              <p className="font-bold text-brand-emerald text-base mt-0.5">
                <CurrencyDisplay paise={liveTotals.totalContributionPaise} />
              </p>
            </div>
            <div>
              <p className="text-brand-muted">Total Prize Schedule</p>
              <p className="font-bold text-brand-ink text-base mt-0.5">
                <CurrencyDisplay paise={liveTotals.totalPrizeSchedulePaise} />
              </p>
            </div>
          </div>
          <DataTable
            columns={previewColumns}
            data={rows.filter((r) => r.isActive)}
            rowKey={(r) => r.uid}
          />
        </div>
      </Modal>
    </div>
  );
}
