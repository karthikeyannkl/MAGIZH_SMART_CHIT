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
  'CARRIED_FORWARD',
  'ON_HOLD_PENDING_POLICY',
] as const;
export type CommissionAdjustmentStatus = (typeof COMMISSION_ADJUSTMENT_STATUSES)[number];

export const EXTERNAL_IDENTITY_PROVIDERS = ['MAGIZH_SHOPPING'] as const;
export type ExternalIdentityProvider = (typeof EXTERNAL_IDENTITY_PROVIDERS)[number];

export const EXTERNAL_LINK_STATUSES = ['PENDING_APPROVAL', 'VERIFIED', 'REVOKED'] as const;
export type ExternalLinkStatus = (typeof EXTERNAL_LINK_STATUSES)[number];

/**
 * Ratified Production Flat Referral Commission Rate (2% = 200 bps per plan when ON).
 */
export const FLAT_REFERRAL_COMMISSION_BPS = 200 as const;

/**
 * Legacy sequence constants retained for backward compatibility with shared money helpers.
 */
export const CONFIRMED_COMMISSION_BPS = {
  FIRST_ELIGIBLE_PAYMENT: 200, // 2%
  SECOND_ELIGIBLE_PAYMENT: 300, // 3%
  THIRD_AND_SUBSEQUENT: 500, // 5%
  AFTER_CUTOFF_INELIGIBLE: 0, // 0% (after cut-off)
} as const;

export const MONTHLY_CUTOFF_DAY = 15 as const;
