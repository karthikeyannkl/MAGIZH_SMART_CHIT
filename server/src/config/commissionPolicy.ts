import type { CommissionPolicySnapshot } from '@magizh/shared';
import type { AppEnv } from './env.js';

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
 * OPEN CLARIFICATIONS (Q1-Open..Q4-Open — isolated here as non-production test defaults):
 * MUST NOT silently govern Production without explicit stakeholder ratification in BUSINESS_RULES.md.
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

export const OPEN_POLICY_DECISIONS = [
  'Q1-Open (sequenceScope)',
  'Q2-Open (cutoffDateBasis)',
  'Q3-Open (surplusPolicy & multiPlanTarget)',
  'Q4-Open (partialPaymentTrigger)',
] as const;

/**
 * Ratification gate: prevents unconfirmed Q1-Open..Q4-Open test defaults from
 * silently executing in Production. Allowed in development/test/staging test mode only.
 */
export function assertCommissionPolicyAllowedForEnv(env: AppEnv): void {
  if (env.NODE_ENV === 'production' && env.FINANCIAL_MODE !== 'PRODUCTION_RATIFIED') {
    throw new Error(
      `UNRATIFIED_COMMISSION_POLICY: Open business rules (${OPEN_POLICY_DECISIONS.join(', ')}) must be formally confirmed in BUSINESS_RULES.md before production execution.`,
    );
  }
}
