import { CONFIRMED_COMMISSION_BPS } from './enums.js';

/**
 * Exact integer paise utilities.
 * All financial calculations MUST operate on integer paise to prevent IEEE-754 float drift.
 */
export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) {
    throw new RangeError('Rupee amount must be a finite number.');
  }
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError('Paise amount must be a safe integer.');
  }
  return paise / 100;
}

export interface FormatINROptions {
  showDecimals?: boolean;
  includeSymbol?: boolean;
}

/**
 * Formats integer paise into Indian Rupee grouping (e.g., 660000 -> "₹6,600", 12500000 -> "₹1,25,000").
 */
export function formatINRFromPaise(paise: number, options: FormatINROptions = {}): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError('Paise amount must be a safe integer.');
  }
  const { showDecimals = paise % 100 !== 0, includeSymbol = true } = options;
  const rupees = paise / 100;

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(Math.abs(rupees));

  const sign = paise < 0 ? '−' : '';
  const symbol = includeSymbol ? '₹' : '';
  return `${sign}${symbol}${formatted}`;
}

/**
 * Confirmed Q1 payment-sequence tier resolver.
 * 1st eligible monthly payment -> 2% (200 bps)
 * 2nd eligible monthly payment -> 3% (300 bps)
 * 3rd+ eligible monthly payment -> 5% (500 bps)
 * After 15th cut-off -> 0% (0 bps)
 */
export function getConfirmedCommissionRateBps(
  eligiblePaymentSequenceNo: number,
  isWithinCutoff: boolean,
): number {
  if (!isWithinCutoff) {
    return CONFIRMED_COMMISSION_BPS.AFTER_CUTOFF_INELIGIBLE;
  }
  if (!Number.isInteger(eligiblePaymentSequenceNo) || eligiblePaymentSequenceNo < 1) {
    throw new RangeError('eligiblePaymentSequenceNo must be a positive integer.');
  }
  if (eligiblePaymentSequenceNo === 1) {
    return CONFIRMED_COMMISSION_BPS.FIRST_ELIGIBLE_PAYMENT;
  }
  if (eligiblePaymentSequenceNo === 2) {
    return CONFIRMED_COMMISSION_BPS.SECOND_ELIGIBLE_PAYMENT;
  }
  return CONFIRMED_COMMISSION_BPS.THIRD_AND_SUBSEQUENT;
}

/**
 * Exact integer-paise commission computation using basis points (10,000 bps = 100%).
 * Example: ₹6,600 (660000 paise) * 200 bps / 10000 = 13200 paise (₹132).
 */
