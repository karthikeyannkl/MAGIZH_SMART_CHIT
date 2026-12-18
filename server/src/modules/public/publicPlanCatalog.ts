import {
  computeMemberEffectiveInstallmentPaise,
  computeScheduleTotals,
  formatINRFromPaise,
  rupeesToPaise,
  type AdminPlanVersionView,
  type AdminPlanView,
  type PlanStatus,
  type PublicMonthlyScheduleRow,
  type PublicPlanDetail,
  type PublicPlanSummary,
} from '@magizh/shared';

export interface StoredPlanVersion {
  versionNumber: number;
  changeReason: string;
  createdByAdminId: string;
  createdAt: string;
  additionalBiddingEnabled?: boolean;
  additionalBiddingAmountPaise?: number;
  referralCommissionEnabled?: boolean;
  referralCommissionRateBps?: number;
  referralCutoffDay?: number;
  monthlySchedules: PublicMonthlyScheduleRow[];
}

export interface StoredChitPlan {
  id: string;
  planCode: string;
  slug: string;
  name: string;
  category: string;
  shortDescription: string;
  fullDescription: string;
  maxSeats: number;
  startDateLabel: string;
  endDateLabel: string;
  upiId: string;
  status: PlanStatus;
  activeVersionNumber: number;
  applicableFees: string;
  paymentDeadlines: string;
  importantConditions: string[];
  allocationAndSelectionRules: string[];
  prizeEligibility: string[];
  cancellationAndDefaultRules: string[];
  termsAndConditions: string[];
  additionalBiddingEnabled: boolean;
  additionalBiddingAmountPaise: number;
  referralCommissionEnabled: boolean;
  referralCommissionRateBps: number;
  referralCutoffDay: number;
  isIllustrativeDevCatalog: boolean;
  createdAt: string;
  updatedAt: string;
  versions: StoredPlanVersion[];
}

function buildSchedule(
  rows: Array<{
    month: number;
    installmentRupees: number;
    prizeRupees: number;
    dueDateLabel: string;
    specialBenefit?: string;
    description?: string;
  }>,
): PublicMonthlyScheduleRow[] {
  return rows.map((row) => ({
    monthNumber: row.month,
    installmentPaise: rupeesToPaise(row.installmentRupees),
    prizePaise: rupeesToPaise(row.prizeRupees),
    dueDateLabel: row.dueDateLabel,
    specialBenefit: row.specialBenefit ?? null,
    description: row.description ?? null,
    isActive: true,
  }));
}

