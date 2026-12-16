import {
  calculateCommissionPaise,
  computeLeaderInstallmentBreakdown,
  getConfirmedCommissionRateBps,
  MONTHLY_CUTOFF_DAY,
  type CommissionAdjustmentStatus,
  type CommissionPolicySnapshot,
} from '@magizh/shared';
import { DEFAULT_COMMISSION_POLICY } from '../../config/commissionPolicy.js';
import type {
  ChitStore,
  StoredCommissionLedger,
  StoredLeaderAdjustment,
  StoredPaymentLedger,
  StoredPaymentSubmission,
} from '../../store/chitStore.js';
import { getLockedPlanDetailForEnrollment } from '../public/publicPlanCatalog.js';
import { generateRecordId } from '../../security/tokens.js';

export interface IstCutoffEvaluation {
  dayOfMonth: number;
  istDateLabel: string;
  isWithinCutoff: boolean;
}

/**
 * Evaluates the confirmed 15th-of-month cut-off strictly in India Standard Time (Asia/Kolkata).
 * Example: 2026-12-15T18:29:59Z -> 2026-12-15 23:59:59 IST (day 15 -> eligible).
 * Example: 2026-12-15T18:30:01Z -> 2026-12-16 00:00:01 IST (day 16 -> ineligible, 0%).
 */
export function evaluateIstCutoff(isoTimestamp: string): IstCutoffEvaluation {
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
    isWithinCutoff: dayOfMonth >= 1 && dayOfMonth <= MONTHLY_CUTOFF_DAY,
  };
}

/**
 * Returns total same-month commission deduction currently applied to a leader's enrollment/month.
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
 * Atomic, Idempotent Referral Commission Engine (Phase 7):
 * Triggered ONLY inside Admin payment approval right after immutable `payment_ledger` creation.
 * - Never generates commission for pending or rejected payments.
 * - Never duplicates commission for the same payment_ledger or enrollment+month.
 * - Preserves confirmed Q1 (2%/3%/5% payment sequence), Q2 (15th IST cut-off -> 0% after 15th),
 *   and Q3 (same-month leader installment deduction displaying Original, Deduction & Net Due separately).
 * - Never invents a surplus payout/carry-forward rule (excess flagged ON_HOLD_PENDING_POLICY).
 */