export function calculateCommissionPaise(approvedPaymentPaise: number, rateBps: number): number {
  if (!Number.isSafeInteger(approvedPaymentPaise) || approvedPaymentPaise < 0) {
    throw new RangeError('approvedPaymentPaise must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(rateBps) || rateBps < 0 || rateBps > 10000) {
    throw new RangeError('rateBps must be between 0 and 10000.');
  }
  return Math.round((approvedPaymentPaise * rateBps) / 10000);
}

export interface LeaderInstallmentBreakdown {
  originalInstallmentPaise: number;
  commissionDeductionPaise: number;
  netAmountDuePaise: number;
  /**
   * Flagged ONLY when commission exceeds the leader's same-month installment.
   * Per Q3-Open, no carry-forward or withdrawal rule is invented automatically.
   */
  requiresSurplusPolicyReview: boolean;
  surplusPaise: number;
}

/**
 * Confirmed Q3 breakdown: always exposes Original Installment, Commission Deduction, and Net Amount Due separately.
 * Verified example: ₹6,600 (660000) - ₹132 (13200) = ₹6,468 (646800).
 */
export function computeLeaderInstallmentBreakdown(
  originalInstallmentPaise: number,
  eligibleCommissionPaise: number,
): LeaderInstallmentBreakdown {
  if (!Number.isSafeInteger(originalInstallmentPaise) || originalInstallmentPaise < 0) {
    throw new RangeError('originalInstallmentPaise must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(eligibleCommissionPaise) || eligibleCommissionPaise < 0) {
    throw new RangeError('eligibleCommissionPaise must be a non-negative safe integer.');
  }

  if (eligibleCommissionPaise > originalInstallmentPaise) {
    return {
      originalInstallmentPaise,
      commissionDeductionPaise: originalInstallmentPaise,
      netAmountDuePaise: 0,
      requiresSurplusPolicyReview: true,
      surplusPaise: eligibleCommissionPaise - originalInstallmentPaise,
    };
  }

  return {
    originalInstallmentPaise,
    commissionDeductionPaise: eligibleCommissionPaise,
    netAmountDuePaise: originalInstallmentPaise - eligibleCommissionPaise,
    requiresSurplusPolicyReview: false,
    surplusPaise: 0,
  };
}

/**
 * Per-Plan Additional Bidding Amount installment resolver:
 * - When OFF: always returns the regular monthly installment (even after prize receipt).
 * - When ON: adds `additionalBiddingAmountPaise` ONLY for the specific prize-receiving member
 *   starting strictly from the NEXT month (`monthNumber > memberAllocatedMonth`).
 * - Other members in the same plan (`memberAllocatedMonth === null`) keep regular installment.
 * - Member UI displays ONLY the single combined total returned here (never separated).
 */
export function computeMemberEffectiveInstallmentPaise(params: {
  regularInstallmentPaise: number;
  monthNumber: number;
  additionalBiddingEnabled: boolean;
  additionalBiddingAmountPaise: number;
  memberAllocatedMonth: number | null;
}): number {
  const {
    regularInstallmentPaise,
    monthNumber,
    additionalBiddingEnabled,
    additionalBiddingAmountPaise,
    memberAllocatedMonth,
  } = params;

  if (!Number.isSafeInteger(regularInstallmentPaise) || regularInstallmentPaise < 0) {
    throw new RangeError('regularInstallmentPaise must be a non-negative safe integer.');
  }
  if (!Number.isSafeInteger(additionalBiddingAmountPaise) || additionalBiddingAmountPaise < 0) {
    throw new RangeError('additionalBiddingAmountPaise must be a non-negative safe integer.');
  }

  if (
    !additionalBiddingEnabled ||
    additionalBiddingAmountPaise === 0 ||
    memberAllocatedMonth === null ||
    monthNumber <= memberAllocatedMonth
  ) {
    return regularInstallmentPaise;
  }

  return regularInstallmentPaise + additionalBiddingAmountPaise;
}

export interface FlatPlanCommissionResult {
  eligible: boolean;
  rateBps: number;
  commissionPaise: number;
}

/**
 * Per-Plan Flat 2% Referral Commission calculator (no Level 1/2/3 split):
 * - When plan referral is OFF -> 0%.
 * - When approved past Admin's configured plan cut-off day -> 0%.
 * - When approved on or before cut-off day -> flat rate (default 200 bps = 2%)
 *   calculated strictly on the actual Admin-approved payment amount.
 *   Examples: ₹5,000 -> ₹100, ₹6,000 -> ₹120, ₹3,000 -> ₹60.
 */
export function computeFlatPlanReferralCommission(params: {
  referralCommissionEnabled: boolean;
  approvedPaymentPaise: number;
  cutoffDay: number;
  approvalDayOfMonthIst: number;
  rateBps?: number;
}): FlatPlanCommissionResult {
  const {
    referralCommissionEnabled,
    approvedPaymentPaise,
    cutoffDay,
    approvalDayOfMonthIst,
    rateBps = 200,
  } = params;

  if (!referralCommissionEnabled) {
    return { eligible: false, rateBps: 0, commissionPaise: 0 };
  }
  if (
    !Number.isInteger(cutoffDay) ||
    cutoffDay < 1 ||
    cutoffDay > 31 ||
    !Number.isInteger(approvalDayOfMonthIst) ||
    approvalDayOfMonthIst < 1 ||
    approvalDayOfMonthIst > 31
  ) {
    throw new RangeError('cutoffDay and approvalDayOfMonthIst must be integers between 1 and 31.');
  }

  if (approvalDayOfMonthIst > cutoffDay) {
    return { eligible: false, rateBps: 0, commissionPaise: 0 };
  }

  return {
    eligible: true,
    rateBps,
    commissionPaise: calculateCommissionPaise(approvedPaymentPaise, rateBps),
  };
}