export function createStarterPlans(): StoredChitPlan[] {
  const now = '2026-01-01T00:00:00.000Z';
  return [
    {
      id: 'plan_dev_pongal_10m',
      planCode: 'MSC-PNG-10',
      slug: 'pongal-savings-chit-10m',
      name: 'Pongal Smart Savings Chit (10 Months)',
      category: 'Festival & Seasonal',
      shortDescription:
        'Disciplined 10-month structured savings plan with transparent month-by-month installment and prize schedule.',
      fullDescription:
        'Designed for families planning ahead for annual festival and household milestones. Every monthly installment and scheduled prize figure is published upfront by the Administrator with zero hidden deductions. Existing enrolled members remain protected by versioned schedules.',
      maxSeats: 25,
      startDateLabel: '1st of Active Cycle',
      endDateLabel: 'Month 10 Settlement',
      upiId: 'magizhchit@upi',
      status: 'PUBLISHED',
      activeVersionNumber: 1,
      applicableFees:
        'No separate joining fee listed in this illustrative schedule. Any applicable administrative charges are disclosed in the Admin-published plan terms prior to enrollment.',
      paymentDeadlines:
        'Monthly installments are due on or before the scheduled monthly due date. Payments submitted via manual UPI require screenshot & UTR submission and official Admin verification.',
      importantConditions: [
        'Admin approval is mandatory before account and plan activation.',
        'Manual UPI payment requires screenshot upload and UTR verification.',
        'Published schedule is version-locked for enrolled members.',
      ],
      allocationAndSelectionRules: [
        'Seat and prize allocations follow only the published Admin-configured plan schedule and seat cap.',
        'Members submit an allocation request through the Member Portal; Admin reviews eligibility and records every decision in the immutable allocation history.',
        'No random or unapproved selection logic is applied.',
      ],
      prizeEligibility: [
        'Member account and plan enrollment must be in ACTIVE status.',
        'Installments up to the requested month must be officially verified and approved in the Payment Ledger.',
        'Final eligibility verification is performed by the Administrator in accordance with published plan terms.',
      ],
      cancellationAndDefaultRules: [
        'Missed or overdue installments may affect seat/prize allocation eligibility until cleared and verified.',
        'Plan cancellation or early exit requests are handled strictly per the published Admin policy and settlement timeline.',
        'Rejected or unverified payment submissions do not count toward paid contributions.',
      ],
      termsAndConditions: [
        'All installment and prize figures come strictly from the Admin-configured published plan version.',
        'Launching a UPI app does not constitute payment confirmation; only Admin-approved payment records update the official ledger.',
        'One approved Member Account may enroll in multiple plans independently without creating duplicate accounts.',
        'All financial records are maintained in immutable server-side ledgers with audit history.',
      ],
      additionalBiddingEnabled: false,
      additionalBiddingAmountPaise: 0,
      referralCommissionEnabled: true,
      referralCommissionRateBps: 200,
      referralCutoffDay: 15,
      isIllustrativeDevCatalog: true,
      createdAt: now,
      updatedAt: now,
      versions: [
        {
          versionNumber: 1,
          changeReason: 'Initial published version',
          createdByAdminId: 'system_seed',
          createdAt: now,
          monthlySchedules: buildSchedule([
            { month: 1, installmentRupees: 5000, prizeRupees: 50000, dueDateLabel: 'Month 1 · 10th', description: 'Opening cycle installment' },
            { month: 2, installmentRupees: 5000, prizeRupees: 51000, dueDateLabel: 'Month 2 · 10th' },
            { month: 3, installmentRupees: 5000, prizeRupees: 52000, dueDateLabel: 'Month 3 · 10th' },
            { month: 4, installmentRupees: 5000, prizeRupees: 53000, dueDateLabel: 'Month 4 · 10th' },
            { month: 5, installmentRupees: 5500, prizeRupees: 54500, dueDateLabel: 'Month 5 · 10th', specialBenefit: 'Mid-cycle milestone review' },
            { month: 6, installmentRupees: 5500, prizeRupees: 56000, dueDateLabel: 'Month 6 · 10th' },
            { month: 7, installmentRupees: 5500, prizeRupees: 57500, dueDateLabel: 'Month 7 · 10th' },
            { month: 8, installmentRupees: 5500, prizeRupees: 59000, dueDateLabel: 'Month 8 · 10th' },
            { month: 9, installmentRupees: 6000, prizeRupees: 60500, dueDateLabel: 'Month 9 · 10th' },
            { month: 10, installmentRupees: 6000, prizeRupees: 62500, dueDateLabel: 'Month 10 · 10th', specialBenefit: 'Final cycle completion' },
          ]),
        },
      ],
    },
    {
      id: 'plan_dev_special_12m',
      planCode: 'MSC-SPL-12',
      slug: 'special-monthly-savings-12m',
      name: 'Special Monthly Savings Chit (12 Months)',
      category: 'Regular Monthly',
      shortDescription:
        'One-year structured monthly plan with consistent ₹6,600 installments and clear month-by-month prize visibility.',
      fullDescription:
        'Built for salaried individuals and business owners seeking a predictable 12-month savings discipline. Every month displays its exact installment amount, scheduled prize benefit, and due date transparently before you submit an activation request.',
      maxSeats: 30,
      startDateLabel: '1st of Active Cycle',
      endDateLabel: 'Month 12 Settlement',
      upiId: 'magizhchit@upi',
      status: 'PUBLISHED',
      activeVersionNumber: 1,
      applicableFees:
        'No separate enrollment fee listed in this illustrative schedule. Applicable terms are published per plan version.',
      paymentDeadlines:
        'Installments are scheduled monthly. To qualify for monthly referral commission eligibility, confirmed 15th-of-month cut-off rules apply.',
      importantConditions: [
        'Open to new and existing approved MAGIZH SMART CHIT members.',
        'Full monthly schedule is publicly visible prior to activation.',
        'Separate plan-specific payment history and ledger maintained.',
      ],
      allocationAndSelectionRules: [
        'Monthly seat capacity is configured by the Administrator per plan.',
        'Allocation requests are reviewed in accordance with published plan eligibility rules and recorded permanently upon approval.',
      ],
      prizeEligibility: [
        'Enrollment must be ACTIVE with verified installment ledger entries.',
        'One allocation per active plan enrollment subject to published plan rules.',
      ],
      cancellationAndDefaultRules: [
        'Pending or rejected UPI submissions do not update paid totals.',
        'Repeated default may lead to enrollment suspension under published Admin cancellation rules.',
      ],
      termsAndConditions: [
        'Published figures reflect the Admin-configured plan version and are not guaranteed investment returns.',
        'Payment verification requires manual UPI transfer followed by authentic screenshot and UTR review by Admin.',
        'Schedule edits after enrollment are versioned and audited without altering existing locked obligations silently.',
      ],
      additionalBiddingEnabled: false,
      additionalBiddingAmountPaise: 0,
      referralCommissionEnabled: true,
      referralCommissionRateBps: 200,
      referralCutoffDay: 15,
      isIllustrativeDevCatalog: true,
      createdAt: now,
      updatedAt: now,
      versions: [
        {
          versionNumber: 1,
          changeReason: 'Initial published version',
          createdByAdminId: 'system_seed',
          createdAt: now,
          monthlySchedules: buildSchedule([
            { month: 1, installmentRupees: 6600, prizeRupees: 75000, dueDateLabel: 'Month 1 · 10th', description: 'Cycle start' },
            { month: 2, installmentRupees: 6600, prizeRupees: 76000, dueDateLabel: 'Month 2 · 10th' },
            { month: 3, installmentRupees: 6600, prizeRupees: 77000, dueDateLabel: 'Month 3 · 10th' },
            { month: 4, installmentRupees: 6600, prizeRupees: 78000, dueDateLabel: 'Month 4 · 10th' },
            { month: 5, installmentRupees: 6600, prizeRupees: 79000, dueDateLabel: 'Month 5 · 10th' },
            { month: 6, installmentRupees: 6600, prizeRupees: 80000, dueDateLabel: 'Month 6 · 10th', specialBenefit: 'Half-year ledger statement' },
            { month: 7, installmentRupees: 6600, prizeRupees: 81000, dueDateLabel: 'Month 7 · 10th' },
            { month: 8, installmentRupees: 6600, prizeRupees: 82000, dueDateLabel: 'Month 8 · 10th' },
            { month: 9, installmentRupees: 6600, prizeRupees: 83000, dueDateLabel: 'Month 9 · 10th' },
            { month: 10, installmentRupees: 6600, prizeRupees: 84000, dueDateLabel: 'Month 10 · 10th' },
            { month: 11, installmentRupees: 6600, prizeRupees: 85000, dueDateLabel: 'Month 11 · 10th' },
            { month: 12, installmentRupees: 6600, prizeRupees: 86500, dueDateLabel: 'Month 12 · 10th', specialBenefit: 'Final cycle settlement' },
          ]),
        },
      ],
    },
    {
      id: 'plan_dev_gold_15m',
      planCode: 'MSC-GLD-15',
      slug: 'emerald-goal-builder-15m',
      name: 'Emerald Goal Builder Chit (15 Months)',
      category: 'Long-Term Goal',
      shortDescription:
        'Extended 15-month goal savings plan designed for larger planned household or business milestones.',
      fullDescription:
        'A structured 15-month plan offering a clear, transparent progression across all fifteen installments. Ideal for members planning education expenses, business working capital, or major family commitments with complete ledger clarity.',
      maxSeats: 20,
      startDateLabel: '1st of Active Cycle',
      endDateLabel: 'Month 15 Settlement',
      upiId: 'magizhchit@upi',
      status: 'PUBLISHED',
      activeVersionNumber: 1,
      applicableFees:
        'Any applicable administrative fee is disclosed explicitly in the published plan terms before Admin activation.',
      paymentDeadlines:
        'Monthly due date is 10th of each cycle month. Admin verifies every UTR and screenshot prior to ledger credit.',
      importantConditions: [
        'Maximum 20 seats per active cycle.',
        'Independent ledger tracking when combined with other plans on the same account.',
        'Full 15-month schedule published openly without login.',
      ],
      allocationAndSelectionRules: [
        'Seat allocation requests are accepted through the Member Portal subject to published eligibility rules and seat availability.',
        'Every allocation approval is permanently audited by the Administrator.',
      ],
      prizeEligibility: [
        'Active enrollment with up-to-date verified payment ledger.',
        'Subject to Admin review and published plan allocation terms.',
      ],
      cancellationAndDefaultRules: [
        'Unverified or rejected payment proofs do not clear monthly dues.',
        'Default and cancellation settlements follow published plan terms.',
      ],
      termsAndConditions: [
        'All figures shown are from the Admin-configured plan version; no unapproved benefits are promised.',
        'Member login is enabled only after Admin approval of the activation request.',
      ],
      additionalBiddingEnabled: false,
      additionalBiddingAmountPaise: 0,
      referralCommissionEnabled: true,
      referralCommissionRateBps: 200,
      referralCutoffDay: 15,
      isIllustrativeDevCatalog: true,
      createdAt: now,
      updatedAt: now,
      versions: [
        {
          versionNumber: 1,
          changeReason: 'Initial published version',
          createdByAdminId: 'system_seed',
          createdAt: now,
          monthlySchedules: buildSchedule(
            Array.from({ length: 15 }, (_, idx) => {
              const month = idx + 1;
              const installmentRupees = month <= 5 ? 8000 : month <= 10 ? 8500 : 9000;
              const prizeRupees = 120000 + idx * 2500;
              return {
                month,
                installmentRupees,
                prizeRupees,
                dueDateLabel: `Month ${month} · 10th`,
                specialBenefit: month === 15 ? 'Final 15-month cycle completion' : undefined,
              };
            }),
          ),
        },
      ],
    },
    {
      id: 'plan_dev_internal_draft',
      planCode: 'MSC-DRF-00',
      slug: 'internal-unpublished-draft-plan',
      name: 'Internal Unpublished Draft Plan',
      category: 'Internal Draft',
      shortDescription: 'Draft plan that must NEVER appear in public endpoints.',
      fullDescription: 'Internal draft record used to verify public visibility filtering.',
      maxSeats: 10,
      startDateLabel: 'TBD',
      endDateLabel: 'TBD',
      upiId: 'magizhchit@upi',
      status: 'DRAFT',
      activeVersionNumber: 1,
      applicableFees: 'N/A',
      paymentDeadlines: 'N/A',
      importantConditions: [],
      allocationAndSelectionRules: [],
      prizeEligibility: [],
      cancellationAndDefaultRules: [],
      termsAndConditions: ['Draft internal record.'],
      additionalBiddingEnabled: false,
      additionalBiddingAmountPaise: 0,
      referralCommissionEnabled: false,
      referralCommissionRateBps: 200,
      referralCutoffDay: 15,
      isIllustrativeDevCatalog: true,
      createdAt: now,
      updatedAt: now,
      versions: [
        {
          versionNumber: 1,
          changeReason: 'Internal draft',
          createdByAdminId: 'system_seed',
          createdAt: now,
          monthlySchedules: buildSchedule([
            { month: 1, installmentRupees: 1000, prizeRupees: 10000, dueDateLabel: 'TBD' },
          ]),
        },
      ],
    },
  ];
}

