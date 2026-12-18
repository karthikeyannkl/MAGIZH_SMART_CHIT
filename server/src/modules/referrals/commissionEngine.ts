import {
  computeFlatPlanReferralCommission,
  FLAT_REFERRAL_COMMISSION_BPS,
  MONTHLY_CUTOFF_DAY,
  type CommissionAdjustmentStatus,
  type CommissionPolicySnapshot,
} from '@magizh/shared';
import { DEFAULT_COMMISSION_POLICY } from '../../config/commissionPolicy.js';
import type {
  ChitStore,
  StoredCommissionAllocation,
  StoredCommissionLedger,
  StoredEnrollment,
  StoredLeaderAdjustment,
  StoredPaymentLedger,
  StoredPaymentSubmission,
} from '../../store/chitStore.js';
import {
  buildEffectiveSchedulesForEnrollment,
  getLockedPlanPolicyForEnrollment,
} from '../public/publicPlanCatalog.js';
import { generateRecordId } from '../../security/tokens.js';

export interface IstCutoffEvaluation {
  dayOfMonth: number;
  istDateLabel: string;
  cutoffDay: number;
  isWithinCutoff: boolean;
}

/**
 * Evaluates the Admin-configured cut-off day strictly in India Standard Time (Asia/Kolkata).
 * Ratified Rule: Evaluated against **Admin Payment Approval Date (IST)**, NOT submission date.
 * Example (Cut-off 15):
 *   2026-12-15T18:29:59Z -> 2026-12-15 23:59:59 IST (day 15 -> eligible, flat 2%)
 *   2026-12-15T18:30:01Z -> 2026-12-16 00:00:01 IST (day 16 -> ineligible, 0%)
 */
export function evaluateIstCutoff(
  isoTimestamp: string,
  cutoffDay: number = MONTHLY_CUTOFF_DAY,
): IstCutoffEvaluation {
  const date = new Date(isoTimestamp);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const dayStr = parts.find((p) => p.type === 'day')?.value ?? '01';
  const dayOfMonth = Number(dayStr);

  return {
    dayOfMonth,
    istDateLabel: `${year}-${month}-${dayStr} (IST)`,
    cutoffDay,
    isWithinCutoff: dayOfMonth >= 1 && dayOfMonth <= cutoffDay,
  };
}

/**
 * Returns the approved Seat/Prize allocation month for an enrollment, or null if not allocated.
 */
export function getEnrollmentAllocatedMonth(store: ChitStore, enrollmentId: string): number | null {
  const record = store.data.seatAllocationRecords.find((r) => r.enrollmentId === enrollmentId);
  return record ? record.allocatedMonth : null;
}

/**
 * Returns commission adjustment currently applied to a leader's specific enrollment + month.
 */
export function getLeaderAdjustmentForEnrollmentMonth(
  store: ChitStore,
  leaderEnrollmentId: string,
  targetMonth: number,
): StoredLeaderAdjustment | null {
  return (
    store.data.leaderAdjustments.find(
      (a) => a.leaderEnrollmentId === leaderEnrollmentId && a.targetMonth === targetMonth,
    ) ?? null
  );
}

/**
 * Returns the exact unapplied (carried-forward) referral commission balance for a member,
 * derived strictly from immutable commission ledger entries minus immutable allocation entries.
 */
export function getMemberUnappliedCommissionBalancePaise(store: ChitStore, memberId: string): number {
  const totalEarnedPaise = store.data.commissionLedger
    .filter((c) => c.referringMemberId === memberId && c.approvalStatus === 'APPROVED')
    .reduce((acc, c) => acc + c.commissionPaise, 0);

  const totalAllocatedPaise = store.data.commissionAllocations
    .filter((a) => a.leaderMemberId === memberId)
    .reduce((acc, a) => acc + a.appliedPaise, 0);

  return Math.max(0, totalEarnedPaise - totalAllocatedPaise);
}

export interface CarryForwardApplicationResult {
  touchedAdjustments: StoredLeaderAdjustment[];
  newAllocations: StoredCommissionAllocation[];
  totalAppliedPaise: number;
  remainingUnappliedPaise: number;
  spilledToFutureMonths: boolean;
}

