import { z } from 'zod';
import type { AccountStatus, ApprovalStatus, CommissionAdjustmentStatus } from './enums.js';

export const REPORT_TYPES = ['members', 'payments', 'referrals', 'commissions'] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const NOTIFICATION_CATEGORIES = [
  'ANNOUNCEMENT',
  'PAYMENT',
  'ACTIVATION',
  'ALLOCATION',
  'REFERRAL',
  'SYSTEM',
] as const;
export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export const NOTIFICATION_AUDIENCES = [
  'ALL_ACTIVE_MEMBERS',
  'ALL_MEMBERS',
  'PLAN_MEMBERS',
  'SINGLE_MEMBER',
] as const;
export type NotificationAudience = (typeof NOTIFICATION_AUDIENCES)[number];

export const ReportQuerySchema = z.object({
  fromDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'From date must be YYYY-MM-DD.')
    .optional()
    .or(z.literal('')),
  toDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'To date must be YYYY-MM-DD.')
    .optional()
    .or(z.literal('')),
  planId: z.string().trim().optional(),
  status: z.string().trim().optional(),
  search: z.string().trim().max(100).optional(),
  format: z.enum(['json', 'csv']).optional(),
});

export type ReportQueryInput = z.infer<typeof ReportQuerySchema>;

export interface ReportPlanOption {
  id: string;
  planCode: string;
  name: string;
}

export interface ReportMemberOption {
  userId: string;
  memberCode: string;
  fullName: string;
  status: AccountStatus;
}

export interface MemberReportRow {
  memberId: string;
  memberCode: string;
  fullName: string;
  mobile: string;
  email: string;
  townCity: string;
  status: AccountStatus;
  referralCode: string;
  activePlanCount: number;
  pendingPlanCount: number;
  totalApprovedPaymentsPaise: number;
  totalPendingPaymentsPaise: number;
  registeredAt: string;
}

export interface MemberReportSummary {
  totalMembers: number;
  activeMembers: number;
  pendingMembers: number;
  otherStatusMembers: number;
  totalActiveEnrollments: number;
  totalApprovedPaymentsPaise: number;
  totalPendingPaymentsPaise: number;
}

export interface PaymentReportRow {
  submissionId: string;
  ledgerId: string | null;
  memberCode: string;
  memberName: string;
  planId: string;
  planName: string;
  enrollmentCode: string;
  installmentMonth: number;
  submittedAmountPaise: number;
  approvedAmountPaise: number | null;
  utrNumber: string;
  status: ApprovalStatus;
  submittedAt: string;
  reviewedAt: string | null;
  adminRemarks: string | null;
}

export interface PaymentReportSummary {
  totalSubmissions: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  totalApprovedLedgerPaise: number;
  totalPendingSubmissionsPaise: number;
  totalRejectedSubmissionsPaise: number;
}

export interface ReferralReportRow {
  relationshipId: string;
  referrerMemberCode: string;
  referrerName: string;
  referredMemberCode: string;
  referredName: string;
  referredStatus: AccountStatus;
  referredActivePlans: number;
  approvedPaymentsCount: number;
  totalApprovedPaymentPaise: number;
  totalCommissionEarnedPaise: number;
  lockedAt: string;
}

export interface ReferralReportSummary {
  totalRelationships: number;
  activeReferredMembers: number;
  pendingReferredMembers: number;
  totalQualifyingPayments: number;
  totalCommissionEarnedPaise: number;
}

export interface CommissionReportRow {
  commissionId: string;
  paymentLedgerId: string;
  payingMemberCode: string;
  payingMemberName: string;
  referringMemberCode: string;
  referringMemberName: string;
  planId: string;
  planName: string;
  paymentMonth: number;
  eligiblePaymentSeqNo: number;
  approvedPaymentPaise: number;
  commissionRateBps: number;
  commissionPaise: number;
  cutoffEligible: boolean;
  cutoffEvaluatedDateIst: string;
  adjustmentStatus: CommissionAdjustmentStatus;
  approvalStatus: ApprovalStatus;
  calculatedAt: string;
}

export interface CommissionReportSummary {
  totalEntries: number;
  eligibleEntries: number;
  postCutoffZeroEntries: number;
  totalApprovedCommissionPaise: number;
  adjustedCommissionPaise: number;
  pendingCommissionPaise: number;
  totalHeldSurplusPaise: number;
}

export const AdminSendNotificationSchema = z
  .object({
    audience: z.enum(NOTIFICATION_AUDIENCES),
    targetMemberId: z.string().trim().optional(),
    targetPlanId: z.string().trim().optional(),
    category: z.enum(NOTIFICATION_CATEGORIES),
    title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120, 'Title is too long.'),
    body: z
      .string()
      .trim()
      .min(5, 'Notification message must be at least 5 characters.')
      .max(1000, 'Notification message must be 1000 characters or fewer.'),
  })
  .superRefine((val, ctx) => {
    if (val.audience === 'SINGLE_MEMBER' && !val.targetMemberId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetMemberId'],
        message: 'Please select a target member.',
      });
    }
    if (val.audience === 'PLAN_MEMBERS' && !val.targetPlanId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetPlanId'],
        message: 'Please select a target chit plan.',
      });
    }
  });

export type AdminSendNotificationInput = z.infer<typeof AdminSendNotificationSchema>;

export interface AdminNotificationRecordView {
  id: string;
  userId: string;
  memberCode: string;
  memberName: string;
  category: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface AdminNotificationOverview {
  notifications: AdminNotificationRecordView[];
  summary: {
    totalSent: number;
    unreadCount: number;
    readCount: number;
  };
  memberOptions: ReportMemberOption[];
  planOptions: ReportPlanOption[];
}

export interface MemberNotificationView {
  id: string;
  category: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}