export function getPlanVersion(
  plan: StoredChitPlan,
  versionNumber?: number,
): StoredPlanVersion {
  const target = versionNumber ?? plan.activeVersionNumber;
  return (
    plan.versions.find((v) => v.versionNumber === target) ??
    plan.versions[plan.versions.length - 1]!
  );
}

export function toAdminPlanVersionView(v: StoredPlanVersion): AdminPlanVersionView {
  const sorted = [...v.monthlySchedules].sort((a, b) => a.monthNumber - b.monthNumber);
  const totals = computeScheduleTotals(sorted);
  return {
    versionNumber: v.versionNumber,
    changeReason: v.changeReason,
    createdByAdminId: v.createdByAdminId,
    createdAt: v.createdAt,
    monthCount: totals.monthCount,
    minInstallmentPaise: totals.minInstallmentPaise,
    maxInstallmentPaise: totals.maxInstallmentPaise,
    totalContributionPaise: totals.totalContributionPaise,
    totalPrizeSchedulePaise: totals.totalPrizeSchedulePaise,
    monthlySchedules: sorted,
  };
}

export function toAdminPlanView(plan: StoredChitPlan, enrolledCount: number): AdminPlanView {
  const versions = plan.versions.map(toAdminPlanVersionView);
  const activeVersion =
    versions.find((v) => v.versionNumber === plan.activeVersionNumber) ??
    versions[versions.length - 1]!;

  return {
    id: plan.id,
    planCode: plan.planCode,
    slug: plan.slug,
    name: plan.name,
    category: plan.category,
    shortDescription: plan.shortDescription,
    fullDescription: plan.fullDescription,
    maxSeats: plan.maxSeats,
    startDateLabel: plan.startDateLabel,
    endDateLabel: plan.endDateLabel,
    upiId: plan.upiId,
    status: plan.status,
    activeVersionNumber: plan.activeVersionNumber,
    enrolledCount,
    applicableFees: plan.applicableFees,
    paymentDeadlines: plan.paymentDeadlines,
    importantConditions: plan.importantConditions,
    allocationAndSelectionRules: plan.allocationAndSelectionRules,
    prizeEligibility: plan.prizeEligibility,
    cancellationAndDefaultRules: plan.cancellationAndDefaultRules,
    termsAndConditions: plan.termsAndConditions,
    additionalBiddingEnabled: plan.additionalBiddingEnabled ?? false,
    additionalBiddingAmountPaise: plan.additionalBiddingAmountPaise ?? 0,
    referralCommissionEnabled: plan.referralCommissionEnabled ?? true,
    referralCommissionRateBps: plan.referralCommissionRateBps ?? 200,
    referralCutoffDay: plan.referralCutoffDay ?? 15,
    isIllustrativeDevCatalog: plan.isIllustrativeDevCatalog,
    createdAt: plan.createdAt,
    updatedAt: plan.updatedAt,
    activeVersion,
    versions,
  };
}