/**
 * Applies a newly earned commission credit against the referrer's next unpaid monthly installment(s),
 * automatically carrying forward any unused surplus to subsequent unpaid installments while
 * recording every paise in immutable `commissionAllocations` (preventing duplicate deductions).
 */
function applyCommissionWithCarryForward(
  store: ChitStore,
  params: {
    commissionRecord: StoredCommissionLedger;
    referrerMemberId: string;
    preferredPlanId: string;
    nowIso: string;
  },
): CarryForwardApplicationResult {
  const { commissionRecord, referrerMemberId, preferredPlanId, nowIso } = params;
  const touchedAdjustments: StoredLeaderAdjustment[] = [];
  const newAllocations: StoredCommissionAllocation[] = [];

  if (commissionRecord.commissionPaise <= 0) {
    return {
      touchedAdjustments,
      newAllocations,
      totalAppliedPaise: 0,
      remainingUnappliedPaise: 0,
      spilledToFutureMonths: false,
    };
  }

  // Verify how much of this specific commission record has not yet been allocated (strict idempotency)
  const alreadyAllocatedForThisCommission = store.data.commissionAllocations
    .filter((a) => a.commissionLedgerId === commissionRecord.id)
    .reduce((acc, a) => acc + a.appliedPaise, 0);

  let remainingPaise = Math.max(
    0,
    commissionRecord.commissionPaise - alreadyAllocatedForThisCommission,
  );
  if (remainingPaise === 0) {
    return {
      touchedAdjustments,
      newAllocations,
      totalAppliedPaise: 0,
      remainingUnappliedPaise: 0,
      spilledToFutureMonths: false,
    };
  }

  // Order leader's active enrollments: matching plan first, then oldest active enrollment
  const leaderEnrollments = store.data.enrollments
    .filter((e) => e.memberId === referrerMemberId && e.status === 'ACTIVE')
    .sort((a, b) => {
      const aMatch = a.planId === preferredPlanId ? 0 : 1;
      const bMatch = b.planId === preferredPlanId ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return Date.parse(a.activatedAt) - Date.parse(b.activatedAt);
    });

  let totalAppliedPaise = 0;
  let monthsTouchedCount = 0;

  for (const enrollment of leaderEnrollments) {
    if (remainingPaise <= 0) break;

    const allocatedMonth = getEnrollmentAllocatedMonth(store, enrollment.id);
    const effectiveSchedules = buildEffectiveSchedulesForEnrollment({
      plans: store.data.plans,
      planId: enrollment.planId,
      planVersionNumber: enrollment.planVersionNumber,
      memberAllocatedMonth: allocatedMonth,
    });

    const paidMonthsSet = new Set(
      store.data.paymentLedger
        .filter((l) => l.enrollmentId === enrollment.id)
        .map((l) => l.installmentMonth),
    );

    const unpaidSchedules = effectiveSchedules.filter(
      (s) => s.isActive && !paidMonthsSet.has(s.monthNumber),
    );

    for (const scheduleRow of unpaidSchedules) {
      if (remainingPaise <= 0) break;

      const targetMonth = scheduleRow.monthNumber;
      const effectiveInstallmentPaise = scheduleRow.installmentPaise;

      let adj = store.data.leaderAdjustments.find(
        (a) => a.leaderEnrollmentId === enrollment.id && a.targetMonth === targetMonth,
      );

      if (!adj) {
        adj = {
          id: generateRecordId('adj'),
          leaderMemberId: referrerMemberId,
          leaderEnrollmentId: enrollment.id,
          targetMonth,
          originalInstallmentPaise: effectiveInstallmentPaise,
          commissionDeductionPaise: 0,
          netAmountDuePaise: effectiveInstallmentPaise,
          surplusHeldPaise: 0,
          carriedInPaise: 0,
          carriedOutPaise: 0,
          commissionIds: [],
          updatedAt: nowIso,
        };
        store.data.leaderAdjustments.push(adj);
      } else {
        // Keep original installment synchronized with member's effective installment (e.g., after prize allocation)
        adj.originalInstallmentPaise = effectiveInstallmentPaise;
      }

      const roomPaise = Math.max(0, adj.originalInstallmentPaise - adj.commissionDeductionPaise);
      if (roomPaise <= 0) continue;

      // Strict idempotency guard on (commissionLedgerId, leaderAdjustmentId)
      const dupAlloc = store.data.commissionAllocations.find(
        (a) => a.commissionLedgerId === commissionRecord.id && a.leaderAdjustmentId === adj!.id,
      );
      if (dupAlloc) continue;

      const applyNow = Math.min(remainingPaise, roomPaise);
      const isCarryIn = monthsTouchedCount > 0;

      const alloc: StoredCommissionAllocation = {
        id: generateRecordId('cal'),
        commissionLedgerId: commissionRecord.id,
        leaderAdjustmentId: adj.id,
        leaderMemberId: referrerMemberId,
        appliedPaise: applyNow,
        idempotencyKey: `alloc_${commissionRecord.id}_${adj.id}`,
        appliedAt: nowIso,
      };
      store.data.commissionAllocations.push(alloc);
      newAllocations.push(alloc);

      adj.commissionDeductionPaise += applyNow;
      adj.netAmountDuePaise = Math.max(0, adj.originalInstallmentPaise - adj.commissionDeductionPaise);
      if (isCarryIn) {
        adj.carriedInPaise = (adj.carriedInPaise ?? 0) + applyNow;
      }
      remainingPaise -= applyNow;
      if (remainingPaise > 0) {
        adj.carriedOutPaise = (adj.carriedOutPaise ?? 0) + remainingPaise;
      }
      if (!adj.commissionIds.includes(commissionRecord.id)) {
        adj.commissionIds.push(commissionRecord.id);
      }
      adj.surplusHeldPaise = 0; // Ratified carry-forward replaces static hold
      adj.updatedAt = nowIso;

      if (!touchedAdjustments.some((t) => t.id === adj!.id)) {
        touchedAdjustments.push(adj);
      }
      totalAppliedPaise += applyNow;
      monthsTouchedCount += 1;
    }
  }

  return {
    touchedAdjustments,
    newAllocations,
    totalAppliedPaise,
    remainingUnappliedPaise: remainingPaise,
    spilledToFutureMonths: monthsTouchedCount > 1 || remainingPaise > 0,
  };
}

