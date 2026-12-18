import { z } from 'zod';
import { ACCOUNT_STATUSES, PLAN_STATUSES, type AccountStatus, type PlanStatus } from './enums.js';

export const monthlyScheduleRowInputSchema = z.object({
  monthNumber: z.coerce.number().int().min(1, 'Month number must be >= 1.').max(120),
  installmentRupees: z.coerce
    .number()
    .positive('Installment amount must be greater than ₹0.')
    .max(10_000_000),
  prizeRupees: z.coerce
    .number()
    .nonnegative('Prize amount cannot be negative.')
    .max(500_000_000),
  dueDateLabel: z.string().trim().min(1, 'Due date label is required.').max(60),
  specialBenefit: z
    .string()
    .trim()
    .max(160)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  description: z
    .string()
    .trim()
    .max(240)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  isActive: z.boolean().default(true),
});

export type MonthlyScheduleRowInput = z.infer<typeof monthlyScheduleRowInputSchema>;

export const adminUpsertPlanSchema = z
  .object({
    name: z.string().trim().min(3, 'Plan name must be at least 3 characters.').max(140),
    planCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9-]{3,24}$/, 'Plan code must be 3–24 uppercase letters, numbers, or hyphens.'),
    category: z.string().trim().min(2, 'Category is required.').max(60),
    shortDescription: z.string().trim().min(10, 'Short description must be at least 10 characters.').max(300),
    fullDescription: z.string().trim().min(10, 'Full description must be at least 10 characters.').max(2000),
    maxSeats: z.coerce.number().int().min(2, 'Minimum 2 seats required.').max(500),
    startDateLabel: z.string().trim().min(2, 'Start date is required.').max(60),
    endDateLabel: z.string().trim().min(2, 'End date is required.').max(60),
    upiId: z
      .string()
      .trim()
      .regex(/^[\w.-]{2,}@[a-zA-Z]{2,}$/, 'Enter a valid UPI ID (e.g., magizhchit@upi).'),
    status: z.enum(PLAN_STATUSES).default('DRAFT'),
    applicableFees: z.string().trim().min(2).max(500),
    paymentDeadlines: z.string().trim().min(2).max(500),
    termsAndConditions: z.array(z.string().trim().min(3)).min(1, 'Add at least one term & condition.'),
    importantConditions: z.array(z.string().trim().min(3)).default([]),
    allocationAndSelectionRules: z.array(z.string().trim().min(3)).default([]),
    prizeEligibility: z.array(z.string().trim().min(3)).default([]),
    cancellationAndDefaultRules: z.array(z.string().trim().min(3)).default([]),
    additionalBiddingEnabled: z.boolean().default(false),
    additionalBiddingAmountRupees: z.coerce
      .number()
      .nonnegative('Additional bidding amount cannot be negative.')
      .max(10_000_000)
      .default(0),
    referralCommissionEnabled: z.boolean().default(false),
    referralCommissionRatePercent: z.coerce.number().min(0).max(100).default(2),
    referralCutoffDay: z.coerce
      .number()
      .int('Cut-off day must be a whole number.')
      .min(1, 'Cut-off day must be between 1 and 31.')
      .max(31, 'Cut-off day must be between 1 and 31.')
      .default(15),
    changeReason: z.string().trim().max(300).optional(),
    monthlySchedules: z
      .array(monthlyScheduleRowInputSchema)
      .min(1, 'Plan must include at least 1 monthly schedule row.')
      .max(120),
  })
  .refine(
    (data) => {
      const nums = data.monthlySchedules.map((r) => r.monthNumber);
      return new Set(nums).size === nums.length;
    },
    {
      message: 'Each month number in the schedule must be unique.',
      path: ['monthlySchedules'],
    },
  )
  .refine(
    (data) => !data.additionalBiddingEnabled || data.additionalBiddingAmountRupees > 0,
    {
      message: 'Enter an Additional Bidding Amount greater than ₹0 when Additional Bidding is ON.',
      path: ['additionalBiddingAmountRupees'],
    },
  );

export type AdminUpsertPlanInput = z.infer<typeof adminUpsertPlanSchema>;

export const adminPlanStatusSchema = z.object({
  status: z.enum(PLAN_STATUSES),
  reason: z.string().trim().max(300).optional(),
});

export const adminMemberStatusSchema = z.object({
  status: z.enum(ACCOUNT_STATUSES),
  reason: z.string().trim().min(3, 'Provide a brief reason for the audit log.').max(300),
});

export const adminSettingsUpdateSchema = z.object({
  organizationName: z.string().trim().min(2).max(120),
  defaultUpiId: z
    .string()
    .trim()
    .regex(/^[\w.-]{2,}@[a-zA-Z]{2,}$/, 'Enter a valid default UPI ID.'),
  supportEmail: z.string().trim().email(),
  officeHours: z.string().trim().min(3).max(120),
});

export type AdminSettingsUpdateInput = z.infer<typeof adminSettingsUpdateSchema>;

export interface AdminDashboardMetrics {
  totalMembers: number;
  activeMembers: number;
  pendingMembers: number;
  rejectedMembers: number;
  totalPlans: number;
  totalPublishedPlans: number;
  activePlansWithEnrollments: number;
  pendingActivationRequests: number;
  pendingPaymentRequests: number;
  approvedPaymentsCount: number;
  approvedPaymentsTotalPaise: number;
  rejectedPaymentsCount: number;
  referralCommissionTotalPaise: number;
}

export interface AdminPlanVersionView {
  versionNumber: number;
  changeReason: string;
  createdByAdminId: string;
  createdAt: string;
  monthCount: number;
  minInstallmentPaise: number;
  maxInstallmentPaise: number;
  totalContributionPaise: number;
  totalPrizeSchedulePaise: number;
  monthlySchedules: Array<{
    monthNumber: number;
    installmentPaise: number;
    prizePaise: number;
    dueDateLabel: string;
    specialBenefit: string | null;
    description: string | null;
    isActive: boolean;
  }>;
}

export interface AdminPlanView {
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
  enrolledCount: number;
  applicableFees: string;
  paymentDeadlines: string;
  importantConditions: string[];
  allocationAndSelectionRules: string[];
  prizeEligibility: string[];
  cancellationAndDefaultRules: string[];
  termsAndConditions: string[];
  additionalBiddingEnabled?: boolean;
  additionalBiddingAmountPaise?: number;
  referralCommissionEnabled?: boolean;
  referralCommissionRateBps?: number;
  referralCutoffDay?: number;
  isIllustrativeDevCatalog: boolean;
  createdAt: string;
  updatedAt: string;
  activeVersion: AdminPlanVersionView;
  versions: AdminPlanVersionView[];
}

export interface AdminMemberListItem {
  userId: string;
  memberCode: string;
  referralCode: string;
  fullName: string;
  mobile: string;
  email: string;
  townCity: string;
  status: AccountStatus;
  activeEnrollmentsCount: number;
  pendingRequestsCount: number;
  referredByMemberCode: string | null;
  directReferralsCount: number;
  createdAt: string;
  enrollments: Array<{
    id: string;
    enrollmentCode: string;
    planName: string;
    planVersionNumber: number;
    status: string;
  }>;
}

export interface AdminAuditLogView {
  id: string;
  adminUserId: string;
  adminName: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  reason: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminSettingsView {
  organizationName: string;
  defaultUpiId: string;
  supportEmail: string;
  officeHours: string;
  updatedAt: string;
}