export function processCommissionForApprovedPayment(
  store: ChitStore,
  ledgerEntry: StoredPaymentLedger,
  submission: StoredPaymentSubmission,
  policy: CommissionPolicySnapshot = DEFAULT_COMMISSION_POLICY,
): {
  commissionRecord: StoredCommissionLedger | null;
  leaderAdjustment: StoredLeaderAdjustment | null;
  idempotentReplay: boolean;
} {
  // 1. Strict idempotency guard on paymentLedgerId
  const existingByLedger = store.data.commissionLedger.find(
    (c) => c.paymentLedgerId === ledgerEntry.id,
  );
  if (existingByLedger) {
    return { commissionRecord: existingByLedger, leaderAdjustment: null, idempotentReplay: true };
  }

  // 2. Prevent duplicate commission for the same (enrollmentId, paymentMonth)
  const existingForMonth = store.data.commissionLedger.find(
    (c) =>
      c.enrollmentId === ledgerEntry.enrollmentId &&
      c.paymentMonth === ledgerEntry.installmentMonth,
  );
  if (existingForMonth) {
    return { commissionRecord: existingForMonth, leaderAdjustment: null, idempotentReplay: true };
  }

  // 3. Resolve permanent referral relationship (never self-referral)
  const rel = store.data.referralRelationships.find(
    (r) => r.referredMemberId === ledgerEntry.memberId,
  );
  if (!rel || rel.referrerMemberId === ledgerEntry.memberId) {
    return { commissionRecord: null, leaderAdjustment: null, idempotentReplay: false };
  }

  const referrerUser = store.data.users.find(
    (u) => u.id === rel.referrerMemberId && u.userType === 'MEMBER' && u.status === 'ACTIVE',
  );
  if (!referrerUser) {
    return { commissionRecord: null, leaderAdjustment: null, idempotentReplay: false };
  }

  // 4. Determine commission basis amount & partial-payment threshold (Q4-Open isolated via policy)
  const payingEnrollment = store.data.enrollments.find((e) => e.id === ledgerEntry.enrollmentId);
  if (!payingEnrollment) {
    return { commissionRecord: null, leaderAdjustment: null, idempotentReplay: false };
  }

  const lockedPlan = getLockedPlanDetailForEnrollment(
    store.data.plans,
    payingEnrollment.planId,
    payingEnrollment.planVersionNumber,
  );
  const monthSchedule = lockedPlan?.monthlySchedules.find(
    (s) => s.monthNumber === ledgerEntry.installmentMonth,
  );
  const scheduledInstallmentPaise = monthSchedule?.installmentPaise ?? ledgerEntry.amountPaise;

  const approvedForMonthPaise = store.data.paymentLedger
    .filter(
      (l) =>
        l.enrollmentId === ledgerEntry.enrollmentId &&
        l.installmentMonth === ledgerEntry.installmentMonth,
    )
    .reduce((acc, l) => acc + l.amountPaise, 0);

  if (
    policy.partialPaymentTrigger === 'FULL_MONTH_THRESHOLD_ONLY' &&
    approvedForMonthPaise < scheduledInstallmentPaise
  ) {
    return { commissionRecord: null, leaderAdjustment: null, idempotentReplay: false };
  }

  const commissionBasisPaise =
    policy.partialPaymentTrigger === 'FULL_MONTH_THRESHOLD_ONLY'
      ? approvedForMonthPaise
      : ledgerEntry.amountPaise;

  // 5. Evaluate confirmed 15th-of-month cut-off in IST (Q2-Open date basis isolated via policy)
  const dateBasisTimestamp =
    policy.cutoffDateBasis === 'ADMIN_APPROVAL_DATE_IST'
      ? ledgerEntry.approvedAt
      : submission.submittedAt;
  const cutoff = evaluateIstCutoff(dateBasisTimestamp);

  // 6. Compute payment-sequence number (Q1-Open scope isolated via policy)
  // Only prior cutoff-eligible approved payments advance the eligible payment sequence.
  const priorEligibleCount = store.data.commissionLedger.filter((c) => {
    if (!c.cutoffEligible || c.approvalStatus !== 'APPROVED') return false;
    if (policy.sequenceScope === 'PER_MEMBER') {
      return c.payingMemberId === ledgerEntry.memberId;
    }
    return c.enrollmentId === ledgerEntry.enrollmentId;
  }).length;

  const eligiblePaymentSeqNo = cutoff.isWithinCutoff ? priorEligibleCount + 1 : 0;
  const rateBps = cutoff.isWithinCutoff
    ? getConfirmedCommissionRateBps(eligiblePaymentSeqNo, true)
    : 0;
  const commissionPaise = calculateCommissionPaise(commissionBasisPaise, rateBps);

  const now = new Date().toISOString();
  const commissionId = generateRecordId('com');
  let adjustmentStatus: CommissionAdjustmentStatus = 'PENDING';
  let leaderAdjustment: StoredLeaderAdjustment | null = null;

  // 7. Apply same-month Leader Installment Deduction if commission > ₹0 (Confirmed Q3)
  if (commissionPaise > 0) {
    const leaderEnrollments = store.data.enrollments
      .filter((e) => e.memberId === referrerUser.id && e.status === 'ACTIVE')
      .sort((a, b) => Date.parse(a.activatedAt) - Date.parse(b.activatedAt));

    // Prefer matching plan, otherwise oldest active enrollment
    const targetLeaderEnrollment =
      leaderEnrollments.find((e) => e.planId === ledgerEntry.planId) ?? leaderEnrollments[0];

    if (targetLeaderEnrollment) {
      const leaderPlanDetail = getLockedPlanDetailForEnrollment(
        store.data.plans,
        targetLeaderEnrollment.planId,
        targetLeaderEnrollment.planVersionNumber,
      );
      const leaderSchedules = leaderPlanDetail?.monthlySchedules ?? [];
      const leaderPaidMonths = new Set(
        store.data.paymentLedger
          .filter((l) => l.enrollmentId === targetLeaderEnrollment.id)
          .map((l) => l.installmentMonth),
      );
      const leaderCurrentSchedule =
        leaderSchedules.find((s) => !leaderPaidMonths.has(s.monthNumber)) ??
        leaderSchedules[leaderSchedules.length - 1];

      if (leaderCurrentSchedule) {
        const targetMonth = leaderCurrentSchedule.monthNumber;
        let adj = store.data.leaderAdjustments.find(
          (a) =>
            a.leaderEnrollmentId === targetLeaderEnrollment.id &&
            a.targetMonth === targetMonth,
        );

        const existingCommissionSum = adj
          ? adj.commissionDeductionPaise + adj.surplusHeldPaise
          : 0;
        const nextTotalCommission = existingCommissionSum + commissionPaise;
        const breakdown = computeLeaderInstallmentBreakdown(
          leaderCurrentSchedule.installmentPaise,
          nextTotalCommission,
        );

        if (!adj) {
          adj = {
            id: generateRecordId('adj'),
            leaderMemberId: referrerUser.id,
            leaderEnrollmentId: targetLeaderEnrollment.id,
            targetMonth,
            originalInstallmentPaise: breakdown.originalInstallmentPaise,
            commissionDeductionPaise: breakdown.commissionDeductionPaise,
            netAmountDuePaise: breakdown.netAmountDuePaise,
            surplusHeldPaise: breakdown.surplusPaise,
            commissionIds: [commissionId],
            updatedAt: now,
          };
          store.data.leaderAdjustments.push(adj);
        } else {
          adj.originalInstallmentPaise = breakdown.originalInstallmentPaise;
          adj.commissionDeductionPaise = breakdown.commissionDeductionPaise;
          adj.netAmountDuePaise = breakdown.netAmountDuePaise;
          adj.surplusHeldPaise = breakdown.surplusPaise;
          if (!adj.commissionIds.includes(commissionId)) {
            adj.commissionIds.push(commissionId);
          }
          adj.updatedAt = now;
        }

        leaderAdjustment = adj;
        adjustmentStatus = breakdown.requiresSurplusPolicyReview
          ? 'ON_HOLD_PENDING_POLICY'
          : 'APPLIED_TO_SAME_MONTH_INSTALLMENT';
      } else {
        adjustmentStatus = 'ON_HOLD_PENDING_POLICY';
      }
    } else {
      adjustmentStatus = 'ON_HOLD_PENDING_POLICY';
    }
  } else {
    adjustmentStatus = 'APPLIED_TO_SAME_MONTH_INSTALLMENT';
  }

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
    approvedPaymentPaise: commissionBasisPaise,
    commissionRateBps: rateBps,
    commissionPaise,
    cutoffEligible: cutoff.isWithinCutoff,
    cutoffEvaluatedDateIst: cutoff.istDateLabel,
    adjustmentStatus,
    approvalStatus: 'APPROVED',
    calculatedAt: now,
  };

  store.data.commissionLedger.push(commissionRecord);

  if (commissionPaise > 0) {
    store.addNotification({
      userId: referrerUser.id,
      category: 'COMMISSION',
      title: 'Referral Commission Applied',
      body: `A ${(rateBps / 100).toFixed(0)}% referral commission (₹${(commissionPaise / 100).toLocaleString('en-IN')}) has been recorded from a verified referral payment.`,
    });
  }

  return {
    commissionRecord,
    leaderAdjustment,
    idempotentReplay: false,
  };
}
