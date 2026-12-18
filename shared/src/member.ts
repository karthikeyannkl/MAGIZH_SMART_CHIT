import { z } from 'zod';
import type {
  AccountStatus,
  ApprovalStatus,
  EnrollmentStatus,
} from './enums.js';
import type { PublicMonthlyScheduleRow } from './publicPlans.js';

export const memberAdditionalPlanRequestSchema = z.object({
  planSlug: z.string().trim().min(1, 'Please select a chit plan.'),
});

export type MemberAdditionalPlanRequestInput = z.infer<typeof memberAdditionalPlanRequestSchema>;

export const memberBankDetailsSchema = z.object({
  bankAccountHolder: z.string().trim().min(2, 'Enter the account holder name.').max(120),
  bankName: z.string().trim().min(2, 'Enter the bank name.').max(120),
  accountNumber: z
    .string()
    .trim()
    .regex(/^\d{9,18}$/, 'Enter a valid bank account number (9 to 18 digits).'),
  ifscCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Enter a valid 11-character IFSC code (e.g., SBIN0001234).'),
  upiId: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined))
    .refine((v) => !v || /^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(v), {
      message: 'Enter a valid UPI ID (e.g., name@upi).',
    }),
});

export type MemberBankDetailsInput = z.infer<typeof memberBankDetailsSchema>;

export const memberProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(2, 'Full Name must be at least 2 characters.').max(120),
  townCity: z.string().trim().min(2, 'Town / City is required.').max(100),
});

export type MemberProfileUpdateInput = z.infer<typeof memberProfileUpdateSchema>;

export const memberSupportTicketSchema = z.object({
  category: z.enum(['PLAN_QUERY', 'PAYMENT_VERIFICATION', 'REFERRAL', 'ACCOUNT', 'OTHER']),
  subject: z.string().trim().min(4, 'Subject must be at least 4 characters.').max(140),
  message: z.string().trim().min(10, 'Please describe your issue in at least 10 characters.').max(1500),
});

export type MemberSupportTicketInput = z.infer<typeof memberSupportTicketSchema>;

export interface MemberDashboardSummary {
  memberCode: string;
  fullName: string;
  accountStatus: AccountStatus;
  activePlanCount: number;
  pendingActivationCount: number;
  /** Strictly separated — never merged with pending payments */
  totalApprovedPaymentsPaise: number;
  /** Strictly separated — pending submissions awaiting Admin verification */
  totalPendingPaymentsPaise: number;
  nextPaymentDue: {
    enrollmentId: string;
    enrollmentCode: string;
    planName: string;
    monthNumber: number;
    dueDateLabel: string;
    originalInstallmentPaise: number;
    commissionDeductionPaise: number;
    netAmountDuePaise: number;
  } | null;
  carriedForwardCommissionBalancePaise?: number;
  totalOutstandingPaise: number;
}

export interface MemberEnrollmentCard {
  id: string;
  enrollmentCode: string;
  planId: string;
  planCode: string;
  planSlug: string;
  planName: string;
  planVersionNumber: number;
  durationMonths: number;
  currentMonth: number;
  currentMonthInstallmentPaise: number;
  status: EnrollmentStatus;
  activatedAt: string;
  totalScheduledPaise: number;
  totalApprovedPaidPaise: number;
  totalPendingPaidPaise: number;
  outstandingPaise: number;
}

export interface MemberPendingRequestCard {
  id: string;
  planId: string;
  planSlug: string;
  planCode: string;
  planName: string;
  durationMonths: number;
  status: ApprovalStatus;
  createdAt: string;
}

export interface MemberPaymentHistoryItem {
  id: string;
  enrollmentId: string;
  planName: string;
  paymentMonth: number;
  submittedAmountPaise: number;
  utrNumber: string;
  submittedAt: string;
  status: ApprovalStatus;
  approvedAmountPaise: number | null;
  adminRemarks: string | null;
}

export interface MemberEnrollmentDetail extends MemberEnrollmentCard {
  monthlySchedules: PublicMonthlyScheduleRow[];
  paymentHistory: MemberPaymentHistoryItem[];
  currentMonthBreakdown: {
    monthNumber: number;
    dueDateLabel: string;
    originalInstallmentPaise: number;
    commissionDeductionPaise: number;
    netAmountDuePaise: number;
  } | null;
}

export interface MemberBankDetailsView {
  bankAccountHolder: string | null;
  bankName: string | null;
  accountNumberMasked: string | null;
  ifscCode: string | null;
  upiId: string | null;
  updatedAt: string | null;
}

export interface MemberReferralDashboardView {
  referralCode: string;
  referralPath: string;
  totalDirectReferrals: number;
  activeReferrals: number;
  pendingReferrals: number;
  referralsWithApprovedPayments: number;
  commissionPendingPaise: number;
  commissionApprovedPaise: number;
  commissionAdjustedOrPaidPaise: number;
  carriedForwardBalancePaise?: number;
  directReferrals: Array<{
    memberCode: string;
    fullName: string;
    townCity: string;
    accountStatus: AccountStatus;
    joinedAt: string;
  }>;
}

export interface MemberSupportTicketView {
  id: string;
  ticketCode: string;
  category: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'RESOLVED';
  createdAt: string;
}