export function toPublicPlanDetail(
  plan: StoredChitPlan,
  versionNumber?: number,
): PublicPlanDetail {
  const ver = getPlanVersion(plan, versionNumber);
  const sortedSchedules = [...ver.monthlySchedules].sort((a, b) => a.monthNumber - b.monthNumber);
  const totals = computeScheduleTotals(sortedSchedules);
  const prizeRange =
    totals.minPrizePaise === totals.maxPrizePaise
      ? formatINRFromPaise(totals.minPrizePaise)
      : `${formatINRFromPaise(totals.minPrizePaise)} – ${formatINRFromPaise(totals.maxPrizePaise)}`;

  return {
    id: plan.id,
    planCode: plan.planCode,
    slug: plan.slug,
    name: plan.name,
    category: plan.category,
    shortDescription: plan.shortDescription,
    fullDescription: plan.fullDescription,
    durationMonths: totals.monthCount,
    maxSeats: plan.maxSeats,
    minInstallmentPaise: totals.minInstallmentPaise,
    maxInstallmentPaise: totals.maxInstallmentPaise,
    totalContributionPaise: totals.totalContributionPaise,
    minPrizePaise: totals.minPrizePaise,
    maxPrizePaise: totals.maxPrizePaise,
    totalPrizeSchedulePaise: totals.totalPrizeSchedulePaise,
    prizeScheduleSummary: `Scheduled prize range: ${prizeRange} across ${totals.monthCount} months`,
    importantConditions: plan.importantConditions,
    status: plan.status,
    versionNumber: ver.versionNumber,
    isIllustrativeDevCatalog: plan.isIllustrativeDevCatalog,
    applicableFees: plan.applicableFees,
    allocationAndSelectionRules: plan.allocationAndSelectionRules,
    paymentDeadlines: plan.paymentDeadlines,
    prizeEligibility: plan.prizeEligibility,
    cancellationAndDefaultRules: plan.cancellationAndDefaultRules,
    termsAndConditions: plan.termsAndConditions,
    startDateLabel: plan.startDateLabel,
    endDateLabel: plan.endDateLabel,
    monthlySchedules: sortedSchedules,
  };
}

