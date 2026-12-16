import type { CommissionPolicySnapshot } from '@magizh/shared';

/**
 * Centralized Referral Commission Policy Configuration.
 *
 * CONFIRMED RULES (LOCKED IN):
 * - 1st eligible monthly payment -> 2% (200 bps)
 * - 2nd eligible monthly payment -> 3% (300 bps)
 * - 3rd+ eligible monthly payments -> 5% (500 bps)
 * - 15th of month cut-off -> payments after the 15th earn 0% commission
 * - Only Admin-approved payments generate commission
 * - Same-month leader installment deduction displaying Original, Deduction & Net Due separately
 *
 * OPEN CLARIFICATIONS (Q1-Open..Q4-Open — isolated here as configurable switches; ZERO invented
 * surplus payout or carry-forward rules):
 */
export const DEFAULT_COMMISSION_POLICY: CommissionPolicySnapshot = {
  sequenceScope: 'PER_ENROLLMENT',
  cutoffDateBasis: 'SUBMISSION_DATE_IST',
  surplusPolicy: 'HOLD_FOR_ADMIN_REVIEW',
  multiPlanTarget: 'MATCHING_PLAN_THEN_OLDEST_ACTIVE',
  partialPaymentTrigger: 'FULL_MONTH_THRESHOLD_ONLY',
  confirmedTiers: {
    firstBps: 200,
    secondBps: 300,
    thirdAndSubsequentBps: 500,
    afterCutoffBps: 0,
    cutoffDay: 15,
  },
};
