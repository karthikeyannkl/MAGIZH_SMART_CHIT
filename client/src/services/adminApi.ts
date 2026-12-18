import type {
  AccountStatus,
  AdminApproveAllocationInput,
  AdminApprovePaymentInput,
  AdminAuditLogView,
  AdminCorrectReferralInput,
  AdminDashboardMetrics,
  AdminMemberListItem,
  AdminNotificationOverview,
  AdminPaymentSubmissionView,
  AdminPlanSeatCapacityView,
  AdminPlanView,
  AdminReferralTreeItem,
  AdminRejectAllocationInput,
  AdminRejectPaymentInput,
  AdminSendNotificationInput,
  AdminSettingsUpdateInput,
  AdminSettingsView,
  AdminUpdateSeatLimitInput,
  AdminUpsertPlanInput,
  AllocationRecordView,
  AllocationRequestView,
  CommissionPolicySnapshot,
  CommissionReportRow,
  CommissionReportSummary,
  LeaderAdjustmentView,
  MemberReportRow,
  MemberReportSummary,
  PaymentReportRow,
  PaymentReportSummary,
  PlanStatus,
  ReferralCommissionLedgerView,
  ReferralReportRow,
  ReferralReportSummary,
  ReportPlanOption,
  ReportType,
} from '@magizh/shared';
import { ApiError } from './publicApi';

const ADMIN_API = '/chit/api/v1/admin';

async function adminRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${ADMIN_API}${path}`, {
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
      body.message ?? 'Administrator request failed.',
      res.status,
      body.error,
      body.fieldErrors,
    );
  }
  return body as T;
}

export function fetchAdminDashboard() {
  return adminRequest<{ metrics: AdminDashboardMetrics }>('/dashboard');
}

export function fetchAdminPlans() {
  return adminRequest<{ plans: AdminPlanView[]; count: number }>('/plans');
}

export function fetchAdminPlanById(id: string) {
  return adminRequest<{ plan: AdminPlanView }>(`/plans/${encodeURIComponent(id)}`);
}

export function createAdminPlan(input: AdminUpsertPlanInput) {
  return adminRequest<{ plan: AdminPlanView; message: string }>('/plans', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAdminPlan(id: string, input: AdminUpsertPlanInput) {
  return adminRequest<{ plan: AdminPlanView; createdNewVersion: boolean; message: string }>(
    `/plans/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      body: JSON.stringify(input),
    },
  );
}

export function updateAdminPlanStatus(id: string, status: PlanStatus, reason?: string) {
  return adminRequest<{ plan: AdminPlanView; message: string }>(
    `/plans/${encodeURIComponent(id)}/status`,
    {
      method: 'POST',
      body: JSON.stringify({ status, reason }),
    },
  );
}

export function fetchAdminMembers(params?: { search?: string; status?: string }) {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return adminRequest<{ members: AdminMemberListItem[]; count: number }>(`/members${query}`);
}

