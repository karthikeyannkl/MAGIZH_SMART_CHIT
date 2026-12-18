import type {
  PublicContactInquiryInput,
  PublicPlanDetail,
  PublicPlanSummary,
} from '@magizh/shared';

const API_BASE = '/chit/api/v1/public';

export class ApiError extends Error {
  status: number;
  code?: string;
  fieldErrors?: Record<string, string[] | undefined>;

  constructor(
    message: string,
    status: number,
    code?: string,
    fieldErrors?: Record<string, string[] | undefined>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export async function fetchPublishedPlans(params?: {
  category?: string;
  search?: string;
}): Promise<PublicPlanSummary[]> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.search?.trim()) qs.set('search', params.search.trim());

  const query = qs.toString() ? `?${qs.toString()}` : '';
  const res = await fetch(`${API_BASE}/plans${query}`, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    throw new ApiError('Unable to load published chit plans.', res.status);
  }
  const data = (await res.json()) as { plans: PublicPlanSummary[] };
  return data.plans;
}

export async function fetchPublishedPlanDetail(slug: string): Promise<PublicPlanDetail> {
  const res = await fetch(`${API_BASE}/plans/${encodeURIComponent(slug)}`, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      error?: string;
      message?: string;
    } | null;
    throw new ApiError(
      body?.message ?? 'Unable to load chit plan details.',
      res.status,
      body?.error,
    );
  }

  const data = (await res.json()) as { plan: PublicPlanDetail };
  return data.plan;
}

export async function submitContactInquiry(input: PublicContactInquiryInput): Promise<{
  status: string;
  referenceId: string;
  receivedAt: string;
  message: string;
}> {
  const res = await fetch(`${API_BASE}/contact`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(input),
  });

  const body = (await res.json().catch(() => ({}))) as {
    status?: string;
    referenceId?: string;
    receivedAt?: string;
    message?: string;
    error?: string;
    fieldErrors?: Record<string, string[] | undefined>;
  };

  if (!res.ok) {
    throw new ApiError(
      body.message ?? 'Could not submit your inquiry. Please check the form.',
      res.status,
      body.error,
      body.fieldErrors,
    );
  }

  return {
    status: body.status ?? 'received',
    referenceId: body.referenceId ?? '',
    receivedAt: body.receivedAt ?? new Date().toISOString(),
    message: body.message ?? 'Inquiry received.',
  };
}
