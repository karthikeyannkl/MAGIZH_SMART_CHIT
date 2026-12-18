import type { CommissionPolicySnapshot } from '@magizh/shared';
import type { AppEnv } from './env.js';

/**
 * Ratified Production Referral Commission Policy Configuration (AIC CLOUD Release).
 *
 * RATIFIED RULES (LOCKED IN):
 * - Per-plan ON/OFF toggle (`referralCommissionEnabled`)
 * - Uniform flat 2% (`200 bps`) for all qualifying referrals (NO Level 1/2/3 split)
 * - Calculated strictly on actual Admin-approved payment amount
 * - Cut-off evaluated strictly by **Admin Payment Approval Date in IST** (`ADMIN_APPROVAL_DATE_IST`)
 *   against the plan's Admin-configured Cut-Off Day (`1-31`, default `15`):
 *     - Approval day <= cut-off day -> flat 2%
 *     - Approval day > cut-off day  -> 0% (₹0)
 * - Automatic next-installment deduction + automatic surplus carry-forward across subsequent unpaid months
 * - Immutable append-only commission & allocation ledgers with strict idempotency keys
 */
export const DEFAULT_COMMISSION_POLICY: CommissionPolicySnapshot = {
  rateModel: 'FLAT_PER_PLAN',
  sequenceScope: 'PER_ENROLLMENT',
  cutoffDateBasis: 'ADMIN_APPROVAL_DATE_IST',
  surplusPolicy: 'CARRY_FORWARD_NEXT_INSTALLMENT',
  multiPlanTarget: 'MATCHING_PLAN_THEN_OLDEST_ACTIVE',
  partialPaymentTrigger: 'EVERY_APPROVED_PAYMENT',
  confirmedTiers: {
    firstBps: 200,
    secondBps: 300,
    thirdAndSubsequentBps: 500,
    afterCutoffBps: 0,
    cutoffDay: 15,
  },
};

export function assertCommissionPolicyAllowedForEnv(env: AppEnv): void {
  if (env.NODE_ENV === 'production' && env.FINANCIAL_MODE !== 'PRODUCTION_RATIFIED') {
    throw new Error(
      'UNRATIFIED_COMMISSION_POLICY: Set FINANCIAL_MODE=PRODUCTION_RATIFIED in production environment.',
    );
  }
}
