import type {
  AllocationRecordView,
  AllocationRequestView,
  LeaderAdjustmentView,
  MemberAdditionalPlanRequestInput,
  MemberAllocationRequestInput,
  MemberBankDetailsInput,
  MemberBankDetailsView,
  MemberDashboardSummary,
  MemberEnrollmentCard,
  MemberEnrollmentDetail,
  MemberEnrollmentEligibilityView,
  MemberNotificationView,
  MemberPaymentHistoryItem,
  MemberPendingRequestCard,
  MemberProfileUpdateInput,
  MemberReferralDashboardView,
  MemberSupportTicketInput,
  MemberSupportTicketView,
  PublicPlanSummary,
  ReferralCommissionLedgerView,
} from '@magizh/shared';
import { ApiError } from './publicApi';

const MEMBER_API = '/chit/api/v1/member';

async function memberRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${MEMBER_API}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  const body = (await res.json().catch(() => ({}))) as {
    error?: string;
    message?: string;
    fieldErrors?: Record<string, string[] | undefined>;
  };

  if (!res.ok) {
    throw new ApiError(
      body.message ?? 'Request failed.',
      res.status,
      body.error,
      body.fieldErrors,
    );
  }
  return body as T;
}

export function fetchMemberDashboard() {
  return memberRequest<{ dashboard: MemberDashboardSummary }>('/dashboard');
}

export function fetchMemberPlans() {
  return memberRequest<{
    enrollments: MemberEnrollmentCard[];
    pendingRequests: MemberPendingRequestCard[];
    availablePlans: PublicPlanSummary[];
  }>('/plans');
}

export function fetchMemberEnrollmentDetail(enrollmentId: string) {
  return memberRequest<{ enrollment: MemberEnrollmentDetail }>(
    `/plans/${encodeURIComponent(enrollmentId)}`,
  );
}

export function requestAdditionalMemberPlan(input: MemberAdditionalPlanRequestInput) {
  return memberRequest<{
    requestId: string;
    status: string;
    planName: string;
    message: string;
  }>('/plans/request-activation', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchMemberPaymentHistory() {
  return memberRequest<{ payments: MemberPaymentHistoryItem[] }>('/payment-history');
}

export function fetchMemberReferrals() {
  return memberRequest<{ referrals: MemberReferralDashboardView }>('/referrals/dashboard');
}

export function fetchMemberBankDetails() {
  return memberRequest<{ bankDetails: MemberBankDetailsView }>('/bank-details');
}

export function saveMemberBankDetails(input: MemberBankDetailsInput) {
  return memberRequest<{ bankDetails: MemberBankDetailsView; message: string }>('/bank-details', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function updateMemberProfile(input: MemberProfileUpdateInput) {
  return memberRequest<{
    profile: { memberCode: string; fullName: string; townCity: string };
    message: string;
  }>('/profile', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function fetchMemberSupportTickets() {
  return memberRequest<{ tickets: MemberSupportTicketView[] }>('/support-tickets');
}

export function createMemberSupportTicket(input: MemberSupportTicketInput) {
  return memberRequest<{ ticket: MemberSupportTicketView; message: string }>('/support-tickets', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchMemberUpiContext(enrollmentId: string) {
  return memberRequest<{
    upiContext: {
      enrollmentId: string;
      enrollmentCode: string;
      planName: string;
      upiId: string;
      payeeName: string;
      targetMonth: number;
      originalInstallmentPaise: number;
      commissionDeductionPaise: number;
      netAmountDuePaise: number;
    };
  }>(`/payments/upi-context/${encodeURIComponent(enrollmentId)}`);
}

export function fetchMemberCommissions() {
  return memberRequest<{
    commissions: ReferralCommissionLedgerView[];
    adjustments: LeaderAdjustmentView[];
  }>('/referrals/commissions');
}

export async function submitMemberPaymentProof(params: {
  enrollmentId: string;
  installmentMonth: number;
  amountRupees: number;
  utrNumber: string;
  idempotencyKey: string;
  proofFile: File;
}): Promise<{
  submission: MemberPaymentHistoryItem;
  idempotentReplay?: boolean;
  message: string;
}> {
  const formData = new FormData();
  formData.append('enrollmentId', params.enrollmentId);
  formData.append('installmentMonth', String(params.installmentMonth));
  formData.append('amountRupees', String(params.amountRupees));
  formData.append('utrNumber', params.utrNumber);
  formData.append('idempotencyKey', params.idempotencyKey);
  formData.append('proof', params.proofFile);

  const res = await fetch(`${MEMBER_API}/payments/submissions`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });

  const body = (await res.json().catch(() => ({}))) as {
    submission?: MemberPaymentHistoryItem;
    idempotentReplay?: boolean;
    message?: string;
    error?: string;
    fieldErrors?: Record<string, string[] | undefined>;
  };

  if (!res.ok) {
    throw new ApiError(
      body.message ?? 'Could not submit payment proof.',
      res.status,
      body.error,
      body.fieldErrors,
    );
  }

  return {
    submission: body.submission!,
    idempotentReplay: body.idempotentReplay,
    message: body.message ?? 'Payment submitted for verification.',
  };
}

export function getMemberPaymentProofUrl(submissionId: string): string {
  return `${MEMBER_API}/payments/${encodeURIComponent(submissionId)}/proof`;
}

export function fetchMemberAllocations() {
  return memberRequest<{
    enrollments: MemberEnrollmentEligibilityView[];
    requests: AllocationRequestView[];
    records: AllocationRecordView[];
  }>('/allocations');
}

export function submitMemberAllocationRequest(input: MemberAllocationRequestInput) {
  return memberRequest<{ request: AllocationRequestView; message: string }>(
    '/allocations/requests',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function fetchMemberNotifications() {
  return memberRequest<{
    notifications: MemberNotificationView[];
    unreadCount: number;
  }>('/notifications');
}

export function markMemberNotificationRead(id: string) {
  return memberRequest<{ notification: MemberNotificationView }>(
    `/notifications/${encodeURIComponent(id)}/read`,
    {
      method: 'PATCH',
    },
  );
}

export function markAllMemberNotificationsRead() {
  return memberRequest<{ updatedCount: number; message: string }>('/notifications/read-all', {
    method: 'POST',
  });
}