export function toPublicPlanSummary(detail: PublicPlanDetail): PublicPlanSummary {
  return {
    id: detail.id,
    planCode: detail.planCode,
    slug: detail.slug,
    name: detail.name,
    category: detail.category,
    shortDescription: detail.shortDescription,
    durationMonths: detail.durationMonths,
    maxSeats: detail.maxSeats,
    minInstallmentPaise: detail.minInstallmentPaise,
    maxInstallmentPaise: detail.maxInstallmentPaise,
    totalContributionPaise: detail.totalContributionPaise,
    minPrizePaise: detail.minPrizePaise,
    maxPrizePaise: detail.maxPrizePaise,
    totalPrizeSchedulePaise: detail.totalPrizeSchedulePaise,
    prizeScheduleSummary: detail.prizeScheduleSummary,
    importantConditions: detail.importantConditions,
    status: detail.status,
    versionNumber: detail.versionNumber,
    isIllustrativeDevCatalog: detail.isIllustrativeDevCatalog,
  };
}

export function listPublishedPlansFromStore(
  plans: StoredChitPlan[],
  filters?: { category?: string; search?: string },
): PublicPlanSummary[] {
  const category = filters?.category?.trim().toLowerCase();
  const search = filters?.search?.trim().toLowerCase();

  return plans
    .filter((p) => p.status === 'PUBLISHED')
    .map((p) => toPublicPlanDetail(p))
    .filter((plan) => {
      if (category && category !== 'all' && plan.category.toLowerCase() !== category) {
        return false;
      }
      if (search) {
        const hay = `${plan.name} ${plan.planCode} ${plan.category} ${plan.shortDescription}`.toLowerCase();
        return hay.includes(search);
      }
      return true;
    })
    .map(toPublicPlanSummary);
}

