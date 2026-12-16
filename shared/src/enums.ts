export const ACCOUNT_STATUSES = ['PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const PORTAL_SCOPES = ['MEMBER', 'ADMIN'] as const;
export type PortalScope = (typeof PORTAL_SCOPES)[number];

export const PLAN_STATUSES = ['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED'] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const ENROLLMENT_STATUSES = ['ACTIVE', 'COMPLETED', 'DEFAULTED', 'CANCELLED'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const COMMISSION_ADJUSTMENT_STATUSES = [
  'PENDING',
  'APPLIED_TO_SAME_MONTH_INSTALLMENT',
  'ON_HOLD_PENDING_POLICY',
] as const;
export type CommissionAdjustmentStatus = (typeof COMMISSION_ADJUSTMENT_STATUSES)[number];

/**
 * Confirmed Q1 Payment-Sequence Commission Tiers (in basis points; 100 bps = 1%).
 * NOTE: Scope (per plan enrollment vs per member) remains Q1-Open and must not be assumed.
 */
export const CONFIRMED_COMMISSION_BPS = {
  FIRST_ELIGIBLE_PAYMENT: 200, // 2%
  SECOND_ELIGIBLE_PAYMENT: 300, // 3%
  THIRD_AND_SUBSEQUENT: 500, // 5%
  AFTER_CUTOFF_INELIGIBLE: 0, // 0% (after 15th cut-off)
} as const;

export const MONTHLY_CUTOFF_DAY = 15 as const;