/**
 * Re-applies any unapplied carried-forward commission credits when a referrer activates a new plan enrollment.
 */
export function applyPendingCarryForwardToNewEnrollment(
  store: ChitStore,
  enrollment: StoredEnrollment,
): CarryForwardApplicationResult {
  const nowIso = new Date().toISOString();
  const touchedAdjustments: StoredLeaderAdjustment[] = [];
  const newAllocations: StoredCommissionAllocation[] = [];
  let totalAppliedPaise = 0;

  const earnedCommissions = store.data.commissionLedger
    .filter((c) => c.referringMemberId === enrollment.memberId && c.commissionPaise > 0)
    .sort((a, b) => Date.parse(a.calculatedAt) - Date.parse(b.calculatedAt));

  for (const comm of earnedCommissions) {
    const res = applyCommissionWithCarryForward(store, {
      commissionRecord: comm,
      referrerMemberId: enrollment.memberId,
      preferredPlanId: enrollment.planId,
      nowIso,
    });
    for (const adj of res.touchedAdjustments) {
      if (!touchedAdjustments.some((t) => t.id === adj.id)) touchedAdjustments.push(adj);
    }
    newAllocations.push(...res.newAllocations);
    totalAppliedPaise += res.totalAppliedPaise;
  }

  return {
    touchedAdjustments,
    newAllocations,
    totalAppliedPaise,
    remainingUnappliedPaise: getMemberUnappliedCommissionBalancePaise(store, enrollment.memberId),
    spilledToFutureMonths: newAllocations.length > 0,
  };
}