export function getPublishedPlanFromStore(
  plans: StoredChitPlan[],
  slugOrId: string,
): PublicPlanDetail | null {
  const normalized = slugOrId.trim().toLowerCase();
  const match = plans.find(
    (p) => p.status === 'PUBLISHED' && (p.slug.toLowerCase() === normalized || p.id === slugOrId),
  );
  if (!match) return null;
  return toPublicPlanDetail(match);
}

/**
 * Resolves a specific version-locked plan detail for an existing MemberPlanEnrollment.
 * Guarantees that later Admin plan versions (v2, v3) NEVER alter existing member obligations.
 */
export function getLockedPlanDetailForEnrollment(
  plans: StoredChitPlan[],
  planIdOrSlug: string,
  lockedVersionNumber: number,
): PublicPlanDetail | null {
  const match = plans.find((p) => p.id === planIdOrSlug || p.slug === planIdOrSlug);
  if (!match) return null;
  return toPublicPlanDetail(match, lockedVersionNumber);
}

export interface LockedPlanPolicyConfig {
  additionalBiddingEnabled: boolean;
  additionalBiddingAmountPaise: number;
  referralCommissionEnabled: boolean;
  referralCommissionRateBps: number;
  referralCutoffDay: number;
}

/**
 * Resolves the locked per-plan Additional Bidding & Referral Commission settings
 * for an existing enrollment's locked plan version.
 */
