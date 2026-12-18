import { z } from 'zod';
import type { ApprovalStatus } from './enums.js';

export const utrNumberSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{6,40}$/, 'Enter a valid UTR / transaction reference (6–40 letters or digits).');

export const memberPaymentSubmissionSchema = z.object({
  enrollmentId: z.string().trim().min(1, 'Select an active chit plan.'),
  installmentMonth: z.coerce.number().int().min(1, 'Select a valid month number.').max(120),
  amountRupees: z.coerce
    .number()
    .positive('Payment amount must be greater than ₹0.')
    .max(10_000_000, 'Amount exceeds maximum limit.'),
  utrNumber: utrNumberSchema,
  idempotencyKey: z.string().trim().min(8, 'Idempotency key is required.').max(120),
});

export type MemberPaymentSubmissionInput = z.infer<typeof memberPaymentSubmissionSchema>;

export const adminApprovePaymentSchema = z.object({
  approvedAmountRupees: z.coerce.number().positive().max(10_000_000).optional(),
  adminRemarks: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(120).optional(),
});

export type AdminApprovePaymentInput = z.infer<typeof adminApprovePaymentSchema>;

export const adminRejectPaymentSchema = z.object({
  adminRemarks: z
    .string()
    .trim()
    .min(3, 'Please provide a clear rejection reason for the member and audit log.')
    .max(500),
});

export type AdminRejectPaymentInput = z.infer<typeof adminRejectPaymentSchema>;

export interface AdminPaymentSubmissionView {
  id: string;
  enrollmentId: string;
  enrollmentCode: string;
  memberId: string;
  memberCode: string;
  memberName: string;
  memberMobile: string;
  planId: string;
  planName: string;
  installmentMonth: number;
  scheduledInstallmentPaise: number;
  submittedAmountPaise: number;
  utrNumber: string;
  proofMimeType: string;
  submittedAt: string;
  status: ApprovalStatus;
  approvedAmountPaise: number | null;
  adminRemarks: string | null;
  reviewedAt: string | null;
}