export function updateAdminMemberStatus(userId: string, status: AccountStatus, reason: string) {
  return adminRequest<{ status: AccountStatus; message: string }>(
    `/members/${encodeURIComponent(userId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    },
  );
}

export function fetchAdminAuditLogs(action = 'ALL') {
  const qs = action && action !== 'ALL' ? `?action=${encodeURIComponent(action)}` : '';
  return adminRequest<{ logs: AdminAuditLogView[]; count: number }>(`/audit-logs${qs}`);
}

export function fetchAdminSettings() {
  return adminRequest<{ settings: AdminSettingsView }>('/settings');
}

export function updateAdminSettings(input: AdminSettingsUpdateInput) {
  return adminRequest<{ settings: AdminSettingsView; message: string }>('/settings', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function fetchAdminPaymentSubmissions(params?: { status?: string; search?: string }) {
  const qs = new URLSearchParams();
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return adminRequest<{ submissions: AdminPaymentSubmissionView[]; count: number }>(
    `/payments/submissions${query}`,
  );
}

export function approveAdminPayment(id: string, input: AdminApprovePaymentInput = {}) {
  return adminRequest<{
    status: string;
    idempotentReplay: boolean;
    message: string;
  }>(`/payments/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function rejectAdminPayment(id: string, input: AdminRejectPaymentInput) {
  return adminRequest<{ status: string; submissionId: string; message: string }>(
    `/payments/${encodeURIComponent(id)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function getAdminPaymentProofUrl(submissionId: string): string {
  return `${ADMIN_API}/payments/${encodeURIComponent(submissionId)}/proof`;
}

export function fetchAdminReferrals() {
  return adminRequest<{ referrals: AdminReferralTreeItem[]; count: number }>('/referrals');
}

export function correctAdminReferral(memberId: string, input: AdminCorrectReferralInput) {
  return adminRequest<{
    status: string;
    referredMemberCode: string;
    referrerMemberCode: string;
    message: string;
  }>(`/referrals/${encodeURIComponent(memberId)}/correct`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchAdminCommissions(filter = 'ALL') {
  const qs = filter && filter !== 'ALL' ? `?filter=${encodeURIComponent(filter)}` : '';
  return adminRequest<{
    commissions: ReferralCommissionLedgerView[];
    adjustments: LeaderAdjustmentView[];
    policy: CommissionPolicySnapshot;
    summary: {
      totalEntries: number;
      totalCommissionPaise: number;
      totalHeldSurplusPaise: number;
    };
  }>(`/commissions${qs}`);
}

export function fetchAdminAllocations(status = 'ALL') {
  const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  return adminRequest<{
    seatCapacities: AdminPlanSeatCapacityView[];
    requests: AllocationRequestView[];
    records: AllocationRecordView[];
  }>(`/allocations/overview${qs}`);
}

export function updateAdminPlanSeatLimit(planId: string, input: AdminUpdateSeatLimitInput) {
  return adminRequest<{ planId: string; maxSeats: number; message: string }>(
    `/allocations/plans/${encodeURIComponent(planId)}/seat-limit`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    },
  );
}

export function approveAdminAllocation(requestId: string, input: AdminApproveAllocationInput = {}) {
  return adminRequest<{ status: string; record: AllocationRecordView; message: string }>(
    `/allocations/requests/${encodeURIComponent(requestId)}/approve`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function rejectAdminAllocation(requestId: string, input: AdminRejectAllocationInput) {
  return adminRequest<{ status: string; requestId: string; message: string }>(
    `/allocations/requests/${encodeURIComponent(requestId)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export interface AdminReportFilterParams {
  fromDate?: string;
  toDate?: string;
  planId?: string;
  status?: string;
  search?: string;
}

function buildReportQueryString(params?: AdminReportFilterParams, extra?: Record<string, string>): string {
  const qs = new URLSearchParams();
  if (params?.fromDate) qs.set('fromDate', params.fromDate);
  if (params?.toDate) qs.set('toDate', params.toDate);
  if (params?.planId && params.planId !== 'ALL') qs.set('planId', params.planId);
  if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      qs.set(k, v);
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export type AdminReportResponse =
  | {
      reportType: 'members';
      generatedAt: string;
      summary: MemberReportSummary;
      rows: MemberReportRow[];
      planOptions: ReportPlanOption[];
    }
  | {
      reportType: 'payments';
      generatedAt: string;
      summary: PaymentReportSummary;
      rows: PaymentReportRow[];
      planOptions: ReportPlanOption[];
    }
  | {
      reportType: 'referrals';
      generatedAt: string;
      summary: ReferralReportSummary;
      rows: ReferralReportRow[];
      planOptions: ReportPlanOption[];
    }
  | {
      reportType: 'commissions';
      generatedAt: string;
      summary: CommissionReportSummary;
      rows: CommissionReportRow[];
      planOptions: ReportPlanOption[];
      reconciliationNote?: string;
    };

export function fetchAdminReport(type: ReportType, params?: AdminReportFilterParams) {
  const query = buildReportQueryString(params);
  return adminRequest<AdminReportResponse>(`/reports/${encodeURIComponent(type)}${query}`);
}

export function getAdminReportCsvUrl(type: ReportType, params?: AdminReportFilterParams): string {
  const query = buildReportQueryString(params, { format: 'csv' });
  return `${ADMIN_API}/reports/${encodeURIComponent(type)}${query}`;
}

export function fetchAdminNotifications(params?: {
  category?: string;
  readStatus?: string;
  search?: string;
}) {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
  if (params?.readStatus && params.readStatus !== 'ALL') qs.set('readStatus', params.readStatus);
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return adminRequest<AdminNotificationOverview>(`/notifications${query}`);
}

export function sendAdminNotification(input: AdminSendNotificationInput) {
  return adminRequest<{
    recipientCount: number;
    notificationIds: string[];
    message: string;
  }>('/notifications', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
