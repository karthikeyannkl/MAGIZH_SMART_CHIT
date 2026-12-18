import type {
  AdminActivationRequestItem,
  AdminChangePasswordInput,
  AdminLoginInput,
  AdminReviewDecisionInput,
  AuthenticatedAdminView,
  AuthenticatedMemberView,
  ChangePasswordInput,
  ForgotPasswordInput,
  MemberLoginInput,
  PublicActivationRegistrationInput,
  ResetPasswordInput,
} from '@magizh/shared';
import { ApiError } from './publicApi';

const API_V1 = '/chit/api/v1';

async function jsonRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_V1}${path}`, {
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
      body.message ?? 'Request failed. Please try again.',
      res.status,
      body.error,
      body.fieldErrors,
    );
  }

  return body as T;
}

export function submitPublicActivationRequest(input: PublicActivationRegistrationInput) {
  return jsonRequest<{
    requestId: string;
    memberCode: string;
    accountStatus: string;
    requestStatus: string;
    planName: string;
    resolvedReferrerName: string | null;
    message: string;
  }>('/public/activation-requests', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function memberLogin(input: MemberLoginInput) {
  return jsonRequest<{ member: AuthenticatedMemberView }>('/auth/member/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchMemberSession() {
  return jsonRequest<{ member: AuthenticatedMemberView }>('/auth/member/me');
}

export function memberLogout() {
  return jsonRequest<{ status: string }>('/auth/member/logout', { method: 'POST' });
}

export function memberForgotPassword(input: ForgotPasswordInput) {
  return jsonRequest<{ status: string; message: string; devResetToken?: string }>(
    '/auth/member/forgot-password',
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}

export function memberResetPassword(input: ResetPasswordInput) {
  return jsonRequest<{ status: string; message: string }>('/auth/member/reset-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function memberChangePassword(input: ChangePasswordInput) {
  return jsonRequest<{ status: string; message: string }>('/auth/member/change-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminLogin(input: AdminLoginInput) {
  return jsonRequest<{ admin: AuthenticatedAdminView }>('/auth/admin/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function fetchAdminSession() {
  return jsonRequest<{ admin: AuthenticatedAdminView }>('/auth/admin/me');
}

export function adminLogout() {
  return jsonRequest<{ status: string }>('/auth/admin/logout', { method: 'POST' });
}

export function adminChangePassword(input: AdminChangePasswordInput) {
  return jsonRequest<{
    status: string;
    revokedOtherSessions: number;
    message: string;
  }>('/auth/admin/change-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function adminRevokeAllSessions() {
  return jsonRequest<{
    status: string;
    revokedCount: number;
    message: string;
  }>('/auth/admin/revoke-all-sessions', {
    method: 'POST',
  });
}

export function fetchAdminActivationRequests(status = 'ALL') {
  const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  return jsonRequest<{ requests: AdminActivationRequestItem[]; count: number }>(
    `/admin/activation-requests${qs}`,
  );
}

export function approveAdminActivationRequest(id: string, input: AdminReviewDecisionInput = {}) {
  return jsonRequest<{
    status: string;
    requestId: string;
    enrollmentId: string;
    enrollmentCode: string;
    memberCode: string;
    linkedReferrerMemberCode: string | null;
  }>(`/admin/activation-requests/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function rejectAdminActivationRequest(id: string, input: AdminReviewDecisionInput = {}) {
  return jsonRequest<{ status: string; requestId: string; accountStatus: string }>(
    `/admin/activation-requests/${encodeURIComponent(id)}/reject`,
    {
      method: 'POST',
      body: JSON.stringify(input),
    },
  );
}
