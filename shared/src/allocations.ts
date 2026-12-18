import { z } from 'zod';
import type { ApprovalStatus } from './enums.js';

export const memberAllocationRequestSchema = z.object({
  enrollmentId: z.string().trim().min(1, 'Select an active chit plan enrollment.'),
  requestedMonth: z.coerce.number().int().min(1, 'Select a valid month.').max(120),
  memberNote: z.string().trim().max(400).optional(),
});

export type MemberAllocationRequestInput = z.infer<typeof memberAllocationRequestSchema>;

export const adminApproveAllocationSchema = z.object({
  seatNumber: z.coerce.number().int().min(1).max(1000).optional(),
  adminRemarks: z.string().trim().max(500).optional(),
});

export type AdminApproveAllocationInput = z.infer<typeof adminApproveAllocationSchema>;

export const adminRejectAllocationSchema = z.object({
  adminRemarks: z
    .string()
    .trim()
    .min(3, 'Provide clear rejection remarks (at least 3 characters).')
    .max(500),
});

export type AdminRejectAllocationInput = z.infer<typeof adminRejectAllocationSchema>;

export const adminUpdateSeatLimitSchema = z.object({
  maxSeats: z.coerce.number().int().min(1, 'Minimum 1 seat required.').max(500),
  reason: z.string().trim().min(5, 'Provide a brief audit reason (min 5 chars).').max(300),
});

export type AdminUpdateSeatLimitInput = z.infer<typeof adminUpdateSeatLimitSchema>;

export interface EligibilitySnapshot {
  accountActive: boolean;
  enrollmentActive: boolean;
  approvedMonthsPaidCount: number;
  totalApprovedPaidPaise: number;
  alreadyAllocated: boolean;
  planUsedSeats: number;
  planMaxSeats: number;
  hasAvailableSeatCapacity: boolean;
}

export interface MemberEnrollmentEligibilityView {
  enrollmentId: string;
  enrollmentCode: string;
  planId: string;
  planName: string;
  durationMonths: number;
  currentMonth: number;
  eligibility: EligibilitySnapshot;
  canSubmitRequest: boolean;
  blockReason: string | null;
  publishedAllocationRules: string[];
  publishedEligibilityRules: string[];
  monthOptions: Array<{
    monthNumber: number;
    prizePaise: number;
    dueDateLabel: string;
  }>;
}

export interface AllocationRequestView {
  id: string;
  enrollmentId: string;
  enrollmentCode: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  planId: string;
  planName: string;
  requestedMonth: number;
  publishedPrizePaise: number;
  eligibilitySnapshot: EligibilitySnapshot;
  memberNote: string | null;
  status: ApprovalStatus;
  adminRemarks: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AllocationRecordView {
  id: string;
  requestId: string;
  enrollmentId: string;
  enrollmentCode: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  planId: string;
  planName: string;
  seatNumber: number;
  allocatedMonth: number;
  prizePaise: number;
  approvedByAdminName: string;
  allocatedAt: string;
}

export interface AdminPlanSeatCapacityView {
  planId: string;
  planCode: string;
  planName: string;
  status: string;
  allocatedSeats: number;
  maxSeats: number;
  pendingRequests: number;
}