export function getLockedPlanPolicyForEnrollment(
  plans: StoredChitPlan[],
  planIdOrSlug: string,
  lockedVersionNumber: number,
): LockedPlanPolicyConfig {
  const plan = plans.find((p) => p.id === planIdOrSlug || p.slug === planIdOrSlug);
  if (!plan) {
    return {
      additionalBiddingEnabled: false,
      additionalBiddingAmountPaise: 0,
      referralCommissionEnabled: true,
      referralCommissionRateBps: 200,
      referralCutoffDay: 15,
    };
  }
  const version = getPlanVersion(plan, lockedVersionNumber);
  return {
    additionalBiddingEnabled: version.additionalBiddingEnabled ?? plan.additionalBiddingEnabled ?? false,
    additionalBiddingAmountPaise:
      version.additionalBiddingAmountPaise ?? plan.additionalBiddingAmountPaise ?? 0,
    referralCommissionEnabled:
      version.referralCommissionEnabled ?? plan.referralCommissionEnabled ?? true,
    referralCommissionRateBps:
      version.referralCommissionRateBps ?? plan.referralCommissionRateBps ?? 200,
    referralCutoffDay: version.referralCutoffDay ?? plan.referralCutoffDay ?? 15,
  };
}

/**
 * Computes effective monthly schedules for a specific member enrollment.
 * STRICT MEMBER DISPLAY RULE:
 * - When Additional Bidding is ON and this specific member received a prize in `memberAllocatedMonth`,
 *   adds `additionalBiddingAmountPaise` starting strictly from `monthNumber > memberAllocatedMonth`.
 * - Returns ONLY the single combined `installmentPaise` per month (never exposing a separate line item).
 * - Other members in the same plan (`memberAllocatedMonth === null`) remain completely unchanged.
 */
export function buildEffectiveSchedulesForEnrollment(params: {
  plans: StoredChitPlan[];
  planId: string;
  planVersionNumber: number;
  memberAllocatedMonth: number | null;
}): PublicMonthlyScheduleRow[] {
  const detail = getLockedPlanDetailForEnrollment(
    params.plans,
    params.planId,
    params.planVersionNumber,
  );
  if (!detail) return [];
  const policy = getLockedPlanPolicyForEnrollment(
    params.plans,
    params.planId,
    params.planVersionNumber,
  );

  return detail.monthlySchedules.map((row) => ({
    ...row,
    installmentPaise: computeMemberEffectiveInstallmentPaise({
      regularInstallmentPaise: row.installmentPaise,
      monthNumber: row.monthNumber,
      additionalBiddingEnabled: policy.additionalBiddingEnabled,
      additionalBiddingAmountPaise: policy.additionalBiddingAmountPaise,
      memberAllocatedMonth: params.memberAllocatedMonth,
    }),
  }));
}
