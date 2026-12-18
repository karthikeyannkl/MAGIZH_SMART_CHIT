import { z } from 'zod';
import type { ApprovalStatus, CommissionAdjustmentStatus } from './enums.js';

export interface ReferralCommissionLedgerView {
  id: string;
  paymentLedgerId: string;
  paymentSubmissionId: string;
  payingMemberId: string;
  payingMemberCode: string;
  payingMemberName: string;
  referringMemberId: string;
  referringMemberCode: string;
  referringMemberName: string;
  planId: string;
  planName: string;
  enrollmentCode: string;
  paymentMonth: number;
  eligiblePaymentSeqNo: number;
  approvedPaymentPaise: number;
  commissionRateBps: number;
  commissionPaise: number;
  cutoffEligible: boolean;
  cutoffDayApplied?: number;
  cutoffDateBasis?: 'ADMIN_APPROVAL_DATE_IST' | 'SUBMISSION_DATE_IST';
  cutoffEvaluatedDateIst: string;
  paymentSubmittedAt?: string | null;
  paymentApprovedAt?: string | null;
  adjustmentStatus: CommissionAdjustmentStatus;
  approvalStatus: ApprovalStatus;
  calculatedAt: string;
}

export interface LeaderAdjustmentView {
  leaderMemberId: string;
  leaderEnrollmentId: string;
  leaderEnrollmentCode: string;
  leaderPlanName: string;
  targetMonth: number;
  originalInstallmentPaise: number;
  commissionDeductionPaise: number;
  netAmountDuePaise: number;
  surplusHeldPaise: number;
  carriedInPaise?: number;
  carriedOutPaise?: number;
  updatedAt: string;
}

export interface AdminReferralTreeItem {
  relationshipId: string;
  referredMemberId: string;
  referredMemberCode: string;
  referredMemberName: string;
  referredMemberStatus: string;
  referrerMemberId: string;
  referrerMemberCode: string;
  referrerMemberName: string;
  lockedAt: string;
  approvedPaymentsCount: number;
  totalCommissionGeneratedPaise: number;
}

export const adminCorrectReferralSchema = z.object({
  newReferrerMemberCode: z
    .string()
    .trim()
    .toUpperCase()
    .min(3, 'Enter a valid referring Member ID / Referral ID.'),
  reason: z
    .string()
    .trim()
    .min(5, 'Provide a clear audit reason (at least 5 characters).')
    .max(300),
});

export type AdminCorrectReferralInput = z.infer<typeof adminCorrectReferralSchema>;

export interface CommissionPolicySnapshot {
  rateModel?: 'FLAT_PER_PLAN' | 'SEQUENCE_TIERS';
  sequenceScope: 'PER_ENROLLMENT' | 'PER_MEMBER';
  cutoffDateBasis: 'SUBMISSION_DATE_IST' | 'ADMIN_APPROVAL_DATE_IST';
  surplusPolicy: 'CARRY_FORWARD_NEXT_INSTALLMENT' | 'HOLD_FOR_ADMIN_REVIEW';
  multiPlanTarget: 'MATCHING_PLAN_THEN_OLDEST_ACTIVE';
  partialPaymentTrigger: 'FULL_MONTH_THRESHOLD_ONLY' | 'EVERY_APPROVED_PAYMENT';
  confirmedTiers: {
    firstBps: 200;
    secondBps: 300;
    thirdAndSubsequentBps: 500;
    afterCutoffBps: 0;
    cutoffDay: 15;
  };
}
