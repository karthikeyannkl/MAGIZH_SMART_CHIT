import type {
  AccountStatus,
  AdminAuditLogView,
  AdminDashboardMetrics,
  AdminMemberListItem,
  AdminPlanView,
  AdminSettingsUpdateInput,
  AdminSettingsView,
  AdminUpsertPlanInput,
  PlanStatus,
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