/**
 * Atomic, Idempotent Production Referral Commission Engine (AIC CLOUD Release):
 * - Triggered ONLY inside Admin payment approval right after immutable `payment_ledger` creation.
 * - Never generates commission for pending or rejected payments.
 * - Never duplicates commission for the same `payment_ledger` (strict idempotency).
 * - Enforces per-plan Referral ON/OFF + uniform flat 2% (200 bps, no Level 1/2/3 split)
 *   calculated strictly on the actual Admin-approved payment amount.
 * - Evaluates cut-off strictly using **Admin Payment Approval Date in IST** (`ADMIN_APPROVAL_DATE_IST`)
 *   against the plan's Admin-configured Cut-Off Day (`1-31`).
 * - Automatically deducts earned commission from the referrer's next unpaid monthly installment(s)
 *   and carries forward any unused surplus balance via immutable allocation ledgers.
 */
export function processCommissionForApprovedPayment(
  store: ChitStore,
  ledgerEntry: StoredPaymentLedger,
  submission: StoredPaymentSubmission,
  policy: CommissionPolicySnapshot = DEFAULT_COMMISSION_POLICY,
): {
  commissionRecord: StoredCommissionLedger | null;
  leaderAdjustment: StoredLeaderAdjustment | null;
  touchedAdjustments: StoredLeaderAdjustment[];
  newAllocations: StoredCommissionAllocation[];
  carriedForwardBalancePaise: number;
  idempotentReplay: boolean;
} {
  // 1. Strict idempotency guard on paymentLedgerId (never duplicate commission for same payment)
  const existingByLedger = store.data.commissionLedger.find(
    (c) => c.paymentLedgerId === ledgerEntry.id,
  );
  if (existingByLedger) {
    return {
      commissionRecord: existingByLedger,
      leaderAdjustment: null,
      touchedAdjustments: [],
      newAllocations: [],
      carriedForwardBalancePaise: getMemberUnappliedCommissionBalancePaise(
        store,
        existingByLedger.referringMemberId,
      ),
      idempotentReplay: true,
    };
  }

  // 2. Resolve permanent referral relationship (never self-referral)
  const rel = store.data.referralRelationships.find(
    (r) => r.referredMemberId === ledgerEntry.memberId,
  );
  if (!rel || rel.referrerMemberId === ledgerEntry.memberId) {
    return {
      commissionRecord: null,
      leaderAdjustment: null,
      touchedAdjustments: [],
      newAllocations: [],
      carriedForwardBalancePaise: 0,
      idempotentReplay: false,
    };
  }

  const referrerUser = store.data.users.find(
    (u) => u.id === rel.referrerMemberId && u.userType === 'MEMBER' && u.status === 'ACTIVE',
  );
  if (!referrerUser) {
    return {
      commissionRecord: null,
      leaderAdjustment: null,
      touchedAdjustments: [],
      newAllocations: [],
      carriedForwardBalancePaise: 0,
      idempotentReplay: false,
    };
  }

  // 3. Resolve locked plan version's per-plan referral policy (ON/OFF, flat 2%, cut-off day)
  const payingEnrollment = store.data.enrollments.find((e) => e.id === ledgerEntry.enrollmentId);
  if (!payingEnrollment) {
    return {
      commissionRecord: null,
      leaderAdjustment: null,
      touchedAdjustments: [],
      newAllocations: [],
      carriedForwardBalancePaise: 0,
      idempotentReplay: false,
    };
  }

  const planPolicy = getLockedPlanPolicyForEnrollment(
    store.data.plans,
    payingEnrollment.planId,
    payingEnrollment.planVersionNumber,
  );

  // Per-plan Referral OFF -> ZERO commission generated
  if (!planPolicy.referralCommissionEnabled) {
    return {
      commissionRecord: null,
      leaderAdjustment: null,
      touchedAdjustments: [],
      newAllocations: [],
      carriedForwardBalancePaise: getMemberUnappliedCommissionBalancePaise(store, referrerUser.id),
      idempotentReplay: false,
    };
  }

  // 4. Evaluate Admin-configured Cut-Off Day strictly on Admin Payment Approval Date (IST)
  const dateBasis = policy.cutoffDateBasis ?? 'ADMIN_APPROVAL_DATE_IST';
  const dateBasisTimestamp =
    dateBasis === 'ADMIN_APPROVAL_DATE_IST' ? ledgerEntry.approvedAt : submission.submittedAt;
  const cutoff = evaluateIstCutoff(dateBasisTimestamp, planPolicy.referralCutoffDay);

  // 5. Compute flat 2% (default 200 bps) strictly on actual Admin-approved payment amount
  const flatResult = computeFlatPlanReferralCommission({
    referralCommissionEnabled: planPolicy.referralCommissionEnabled,
    approvedPaymentPaise: ledgerEntry.amountPaise,
    cutoffDay: planPolicy.referralCutoffDay,
    approvalDayOfMonthIst: cutoff.dayOfMonth,
    rateBps: planPolicy.referralCommissionRateBps || FLAT_REFERRAL_COMMISSION_BPS,
  });

  const priorEligibleCount = store.data.commissionLedger.filter(
    (c) =>
      c.cutoffEligible &&
      c.approvalStatus === 'APPROVED' &&
      c.enrollmentId === ledgerEntry.enrollmentId,
  ).length;
  const eligiblePaymentSeqNo = flatResult.eligible ? priorEligibleCount + 1 : 0;

  const nowIso = new Date().toISOString();
  const commissionId = generateRecordId('com');

  const commissionRecord: StoredCommissionLedger = {
    id: commissionId,
    paymentLedgerId: ledgerEntry.id,
    paymentSubmissionId: submission.id,
    idempotencyKey: `comm_${ledgerEntry.id}`,
    payingMemberId: ledgerEntry.memberId,
    referringMemberId: referrerUser.id,
    enrollmentId: ledgerEntry.enrollmentId,
    planId: ledgerEntry.planId,
    paymentMonth: ledgerEntry.installmentMonth,
    eligiblePaymentSeqNo,
    approvedPaymentPaise: ledgerEntry.amountPaise,
    commissionRateBps: flatResult.rateBps,
    commissionPaise: flatResult.commissionPaise,
    cutoffEligible: flatResult.eligible,
    cutoffDayApplied: planPolicy.referralCutoffDay,
    cutoffDateBasis: dateBasis,
    cutoffEvaluatedDateIst: cutoff.istDateLabel,
    paymentSubmittedAt: submission.submittedAt,
    paymentApprovedAt: ledgerEntry.approvedAt,
    adjustmentStatus: 'PENDING',
    approvalStatus: 'APPROVED',
    calculatedAt: nowIso,
  };

  store.data.commissionLedger.push(commissionRecord);

  // 6. Automatically deduct from referrer's next unpaid monthly installment(s) + carry forward surplus
  let carryResult: CarryForwardApplicationResult = {
    touchedAdjustments: [],
    newAllocations: [],
    totalAppliedPaise: 0,
    remainingUnappliedPaise: 0,
    spilledToFutureMonths: false,
  };

  if (commissionRecord.commissionPaise > 0) {
    carryResult = applyCommissionWithCarryForward(store, {
      commissionRecord,
      referrerMemberId: referrerUser.id,
      preferredPlanId: ledgerEntry.planId,
      nowIso,
    });
    commissionRecord.adjustmentStatus = carryResult.spilledToFutureMonths
      ? 'CARRIED_FORWARD'
      : carryResult.totalAppliedPaise > 0
        ? 'APPLIED_TO_SAME_MONTH_INSTALLMENT'
        : 'CARRIED_FORWARD';

    store.addNotification({
      userId: referrerUser.id,
      category: 'COMMISSION',
      title: '2% Referral Commission Credited',
      body: `A 2% referral commission (₹${(commissionRecord.commissionPaise / 100).toLocaleString('en-IN')}) was credited and automatically applied to your upcoming installment(s).`,
    });
  } else {
    commissionRecord.adjustmentStatus = 'APPLIED_TO_SAME_MONTH_INSTALLMENT';
  }

  return {
    commissionRecord,
    leaderAdjustment: carryResult.touchedAdjustments[0] ?? null,
    touchedAdjustments: carryResult.touchedAdjustments,
    newAllocations: carryResult.newAllocations,
    carriedForwardBalancePaise: getMemberUnappliedCommissionBalancePaise(store, referrerUser.id),
    idempotentReplay: false,
  };
}
