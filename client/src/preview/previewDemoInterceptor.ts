import {
  computeFlatPlanReferralCommission,
  computeLeaderInstallmentBreakdown,
  computeMemberEffectiveInstallmentPaise,
  computeScheduleTotals,
  formatINRFromPaise,
  rupeesToPaise,
  type AccountStatus,
  type AdminDashboardMetrics,
  type AdminMemberListItem,
  type AdminPlanVersionView,
  type AdminPlanView,
  type AdminReferralTreeItem,
  type AdminUpsertPlanInput,
  type AuthenticatedAdminView,
  type AuthenticatedMemberView,
  type MemberDashboardSummary,
  type MemberEnrollmentCard,
  type MemberEnrollmentDetail,
  type MemberEnrollmentEligibilityView,
  type MemberPaymentHistoryItem,
  type MemberReferralDashboardView,
  type MemberSupportTicketView,
  type PublicMonthlyScheduleRow,
  type PublicPlanDetail,
  type PublicPlanSummary,
  type ReferralCommissionLedgerView,
} from '@magizh/shared';
import {
  buildSampleReceiptSvg,
  loadPreviewDemoState,
  PREVIEW_ADMIN_SESSION_KEY,
  PREVIEW_MEMBER_SESSION_KEY,
  savePreviewDemoState,
  type PreviewDemoState,
} from './previewDemoData';

const DEMO_ADMIN_VIEW: AuthenticatedAdminView = {
  userId: 'demo_admin_1',
  fullName: 'MAGIZH Preview Admin (Demo)',
  email: 'preview-admin@demo.local',
  roleName: 'SUPER_ADMIN (PREVIEW)',
  permissions: [
    'plans.read',
    'plans.write',
    'activations.review',
    'members.read',
    'members.write',
    'payments.verify',
    'referrals.manage',
    'commissions.manage',
    'allocations.manage',
    'reports.read',
    'audit.read',
    'settings.write',
  ],
  portalScope: 'ADMIN',
};

export function enterPreviewAdminDemo(): void {
  sessionStorage.setItem(PREVIEW_ADMIN_SESSION_KEY, 'active');
}

export function enterPreviewMemberDemo(): void {
  sessionStorage.setItem(PREVIEW_MEMBER_SESSION_KEY, 'active');
}

export function isPreviewAdminSessionActive(): boolean {
  return sessionStorage.getItem(PREVIEW_ADMIN_SESSION_KEY) === 'active';
}

export function isPreviewMemberSessionActive(): boolean {
  return sessionStorage.getItem(PREVIEW_MEMBER_SESSION_KEY) === 'active';
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function toPublicSummary(plan: AdminPlanView): PublicPlanSummary {
  const v = plan.activeVersion;
  const minPrizePaise = Math.min(...v.monthlySchedules.map((r) => r.prizePaise));
  const maxPrizePaise = Math.max(...v.monthlySchedules.map((r) => r.prizePaise));
  return {
    id: plan.id,
    planCode: plan.planCode,
    slug: plan.slug,
    name: plan.name,
    category: plan.category,
    shortDescription: plan.shortDescription,
    durationMonths: v.monthCount,
    maxSeats: plan.maxSeats,
    status: plan.status,
    versionNumber: plan.activeVersionNumber,
    minInstallmentPaise: v.minInstallmentPaise,
    maxInstallmentPaise: v.maxInstallmentPaise,
    totalContributionPaise: v.totalContributionPaise,
    minPrizePaise,
    maxPrizePaise,
    totalPrizeSchedulePaise: v.totalPrizeSchedulePaise,
    prizeScheduleSummary: `Published prizes from ${formatINRFromPaise(minPrizePaise)} to ${formatINRFromPaise(maxPrizePaise)}`,
    importantConditions: plan.importantConditions,
    isIllustrativeDevCatalog: true,
  };
}

function toPublicDetail(plan: AdminPlanView): PublicPlanDetail {
  return {
    ...toPublicSummary(plan),
    fullDescription: plan.fullDescription,
    startDateLabel: plan.startDateLabel,
    endDateLabel: plan.endDateLabel,
    applicableFees: plan.applicableFees,
    paymentDeadlines: plan.paymentDeadlines,
    allocationAndSelectionRules: plan.allocationAndSelectionRules,
    prizeEligibility: plan.prizeEligibility,
    cancellationAndDefaultRules: plan.cancellationAndDefaultRules,
    termsAndConditions: plan.termsAndConditions,
    monthlySchedules: plan.activeVersion.monthlySchedules,
  };
}

function buildMemberSessionView(state: PreviewDemoState): AuthenticatedMemberView {
  const m = state.members[0];
  return {
    userId: m.userId,
    memberCode: m.memberCode,
    referralCode: m.referralCode,
    fullName: m.fullName,
    mobile: m.mobile,
    email: m.email,
    townCity: m.townCity,
    status: m.status,
    portalScope: 'MEMBER',
    enrollments: state.enrollments
      .filter((e) => e.memberId === m.userId)
      .map((e) => ({
        id: e.id,
        enrollmentCode: e.enrollmentCode,
        planId: e.planId,
        planSlug: e.planSlug,
        planName: e.planName,
        planVersionNumber: e.planVersionNumber,
        durationMonths: e.durationMonths,
        status: e.status,
        activatedAt: e.activatedAt,
      })),
    pendingRequests: state.activationRequests
      .filter((r) => r.memberId === m.userId && r.status === 'PENDING')
      .map((r) => ({
        id: r.id,
        planId: r.planId,
        planSlug: r.planSlug,
        planName: r.planName,
        status: r.status,
        createdAt: r.createdAt,
      })),
  };
}

/**
 * Resolves the effective member-facing monthly schedule for ONE specific enrollment.
 * When plan.additionalBiddingEnabled is ON and this specific enrollment has an Admin-approved
 * SeatAllocationRecord for month M, months > M automatically reflect (regular + additional)
 * as a SINGLE combined total (never shown separately on Member UI).
 * Other enrollments in the same plan without prize allocation remain completely unchanged.
 */
export function getEffectiveMemberSchedule(
  state: PreviewDemoState,
  enrollmentId: string,
): PublicMonthlyScheduleRow[] {
  const e = state.enrollments.find((x) => x.id === enrollmentId);
  if (!e) return [];
  const plan = state.plans.find((p) => p.id === e.planId);
  if (!plan) return [];
  const ver = plan.versions.find((v) => v.versionNumber === e.planVersionNumber) ?? plan.activeVersion;
  const allocRecord = state.allocationRecords.find((r) => r.enrollmentId === enrollmentId);
  const allocatedMonth = allocRecord ? allocRecord.allocatedMonth : null;

  return ver.monthlySchedules.map((row) => ({
    ...row,
    installmentPaise: computeMemberEffectiveInstallmentPaise({
      regularInstallmentPaise: row.installmentPaise,
      monthNumber: row.monthNumber,
      additionalBiddingEnabled: Boolean(plan.additionalBiddingEnabled),
      additionalBiddingAmountPaise: plan.additionalBiddingAmountPaise ?? 0,
      memberAllocatedMonth: allocatedMonth,
    }),
  }));
}

function getIstDayAndLabel(isoTimestamp: string): { dayOfMonth: number; label: string } {
  const date = new Date(isoTimestamp);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return { dayOfMonth: Number(d), label: `${y}-${m}-${d} (IST)` };
}

/**
 * Atomic, Idempotent Preview Payment Approval + Per-Plan Flat 2% Referral Commission Engine:
 * - Never generates duplicate commission for the same payment.
 * - Never alters historical payment or commission ledger records.
 * - Plan Referral OFF -> zero commission.
 * - Plan Referral ON -> flat 2% (no Level 1/2/3 split) on actual Admin-approved amount when
 *   approved on or before the plan's Admin-configured cut-off day; 0% after cut-off.
 */
export function approvePreviewPaymentInState(
  state: PreviewDemoState,
  submissionId: string,
  options: {
    approvedAmountRupees?: number;
    adminRemarks?: string;
    approvalIso?: string;
  } = {},
): {
  ok: boolean;
  statusCode: number;
  idempotentReplay: boolean;
  commissionRecord: ReferralCommissionLedgerView | null;
  message: string;
} {
  const sub = state.payments.find((p) => p.id === submissionId);
  if (!sub) {
    return {
      ok: false,
      statusCode: 404,
      idempotentReplay: false,
      commissionRecord: null,
      message: 'Submission not found.',
    };
  }
  if (sub.status === 'REJECTED') {
    return {
      ok: false,
      statusCode: 409,
      idempotentReplay: false,
      commissionRecord: null,
      message: 'Rejected payments cannot be approved or generate commission.',
    };
  }

  // Strict idempotency guard: never duplicate ledger or commission for same payment
  if (sub.status === 'APPROVED' && sub.ledgerId) {
    const existingComm =
      state.commissions.find(
        (c) => c.paymentSubmissionId === sub.id || c.paymentLedgerId === sub.ledgerId,
      ) ?? null;
    return {
      ok: true,
      statusCode: 200,
      idempotentReplay: true,
      commissionRecord: existingComm,
      message: `Payment ${sub.utrNumber} was already approved (idempotent replay, zero duplicates).`,
    };
  }

  const now = options.approvalIso ?? new Date().toISOString();
  const approvedAmountPaise =
    options.approvedAmountRupees !== undefined
      ? rupeesToPaise(Number(options.approvedAmountRupees))
      : sub.submittedAmountPaise;
  const ledgerId = `demo_led_${Date.now()}_${sub.id.slice(-4)}`;

  sub.status = 'APPROVED';
  sub.approvedAmountPaise = approvedAmountPaise;
  sub.adminRemarks = options.adminRemarks ? String(options.adminRemarks) : 'Verified in demo preview.';
  sub.reviewedAt = now;
  sub.ledgerId = ledgerId;

  let createdCommission: ReferralCommissionLedgerView | null = null;
  const plan = state.plans.find((p) => p.id === sub.planId);
  const rel = state.referrals.find((r) => r.referredMemberId === sub.memberId);

  if (
    plan &&
    plan.referralCommissionEnabled &&
    rel &&
    rel.referrerMemberId !== sub.memberId &&
    !state.commissions.some(
      (c) => c.paymentSubmissionId === sub.id || c.paymentLedgerId === ledgerId,
    )
  ) {
    const ist = getIstDayAndLabel(now);
    const cutoffDay = plan.referralCutoffDay ?? 15;
    const rateBps = plan.referralCommissionRateBps ?? 200;
    const calc = computeFlatPlanReferralCommission({
      referralCommissionEnabled: true,
      approvedPaymentPaise: approvedAmountPaise,
      cutoffDay,
      approvalDayOfMonthIst: ist.dayOfMonth,
      rateBps,
    });

    const payingMember = state.members.find((m) => m.userId === sub.memberId);
    const referringMember = state.members.find((m) => m.userId === rel.referrerMemberId);
    const enrollment = state.enrollments.find((e) => e.id === sub.enrollmentId);
    const enrollmentCode = enrollment?.enrollmentCode ?? sub.enrollmentId;

    const priorCount = state.commissions.filter(
      (c) => c.enrollmentCode === enrollmentCode && c.cutoffEligible,
    ).length;

    let adjustmentStatus: ReferralCommissionLedgerView['adjustmentStatus'] = 'PENDING';
    if (calc.commissionPaise > 0 && referringMember) {
      const leaderEnr =
        state.enrollments.find(
          (e) => e.memberId === referringMember.userId && e.planId === sub.planId && e.status === 'ACTIVE',
        ) ??
        state.enrollments.find((e) => e.memberId === referringMember.userId && e.status === 'ACTIVE');

      if (leaderEnr) {
        const leaderCard = buildMemberEnrollmentCard(state, leaderEnr.id);
        if (leaderCard) {
          const targetMonth = leaderCard.currentMonth;
          let adj = state.leaderAdjustments.find(
            (a) => a.leaderEnrollmentId === leaderEnr.id && a.targetMonth === targetMonth,
          );
          const nextTotalComm =
            (adj ? adj.commissionDeductionPaise + adj.surplusHeldPaise : 0) + calc.commissionPaise;
          const breakdown = computeLeaderInstallmentBreakdown(
            leaderCard.currentMonthInstallmentPaise,
            nextTotalComm,
          );
          if (!adj) {
            adj = {
              leaderMemberId: referringMember.userId,
              leaderEnrollmentId: leaderEnr.id,
              leaderEnrollmentCode: leaderEnr.enrollmentCode,
              leaderPlanName: leaderEnr.planName,
              targetMonth,
              originalInstallmentPaise: breakdown.originalInstallmentPaise,
              commissionDeductionPaise: breakdown.commissionDeductionPaise,
              netAmountDuePaise: breakdown.netAmountDuePaise,
              surplusHeldPaise: breakdown.surplusPaise,
              updatedAt: now,
            };
            state.leaderAdjustments.push(adj);
          } else {
            adj.originalInstallmentPaise = breakdown.originalInstallmentPaise;
            adj.commissionDeductionPaise = breakdown.commissionDeductionPaise;
            adj.netAmountDuePaise = breakdown.netAmountDuePaise;
            adj.surplusHeldPaise = breakdown.surplusPaise;
            adj.updatedAt = now;
          }
          adjustmentStatus = breakdown.requiresSurplusPolicyReview
            ? 'ON_HOLD_PENDING_POLICY'
            : 'APPLIED_TO_SAME_MONTH_INSTALLMENT';
        }
      }
    }

    createdCommission = {
      id: `demo_com_${Date.now()}`,
      paymentLedgerId: ledgerId,
      paymentSubmissionId: sub.id,
      payingMemberId: sub.memberId,
      payingMemberCode: payingMember?.memberCode ?? sub.memberId,
      payingMemberName: payingMember?.fullName ?? 'Member',
      referringMemberId: rel.referrerMemberId,
      referringMemberCode: referringMember?.memberCode ?? rel.referrerMemberId,
      referringMemberName: referringMember?.fullName ?? 'Leader',
      planId: sub.planId,
      planName: sub.planName,
      enrollmentCode,
      paymentMonth: sub.installmentMonth,
      eligiblePaymentSeqNo: calc.eligible ? priorCount + 1 : 0,
      approvedPaymentPaise: approvedAmountPaise,
      commissionRateBps: calc.rateBps,
      commissionPaise: calc.commissionPaise,
      cutoffEligible: calc.eligible,
      cutoffEvaluatedDateIst: ist.label,
      adjustmentStatus,
      approvalStatus: 'APPROVED',
      calculatedAt: now,
    };
    state.commissions.unshift(createdCommission);
  }

  addDemoAudit(state, 'PAYMENT_APPROVED', 'PaymentSubmission', sub.id, `Approved UTR ${sub.utrNumber}`, {
    approvedAmountPaise,
    ledgerId,
    commissionPaise: createdCommission?.commissionPaise ?? 0,
    cutoffEligible: createdCommission?.cutoffEligible ?? false,
  });

  return {
    ok: true,
    statusCode: 200,
    idempotentReplay: false,
    commissionRecord: createdCommission,
    message: `Demo payment ${sub.utrNumber} approved in preview session.`,
  };
}

function buildMemberEnrollmentCard(state: PreviewDemoState, enrollmentId: string): MemberEnrollmentCard | null {
  const e = state.enrollments.find((x) => x.id === enrollmentId);
  if (!e) return null;
  const schedules = getEffectiveMemberSchedule(state, enrollmentId);
  const enrPayments = state.payments.filter((p) => p.enrollmentId === e.id);
  const approvedPaid = enrPayments
    .filter((p) => p.status === 'APPROVED')
    .reduce((s, p) => s + (p.approvedAmountPaise ?? p.submittedAmountPaise), 0);
  const pendingPaid = enrPayments
    .filter((p) => p.status === 'PENDING')
    .reduce((s, p) => s + p.submittedAmountPaise, 0);
  const paidMonths = new Set(
    enrPayments.filter((p) => p.status === 'APPROVED').map((p) => p.installmentMonth),
  );
  const nextRow = schedules.find((r) => !paidMonths.has(r.monthNumber)) ?? schedules[schedules.length - 1];
  const totalScheduled = schedules.filter((r) => r.isActive).reduce((sum, r) => sum + r.installmentPaise, 0);

  return {
    id: e.id,
    enrollmentCode: e.enrollmentCode,
    planId: e.planId,
    planCode: e.planCode,
    planSlug: e.planSlug,
    planName: e.planName,
    planVersionNumber: e.planVersionNumber,
    durationMonths: e.durationMonths,
    currentMonth: nextRow?.monthNumber ?? 1,
    currentMonthInstallmentPaise: nextRow?.installmentPaise ?? 0,
    status: e.status,
    activatedAt: e.activatedAt,
    totalScheduledPaise: totalScheduled,
    totalApprovedPaidPaise: approvedPaid,
    totalPendingPaidPaise: pendingPaid,
    outstandingPaise: Math.max(0, totalScheduled - approvedPaid),
  };
}

function addDemoAudit(
  state: PreviewDemoState,
  action: string,
  entityType: string,
  entityId: string,
  reason: string,
  newValues: Record<string, unknown> | null = null,
) {
  state.auditLogs.unshift({
    id: `demo_aud_${Date.now()}`,
    adminUserId: DEMO_ADMIN_VIEW.userId,
    adminName: DEMO_ADMIN_VIEW.fullName,
    action,
    entityType,
    entityId,
    oldValues: null,
    newValues,
    reason: `[DEMO PREVIEW] ${reason}`,
    ipAddress: 'preview-browser',
    createdAt: new Date().toISOString(),
  });
}

async function parseJsonBody(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function handlePreviewApiRequest(
  urlObj: URL,
  method: string,
  init?: RequestInit,
): Promise<Response> {
  const path = urlObj.pathname.replace(/^\/chit\/api\/v1/, '');
  const state = loadPreviewDemoState();
  const now = new Date().toISOString();

  // ================= PUBLIC =================
  if (path === '/public/plans' && method === 'GET') {
    const category = urlObj.searchParams.get('category');
    const search = (urlObj.searchParams.get('search') ?? '').trim().toLowerCase();
    const published = state.plans
      .filter((p) => p.status === 'PUBLISHED')
      .filter((p) => !category || category === 'all' || p.category.toLowerCase() === category.toLowerCase())
      .filter(
        (p) =>
          !search ||
          `${p.name} ${p.planCode} ${p.category} ${p.shortDescription}`.toLowerCase().includes(search),
      )
      .map(toPublicSummary);
    return jsonResponse({ plans: published });
  }

  if (path.startsWith('/public/plans/') && method === 'GET') {
    const slug = decodeURIComponent(path.replace('/public/plans/', ''));
    const plan = state.plans.find((p) => p.slug === slug && p.status === 'PUBLISHED');
    if (!plan) return jsonResponse({ error: 'PLAN_NOT_FOUND', message: 'Published plan not found.' }, 404);
    return jsonResponse({ plan: toPublicDetail(plan) });
  }

  if (path === '/public/contact' && method === 'POST') {
    return jsonResponse({
      status: 'received',
      referenceId: `DEMO-INQ-${Date.now().toString().slice(-4)}`,
      receivedAt: now,
      message: 'Preview Mode: Sample contact inquiry recorded locally (no email sent).',
    });
  }

  if (path === '/public/activation-requests' && method === 'POST') {
    const body = await parseJsonBody(init);
    const plan = state.plans.find((p) => p.slug === body.planSlug && p.status === 'PUBLISHED');
    if (!plan) return jsonResponse({ error: 'PLAN_NOT_FOUND', message: 'Selected plan is not published.' }, 404);
    const nextNum = state.members.length + 1;
    const memberCode = `MG${String(nextNum).padStart(6, '0')}`;
    const userId = `demo_usr_${Date.now()}`;
    state.members.push({
      userId,
      memberCode,
      referralCode: memberCode,
      fullName: String(body.fullName ?? 'Demo Applicant'),
      mobile: String(body.mobile ?? `98765000${nextNum}`),
      email: String(body.email ?? `demo${nextNum}@example.com`),
      townCity: String(body.townCity ?? 'Coimbatore'),
      status: 'PENDING',
      createdAt: now,
      bankAccountHolder: null,
      bankName: null,
      accountNumberMasked: null,
      ifscCode: null,
      upiId: null,
      bankUpdatedAt: null,
    });
    const reqId = `demo_req_${Date.now()}`;
    state.activationRequests.unshift({
      id: reqId,
      memberId: userId,
      planId: plan.id,
      planSlug: plan.slug,
      planCode: plan.planCode,
      planName: plan.name,
      planVersionNumber: plan.activeVersionNumber,
      durationMonths: plan.activeVersion.monthCount,
      submittedReferralCode: body.referralCode ? String(body.referralCode).toUpperCase() : null,
      status: 'PENDING',
      adminNote: null,
      reviewedAt: null,
      createdAt: now,
    });
    savePreviewDemoState(state);
    return jsonResponse(
      {
        requestId: reqId,
        memberCode,
        accountStatus: 'PENDING',
        requestStatus: 'PENDING',
        planName: plan.name,
        resolvedReferrerName: body.referralCode ? 'Karthik Sundar (Demo)' : null,
        message: 'Preview Mode: Sample activation request submitted in Pending Approval status.',
      },
      201,
    );
  }

  // ================= AUTH =================
  if (path === '/auth/admin/login' && method === 'POST') {
    return jsonResponse(
      {
        error: 'PREVIEW_MODE_GATE_REQUIRED',
        message:
          'Static Preview Mode has no backend authentication server. Use the "Enter Admin Demo Preview" button below to inspect sample Admin screens (zero passwords are stored in frontend code).',
      },
      401,
    );
  }

  if (path === '/auth/member/login' && method === 'POST') {
    return jsonResponse(
      {
        error: 'PREVIEW_MODE_GATE_REQUIRED',
        message:
          'Static Preview Mode has no backend authentication server. Use the "Enter Member Demo Preview" button below to inspect sample Member screens.',
      },
      401,
    );
  }

  if (path === '/auth/admin/me' && method === 'GET') {
    if (!isPreviewAdminSessionActive()) {
      return jsonResponse({ error: 'ADMIN_UNAUTHORIZED', message: 'Admin preview session not active.' }, 401);
    }
    return jsonResponse({ admin: DEMO_ADMIN_VIEW });
  }

  if (path === '/auth/admin/logout' && method === 'POST') {
    sessionStorage.removeItem(PREVIEW_ADMIN_SESSION_KEY);
    return jsonResponse({ status: 'logged_out' });
  }

  if (path === '/auth/member/me' && method === 'GET') {
    if (!isPreviewMemberSessionActive()) {
      return jsonResponse({ error: 'MEMBER_UNAUTHORIZED', message: 'Member preview session not active.' }, 401);
    }
    return jsonResponse({ member: buildMemberSessionView(state) });
  }

  if (path === '/auth/member/logout' && method === 'POST') {
    sessionStorage.removeItem(PREVIEW_MEMBER_SESSION_KEY);
    return jsonResponse({ status: 'logged_out' });
  }

  if (path === '/auth/member/forgot-password' && method === 'POST') {
    return jsonResponse({
      status: 'ok',
      message: 'Preview Mode: Password reset requires a live backend server.',
    });
  }

  if (path === '/auth/member/change-password' && method === 'POST') {
    return jsonResponse({
      status: 'password_changed',
      message: 'Preview Mode: Simulated password change confirmation (no real credentials modified).',
    });
  }

  // ================= MEMBER PORTAL =================
  if (path.startsWith('/member/')) {
    if (!isPreviewMemberSessionActive()) {
      return jsonResponse({ error: 'MEMBER_UNAUTHORIZED', message: 'Enter Member Demo Preview first.' }, 401);
    }
    const member = state.members[0];
    const myEnrollments = state.enrollments.filter((e) => e.memberId === member.userId);

    if (path === '/member/dashboard' && method === 'GET') {
      const cards = myEnrollments
        .map((e) => buildMemberEnrollmentCard(state, e.id))
        .filter((x): x is MemberEnrollmentCard => x !== null);
      const adj = state.leaderAdjustments.find((a) => a.leaderMemberId === member.userId);
      const nextCard = cards.find((c) => c.id === adj?.leaderEnrollmentId) ?? cards[0];
      const dashboard: MemberDashboardSummary = {
        memberCode: member.memberCode,
        fullName: member.fullName,
        accountStatus: member.status,
        activePlanCount: cards.length,
        pendingActivationCount: state.activationRequests.filter(
          (r) => r.memberId === member.userId && r.status === 'PENDING',
        ).length,
        totalApprovedPaymentsPaise: cards.reduce((s, c) => s + c.totalApprovedPaidPaise, 0),
        totalPendingPaymentsPaise: cards.reduce((s, c) => s + c.totalPendingPaidPaise, 0),
        nextPaymentDue: nextCard
          ? {
              enrollmentId: nextCard.id,
              enrollmentCode: nextCard.enrollmentCode,
              planName: nextCard.planName,
              monthNumber: adj && adj.leaderEnrollmentId === nextCard.id ? adj.targetMonth : nextCard.currentMonth,
              dueDateLabel: `15th of Month ${adj && adj.leaderEnrollmentId === nextCard.id ? adj.targetMonth : nextCard.currentMonth}`,
              originalInstallmentPaise:
                adj && adj.leaderEnrollmentId === nextCard.id
                  ? adj.originalInstallmentPaise
                  : nextCard.currentMonthInstallmentPaise,
              commissionDeductionPaise:
                adj && adj.leaderEnrollmentId === nextCard.id ? adj.commissionDeductionPaise : 0,
              netAmountDuePaise:
                adj && adj.leaderEnrollmentId === nextCard.id
                  ? adj.netAmountDuePaise
                  : nextCard.currentMonthInstallmentPaise,
            }
          : null,
        totalOutstandingPaise: cards.reduce((s, c) => s + c.outstandingPaise, 0),
      };
      return jsonResponse({ dashboard });
    }

    if (path === '/member/plans' && method === 'GET') {
      const cards = myEnrollments
        .map((e) => buildMemberEnrollmentCard(state, e.id))
        .filter((x): x is MemberEnrollmentCard => x !== null);
      const pendingRequests = state.activationRequests
        .filter((r) => r.memberId === member.userId && r.status === 'PENDING')
        .map((r) => ({
          id: r.id,
          planId: r.planId,
          planSlug: r.planSlug,
          planCode: r.planCode,
          planName: r.planName,
          durationMonths: r.durationMonths,
          status: r.status,
          createdAt: r.createdAt,
        }));
      const availablePlans = state.plans.filter((p) => p.status === 'PUBLISHED').map(toPublicSummary);
      return jsonResponse({ enrollments: cards, pendingRequests, availablePlans });
    }

    if (path === '/member/plans/request-activation' && method === 'POST') {
      const body = await parseJsonBody(init);
      const plan = state.plans.find((p) => p.slug === body.planSlug && p.status === 'PUBLISHED');
      if (!plan) return jsonResponse({ error: 'PLAN_NOT_FOUND', message: 'Plan not found.' }, 404);
      const reqId = `demo_req_${Date.now()}`;
      state.activationRequests.unshift({
        id: reqId,
        memberId: member.userId,
        planId: plan.id,
        planSlug: plan.slug,
        planCode: plan.planCode,
        planName: plan.name,
        planVersionNumber: plan.activeVersionNumber,
        durationMonths: plan.activeVersion.monthCount,
        submittedReferralCode: null,
        status: 'PENDING',
        adminNote: null,
        reviewedAt: null,
        createdAt: now,
      });
      savePreviewDemoState(state);
      return jsonResponse(
        {
          requestId: reqId,
          status: 'PENDING',
          planName: plan.name,
          message: `Demo activation request submitted for ${plan.name}.`,
        },
        201,
      );
    }

    if (path.startsWith('/member/plans/') && method === 'GET') {
      const enrollmentId = decodeURIComponent(path.replace('/member/plans/', ''));
      const card = buildMemberEnrollmentCard(state, enrollmentId);
      if (!card) return jsonResponse({ error: 'ENROLLMENT_NOT_FOUND', message: 'Enrollment not found.' }, 404);
      const effectiveSchedules = getEffectiveMemberSchedule(state, enrollmentId);
      const adj = state.leaderAdjustments.find(
        (a) => a.leaderEnrollmentId === enrollmentId && a.targetMonth === card.currentMonth,
      );
      const history: MemberPaymentHistoryItem[] = state.payments
        .filter((p) => p.enrollmentId === enrollmentId)
        .map((p) => ({
          id: p.id,
          enrollmentId: p.enrollmentId,
          planName: p.planName,
          paymentMonth: p.installmentMonth,
          submittedAmountPaise: p.submittedAmountPaise,
          utrNumber: p.utrNumber,
          submittedAt: p.submittedAt,
          status: p.status,
          approvedAmountPaise: p.approvedAmountPaise,
          adminRemarks: p.adminRemarks,
        }));
      const detail: MemberEnrollmentDetail = {
        ...card,
        monthlySchedules: effectiveSchedules,
        paymentHistory: history,
        currentMonthBreakdown: {
          monthNumber: card.currentMonth,
          dueDateLabel: `15th of Month ${card.currentMonth}`,
          originalInstallmentPaise: adj ? adj.originalInstallmentPaise : card.currentMonthInstallmentPaise,
          commissionDeductionPaise: adj ? adj.commissionDeductionPaise : 0,
          netAmountDuePaise: adj ? adj.netAmountDuePaise : card.currentMonthInstallmentPaise,
        },
      };
      return jsonResponse({ enrollment: detail });
    }

    if (path.startsWith('/member/payments/upi-context/') && method === 'GET') {
      const enrollmentId = decodeURIComponent(path.replace('/member/payments/upi-context/', ''));
      const card = buildMemberEnrollmentCard(state, enrollmentId);
      if (!card) return jsonResponse({ error: 'NOT_FOUND', message: 'Plan enrollment not found.' }, 404);
      const adj = state.leaderAdjustments.find(
        (a) => a.leaderEnrollmentId === enrollmentId && a.targetMonth === card.currentMonth,
      );
      return jsonResponse({
        upiContext: {
          enrollmentId: card.id,
          enrollmentCode: card.enrollmentCode,
          planName: card.planName,
          upiId: state.settings.defaultUpiId,
          payeeName: state.settings.organizationName,
          targetMonth: card.currentMonth,
          originalInstallmentPaise: adj ? adj.originalInstallmentPaise : card.currentMonthInstallmentPaise,
          commissionDeductionPaise: adj ? adj.commissionDeductionPaise : 0,
          netAmountDuePaise: adj ? adj.netAmountDuePaise : card.currentMonthInstallmentPaise,
        },
      });
    }

    if (path === '/member/payments/submissions' && method === 'POST') {
      const formData = init?.body instanceof FormData ? init.body : null;
      const enrollmentId = String(formData?.get('enrollmentId') ?? myEnrollments[0]?.id ?? '');
      const installmentMonth = Number(formData?.get('installmentMonth') ?? 1);
      const amountRupees = Number(formData?.get('amountRupees') ?? 5000);
      const utrNumber = String(formData?.get('utrNumber') ?? `DEMO${Date.now()}`).toUpperCase();
      const enr = myEnrollments.find((e) => e.id === enrollmentId) ?? myEnrollments[0];
      const subId = `demo_pay_${Date.now()}`;
      const newSub = {
        id: subId,
        enrollmentId: enr.id,
        memberId: member.userId,
        planId: enr.planId,
        planName: enr.planName,
        installmentMonth,
        submittedAmountPaise: rupeesToPaise(amountRupees),
        utrNumber,
        proofMimeType: 'image/svg+xml',
        submittedAt: now,
        status: 'PENDING' as const,
        approvedAmountPaise: null,
        adminRemarks: null,
        reviewedAt: null,
        ledgerId: null,
      };
      state.payments.unshift(newSub);
      savePreviewDemoState(state);
      return jsonResponse(
        {
          submission: {
            id: newSub.id,
            enrollmentId: newSub.enrollmentId,
            planName: newSub.planName,
            paymentMonth: newSub.installmentMonth,
            submittedAmountPaise: newSub.submittedAmountPaise,
            utrNumber: newSub.utrNumber,
            submittedAt: newSub.submittedAt,
            status: newSub.status,
            approvedAmountPaise: null,
            adminRemarks: null,
          },
          message: 'Preview Mode: Demo payment submission queued for Admin inspection (no real UPI transfer).',
        },
        201,
      );
    }

    if (path === '/member/payment-history' && method === 'GET') {
      const payments: MemberPaymentHistoryItem[] = state.payments
        .filter((p) => p.memberId === member.userId)
        .map((p) => ({
          id: p.id,
          enrollmentId: p.enrollmentId,
          planName: p.planName,
          paymentMonth: p.installmentMonth,
          submittedAmountPaise: p.submittedAmountPaise,
          utrNumber: p.utrNumber,
          submittedAt: p.submittedAt,
          status: p.status,
          approvedAmountPaise: p.approvedAmountPaise,
          adminRemarks: p.adminRemarks,
        }));
      return jsonResponse({ payments });
    }

    if (path.match(/^\/member\/payments\/[^/]+\/proof$/) && method === 'GET') {
      const id = path.split('/')[3];
      const sub = state.payments.find((p) => p.id === id) ?? state.payments[0];
      const svg = buildSampleReceiptSvg(
        sub?.utrNumber ?? 'DEMO0001',
        formatINRFromPaise(sub?.submittedAmountPaise ?? 500000),
        sub?.planName ?? 'Sample Chit Plan',
      );
      return new Response(svg, { status: 200, headers: { 'Content-Type': 'image/svg+xml' } });
    }

    if (path === '/member/allocations' && method === 'GET') {
      const enrollmentsView: MemberEnrollmentEligibilityView[] = myEnrollments.map((e) => {
        const plan = state.plans.find((p) => p.id === e.planId)!;
        const alreadyAllocated = state.allocationRecords.some((r) => r.enrollmentId === e.id);
        const usedSeats = state.allocationRecords.filter((r) => r.planId === e.planId).length;
        const approvedMonths = state.payments.filter(
          (p) => p.enrollmentId === e.id && p.status === 'APPROVED',
        );
        return {
          enrollmentId: e.id,
          enrollmentCode: e.enrollmentCode,
          planId: e.planId,
          planName: e.planName,
          durationMonths: e.durationMonths,
          currentMonth: approvedMonths.length + 1,
          eligibility: {
            accountActive: true,
            enrollmentActive: true,
            approvedMonthsPaidCount: approvedMonths.length,
            totalApprovedPaidPaise: approvedMonths.reduce(
              (s, p) => s + (p.approvedAmountPaise ?? p.submittedAmountPaise),
              0,
            ),
            alreadyAllocated,
            planUsedSeats: usedSeats,
            planMaxSeats: plan.maxSeats,
            hasAvailableSeatCapacity: usedSeats < plan.maxSeats,
          },
          canSubmitRequest: !alreadyAllocated && usedSeats < plan.maxSeats,
          blockReason: alreadyAllocated ? 'Seat already allocated for this enrollment.' : null,
          publishedAllocationRules: plan.allocationAndSelectionRules,
          publishedEligibilityRules: plan.prizeEligibility,
          monthOptions: plan.activeVersion.monthlySchedules.map((r) => ({
            monthNumber: r.monthNumber,
            prizePaise: r.prizePaise,
            dueDateLabel: r.dueDateLabel,
          })),
        };
      });
      return jsonResponse({
        enrollments: enrollmentsView,
        requests: state.allocationRequests.filter((r) => r.memberId === member.userId),
        records: state.allocationRecords.filter((r) => r.memberId === member.userId),
      });
    }

    if (path === '/member/allocations/requests' && method === 'POST') {
      const body = await parseJsonBody(init);
      const enr = myEnrollments.find((e) => e.id === body.enrollmentId) ?? myEnrollments[0];
      const plan = state.plans.find((p) => p.id === enr.planId)!;
      const month = Number(body.requestedMonth ?? 2);
      const row = plan.activeVersion.monthlySchedules.find((r) => r.monthNumber === month);
      const req = {
        id: `demo_alloc_req_${Date.now()}`,
        enrollmentId: enr.id,
        enrollmentCode: enr.enrollmentCode,
        memberId: member.userId,
        memberCode: member.memberCode,
        memberName: member.fullName,
        planId: plan.id,
        planName: plan.name,
        requestedMonth: month,
        publishedPrizePaise: row?.prizePaise ?? rupeesToPaise(50000),
        eligibilitySnapshot: {
          accountActive: true,
          enrollmentActive: true,
          approvedMonthsPaidCount: 1,
          totalApprovedPaidPaise: rupeesToPaise(5000),
          alreadyAllocated: false,
          planUsedSeats: state.allocationRecords.filter((r) => r.planId === plan.id).length,
          planMaxSeats: plan.maxSeats,
          hasAvailableSeatCapacity: true,
        },
        memberNote: body.memberNote ? String(body.memberNote) : null,
        status: 'PENDING' as const,
        adminRemarks: null,
        reviewedAt: null,
        createdAt: now,
      };
      state.allocationRequests.unshift(req);
      savePreviewDemoState(state);
      return jsonResponse({ request: req, message: 'Demo allocation request submitted for Admin review.' }, 201);
    }

    if (path === '/member/referrals/dashboard' && method === 'GET') {
      const direct = state.referrals
        .filter((r) => r.referrerMemberId === member.userId)
        .map((r) => state.members.find((m) => m.userId === r.referredMemberId))
        .filter((m): m is NonNullable<typeof m> => Boolean(m));
      const myComms = state.commissions.filter((c) => c.referringMemberId === member.userId);
      const referralsView: MemberReferralDashboardView = {
        referralCode: member.referralCode,
        referralPath: `/plans?ref=${member.referralCode}`,
        totalDirectReferrals: direct.length,
        activeReferrals: direct.filter((d) => d.status === 'ACTIVE').length,
        pendingReferrals: direct.filter((d) => d.status === 'PENDING').length,
        referralsWithApprovedPayments: direct.filter((d) =>
          state.payments.some((p) => p.memberId === d.userId && p.status === 'APPROVED'),
        ).length,
        commissionPendingPaise: myComms
          .filter((c) => c.adjustmentStatus === 'PENDING')
          .reduce((s, c) => s + c.commissionPaise, 0),
        commissionApprovedPaise: myComms.reduce((s, c) => s + c.commissionPaise, 0),
        commissionAdjustedOrPaidPaise: myComms
          .filter((c) => c.adjustmentStatus === 'APPLIED_TO_SAME_MONTH_INSTALLMENT')
          .reduce((s, c) => s + c.commissionPaise, 0),
        directReferrals: direct.map((d) => ({
          memberCode: d.memberCode,
          fullName: d.fullName,
          townCity: d.townCity,
          accountStatus: d.status,
          joinedAt: d.createdAt,
        })),
      };
      return jsonResponse({ referrals: referralsView });
    }

    if (path === '/member/referrals/commissions' && method === 'GET') {
      return jsonResponse({
        commissions: state.commissions.filter((c) => c.referringMemberId === member.userId),
        adjustments: state.leaderAdjustments.filter((a) => a.leaderMemberId === member.userId),
      });
    }

    if (path === '/member/bank-details' && method === 'GET') {
      return jsonResponse({
        bankDetails: {
          bankAccountHolder: member.bankAccountHolder,
          bankName: member.bankName,
          accountNumberMasked: member.accountNumberMasked,
          ifscCode: member.ifscCode,
          upiId: member.upiId,
          updatedAt: member.bankUpdatedAt,
        },
      });
    }

    if (path === '/member/bank-details' && method === 'PUT') {
      const body = await parseJsonBody(init);
      const acct = String(body.accountNumber ?? '1234567890');
      member.bankAccountHolder = String(body.bankAccountHolder ?? member.bankAccountHolder);
      member.bankName = String(body.bankName ?? member.bankName);
      member.accountNumberMasked = `XXXXXXXX${acct.slice(-4)}`;
      member.ifscCode = String(body.ifscCode ?? member.ifscCode).toUpperCase();
      member.upiId = body.upiId ? String(body.upiId) : null;
      member.bankUpdatedAt = now;
      savePreviewDemoState(state);
      return jsonResponse({
        bankDetails: {
          bankAccountHolder: member.bankAccountHolder,
          bankName: member.bankName,
          accountNumberMasked: member.accountNumberMasked,
          ifscCode: member.ifscCode,
          upiId: member.upiId,
          updatedAt: member.bankUpdatedAt,
        },
        message: 'Preview Mode: Sample bank details updated in browser session.',
      });
    }

    if (path === '/member/profile' && method === 'PATCH') {
      const body = await parseJsonBody(init);
      member.fullName = String(body.fullName ?? member.fullName);
      member.townCity = String(body.townCity ?? member.townCity);
      savePreviewDemoState(state);
      return jsonResponse({
        profile: {
          memberCode: member.memberCode,
          fullName: member.fullName,
          townCity: member.townCity,
        },
        message: 'Preview Mode: Sample profile updated.',
      });
    }

    if (path === '/member/support-tickets' && method === 'GET') {
      return jsonResponse({ tickets: state.supportTickets });
    }

    if (path === '/member/support-tickets' && method === 'POST') {
      const body = await parseJsonBody(init);
      const ticket: MemberSupportTicketView = {
        id: `demo_sup_${Date.now()}`,
        ticketCode: `SUP-${String(state.supportTickets.length + 1).padStart(5, '0')}`,
        category: String(body.category ?? 'OTHER'),
        subject: String(body.subject ?? 'Sample Ticket'),
        message: String(body.message ?? ''),
        status: 'OPEN',
        createdAt: now,
      };
      state.supportTickets.unshift(ticket);
      savePreviewDemoState(state);
      return jsonResponse({ ticket, message: 'Preview Mode: Sample support ticket created.' }, 201);
    }

    if (path === '/member/notifications' && method === 'GET') {
      const mine = state.notifications.filter((n) => n.userId === member.userId);
      return jsonResponse({
        notifications: mine,
        unreadCount: mine.filter((n) => n.readAt === null).length,
      });
    }

    if (path.match(/^\/member\/notifications\/[^/]+\/read$/) && method === 'PATCH') {
      const id = path.split('/')[3];
      const n = state.notifications.find((x) => x.id === id && x.userId === member.userId);
      if (n && !n.readAt) {
        n.readAt = now;
        savePreviewDemoState(state);
      }
      return jsonResponse({ notification: n });
    }

    if (path === '/member/notifications/read-all' && method === 'POST') {
      let updatedCount = 0;
      for (const n of state.notifications) {
        if (n.userId === member.userId && n.readAt === null) {
          n.readAt = now;
          updatedCount++;
        }
      }
      savePreviewDemoState(state);
      return jsonResponse({ updatedCount, message: `Marked ${updatedCount} demo alerts as read.` });
    }
  }

  // ================= ADMIN PORTAL =================
  if (path.startsWith('/admin/')) {
    if (!isPreviewAdminSessionActive()) {
      return jsonResponse({ error: 'ADMIN_UNAUTHORIZED', message: 'Enter Admin Demo Preview first.' }, 401);
    }

    if (path === '/admin/dashboard' && method === 'GET') {
      const approvedPayments = state.payments.filter((p) => p.status === 'APPROVED');
      const metrics: AdminDashboardMetrics = {
        totalMembers: state.members.length,
        activeMembers: state.members.filter((m) => m.status === 'ACTIVE').length,
        pendingMembers: state.members.filter((m) => m.status === 'PENDING').length,
        rejectedMembers: state.members.filter((m) => m.status === 'REJECTED').length,
        totalPlans: state.plans.length,
        totalPublishedPlans: state.plans.filter((p) => p.status === 'PUBLISHED').length,
        activePlansWithEnrollments: new Set(state.enrollments.map((e) => e.planId)).size,
        pendingActivationRequests: state.activationRequests.filter((r) => r.status === 'PENDING').length,
        pendingPaymentRequests: state.payments.filter((p) => p.status === 'PENDING').length,
        approvedPaymentsCount: approvedPayments.length,
        approvedPaymentsTotalPaise: approvedPayments.reduce(
          (s, p) => s + (p.approvedAmountPaise ?? p.submittedAmountPaise),
          0,
        ),
        rejectedPaymentsCount: state.payments.filter((p) => p.status === 'REJECTED').length,
        referralCommissionTotalPaise: state.commissions.reduce((s, c) => s + c.commissionPaise, 0),
      };
      return jsonResponse({ metrics });
    }

    if (path === '/admin/plans' && method === 'GET') {
      return jsonResponse({ plans: state.plans, count: state.plans.length });
    }

    if (path === '/admin/plans' && method === 'POST') {
      const input = (await parseJsonBody(init)) as unknown as AdminUpsertPlanInput;
      const schedules = (input.monthlySchedules ?? []).map((row) => ({
        monthNumber: Number(row.monthNumber),
        installmentPaise: rupeesToPaise(Number(row.installmentRupees)),
        prizePaise: rupeesToPaise(Number(row.prizeRupees)),
        dueDateLabel: row.dueDateLabel,
        specialBenefit: row.specialBenefit ?? null,
        description: row.description ?? null,
        isActive: row.isActive ?? true,
      }));
      const totals = computeScheduleTotals(schedules);
      const version: AdminPlanVersionView = {
        versionNumber: 1,
        changeReason: input.changeReason || 'Initial demo plan schedule',
        createdByAdminId: DEMO_ADMIN_VIEW.userId,
        createdAt: now,
        monthCount: totals.monthCount,
        minInstallmentPaise: totals.minInstallmentPaise,
        maxInstallmentPaise: totals.maxInstallmentPaise,
        totalContributionPaise: totals.totalContributionPaise,
        totalPrizeSchedulePaise: totals.totalPrizeSchedulePaise,
        monthlySchedules: schedules,
      };
      const slug = `${String(input.name ?? 'demo-plan').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`;
      const plan: AdminPlanView = {
        id: `demo_plan_${Date.now()}`,
        planCode: String(input.planCode ?? 'DEMO-10M').toUpperCase(),
        slug,
        name: String(input.name ?? 'Demo Plan'),
        category: String(input.category ?? 'General'),
        shortDescription: String(input.shortDescription ?? ''),
        fullDescription: String(input.fullDescription ?? ''),
        maxSeats: Number(input.maxSeats ?? 25),
        startDateLabel: String(input.startDateLabel ?? 'TBD'),
        endDateLabel: String(input.endDateLabel ?? 'TBD'),
        upiId: String(input.upiId ?? state.settings.defaultUpiId),
        status: input.status ?? 'DRAFT',
        activeVersionNumber: 1,
        enrolledCount: 0,
        applicableFees: String(input.applicableFees ?? 'None'),
        paymentDeadlines: String(input.paymentDeadlines ?? '15th of each month'),
        importantConditions: input.importantConditions ?? [],
        allocationAndSelectionRules: input.allocationAndSelectionRules ?? [],
        prizeEligibility: input.prizeEligibility ?? [],
        cancellationAndDefaultRules: input.cancellationAndDefaultRules ?? [],
        termsAndConditions: input.termsAndConditions ?? ['Demo plan terms'],
        additionalBiddingEnabled: Boolean(input.additionalBiddingEnabled),
        additionalBiddingAmountPaise: input.additionalBiddingEnabled
          ? rupeesToPaise(Number(input.additionalBiddingAmountRupees ?? 0))
          : 0,
        referralCommissionEnabled: Boolean(input.referralCommissionEnabled),
        referralCommissionRateBps: Math.round(Number(input.referralCommissionRatePercent ?? 2) * 100),
        referralCutoffDay: Number(input.referralCutoffDay ?? 15),
        isIllustrativeDevCatalog: true,
        createdAt: now,
        updatedAt: now,
        activeVersion: version,
        versions: [version],
      };
      state.plans.unshift(plan);
      addDemoAudit(state, 'PLAN_CREATED', 'ChitPlan', plan.id, `Created sample plan ${plan.name}`, {
        planCode: plan.planCode,
        months: version.monthCount,
      });
      savePreviewDemoState(state);
      return jsonResponse({ plan, message: `Demo plan "${plan.name}" created in preview session.` }, 201);
    }

    if (path.match(/^\/admin\/plans\/[^/]+$/) && method === 'GET') {
      const id = decodeURIComponent(path.split('/')[3]);
      const plan = state.plans.find((p) => p.id === id);
      if (!plan) return jsonResponse({ error: 'PLAN_NOT_FOUND', message: 'Plan not found.' }, 404);
      return jsonResponse({ plan });
    }

    if (path.match(/^\/admin\/plans\/[^/]+$/) && method === 'PUT') {
      const id = decodeURIComponent(path.split('/')[3]);
      const plan = state.plans.find((p) => p.id === id);
      if (!plan) return jsonResponse({ error: 'PLAN_NOT_FOUND', message: 'Plan not found.' }, 404);
      const input = (await parseJsonBody(init)) as unknown as AdminUpsertPlanInput;
      const schedules = (input.monthlySchedules ?? []).map((row) => ({
        monthNumber: Number(row.monthNumber),
        installmentPaise: rupeesToPaise(Number(row.installmentRupees)),
        prizePaise: rupeesToPaise(Number(row.prizeRupees)),
        dueDateLabel: row.dueDateLabel,
        specialBenefit: row.specialBenefit ?? null,
        description: row.description ?? null,
        isActive: row.isActive ?? true,
      }));
      const totals = computeScheduleTotals(schedules);
      const nextVersionNum = plan.enrolledCount > 0 ? plan.activeVersionNumber + 1 : plan.activeVersionNumber;
      const newVersion: AdminPlanVersionView = {
        versionNumber: nextVersionNum,
        changeReason: input.changeReason || 'Preview schedule update',
        createdByAdminId: DEMO_ADMIN_VIEW.userId,
        createdAt: now,
        monthCount: totals.monthCount,
        minInstallmentPaise: totals.minInstallmentPaise,
        maxInstallmentPaise: totals.maxInstallmentPaise,
        totalContributionPaise: totals.totalContributionPaise,
        totalPrizeSchedulePaise: totals.totalPrizeSchedulePaise,
        monthlySchedules: schedules,
      };
      plan.name = String(input.name ?? plan.name);
      plan.category = String(input.category ?? plan.category);
      plan.shortDescription = String(input.shortDescription ?? plan.shortDescription);
      plan.fullDescription = String(input.fullDescription ?? plan.fullDescription);
      plan.maxSeats = Number(input.maxSeats ?? plan.maxSeats);
      plan.upiId = String(input.upiId ?? plan.upiId);
      plan.status = input.status ?? plan.status;
      plan.additionalBiddingEnabled = Boolean(input.additionalBiddingEnabled);
      plan.additionalBiddingAmountPaise = input.additionalBiddingEnabled
        ? rupeesToPaise(Number(input.additionalBiddingAmountRupees ?? 0))
        : 0;
      plan.referralCommissionEnabled = Boolean(input.referralCommissionEnabled);
      plan.referralCommissionRateBps = Math.round(
        Number(input.referralCommissionRatePercent ?? 2) * 100,
      );
      plan.referralCutoffDay = Number(input.referralCutoffDay ?? 15);
      plan.updatedAt = now;
      if (plan.enrolledCount > 0) {
        plan.activeVersionNumber = nextVersionNum;
        plan.activeVersion = newVersion;
        plan.versions.push(newVersion);
      } else {
        plan.activeVersion = newVersion;
        plan.versions[plan.versions.length - 1] = newVersion;
      }
      addDemoAudit(state, 'PLAN_UPDATED', 'ChitPlan', plan.id, `Updated sample plan ${plan.name} (v${nextVersionNum})`);
      savePreviewDemoState(state);
      return jsonResponse({
        plan,
        createdNewVersion: plan.enrolledCount > 0,
        message: `Demo plan "${plan.name}" updated (v${nextVersionNum}).`,
      });
    }

    if (path.match(/^\/admin\/plans\/[^/]+\/status$/) && method === 'POST') {
      const id = decodeURIComponent(path.split('/')[3]);
      const plan = state.plans.find((p) => p.id === id);
      if (!plan) return jsonResponse({ error: 'PLAN_NOT_FOUND', message: 'Plan not found.' }, 404);
      const body = await parseJsonBody(init);
      plan.status = body.status as AdminPlanView['status'];
      plan.updatedAt = now;
      addDemoAudit(state, 'PLAN_STATUS_UPDATED', 'ChitPlan', plan.id, `Changed plan status to ${plan.status}`);
      savePreviewDemoState(state);
      return jsonResponse({ plan, message: `Plan status updated to ${plan.status} (demo preview).` });
    }

    if (path === '/admin/activation-requests' && method === 'GET') {
      const status = urlObj.searchParams.get('status');
      const items = state.activationRequests
        .filter((r) => !status || status === 'ALL' || r.status === status)
        .map((r) => {
          const m = state.members.find((x) => x.userId === r.memberId)!;
          const ref = r.submittedReferralCode
            ? state.members.find((x) => x.referralCode === r.submittedReferralCode)
            : null;
          return {
            id: r.id,
            status: r.status,
            createdAt: r.createdAt,
            reviewedAt: r.reviewedAt,
            adminNote: r.adminNote,
            applicant: {
              userId: m.userId,
              memberCode: m.memberCode,
              fullName: m.fullName,
              mobile: m.mobile,
              email: m.email,
              townCity: m.townCity,
              accountStatus: m.status,
            },
            plan: {
              id: r.planId,
              planCode: r.planCode,
              slug: r.planSlug,
              name: r.planName,
              durationMonths: r.durationMonths,
              versionNumber: r.planVersionNumber,
            },
            referral: {
              submittedCode: r.submittedReferralCode,
              resolvedReferrerName: ref?.fullName ?? null,
              resolvedReferrerMemberCode: ref?.memberCode ?? null,
            },
          };
        });
      return jsonResponse({ requests: items, count: items.length });
    }

    if (path.match(/^\/admin\/activation-requests\/[^/]+\/approve$/) && method === 'POST') {
      const id = decodeURIComponent(path.split('/')[3]);
      const req = state.activationRequests.find((r) => r.id === id);
      if (!req) return jsonResponse({ error: 'NOT_FOUND', message: 'Request not found.' }, 404);
      const body = await parseJsonBody(init);
      const member = state.members.find((m) => m.userId === req.memberId)!;
      req.status = 'APPROVED';
      req.adminNote = body.adminNote ? String(body.adminNote) : 'Approved in demo preview.';
      req.reviewedAt = now;
      member.status = 'ACTIVE';
      const enrId = `demo_enr_${Date.now()}`;
      const enrollmentCode = `${req.planCode}-E${String(state.enrollments.length + 1).padStart(5, '0')}`;
      state.enrollments.push({
        id: enrId,
        memberId: member.userId,
        planId: req.planId,
        planSlug: req.planSlug,
        planCode: req.planCode,
        planName: req.planName,
        planVersionNumber: req.planVersionNumber,
        durationMonths: req.durationMonths,
        enrollmentCode,
        status: 'ACTIVE',
        activatedAt: now,
      });
      addDemoAudit(state, 'ACTIVATION_APPROVED', 'PlanActivationRequest', req.id, `Approved ${member.memberCode}`);
      savePreviewDemoState(state);
      return jsonResponse({
        status: 'APPROVED',
        requestId: req.id,
        enrollmentId: enrId,
        enrollmentCode,
        memberCode: member.memberCode,
        linkedReferrerMemberCode: req.submittedReferralCode,
      });
    }

    if (path.match(/^\/admin\/activation-requests\/[^/]+\/reject$/) && method === 'POST') {
      const id = decodeURIComponent(path.split('/')[3]);
      const req = state.activationRequests.find((r) => r.id === id);
      if (!req) return jsonResponse({ error: 'NOT_FOUND', message: 'Request not found.' }, 404);
      const body = await parseJsonBody(init);
      const member = state.members.find((m) => m.userId === req.memberId)!;
      req.status = 'REJECTED';
      req.adminNote = body.adminNote ? String(body.adminNote) : 'Rejected in demo preview.';
      req.reviewedAt = now;
      if (member.status === 'PENDING') member.status = 'REJECTED';
      addDemoAudit(state, 'ACTIVATION_REJECTED', 'PlanActivationRequest', req.id, `Rejected ${member.memberCode}`);
      savePreviewDemoState(state);
      return jsonResponse({ status: 'REJECTED', requestId: req.id, accountStatus: member.status });
    }

    if (path === '/admin/members' && method === 'GET') {
      const status = urlObj.searchParams.get('status');
      const search = (urlObj.searchParams.get('search') ?? '').trim().toLowerCase();
      const list: AdminMemberListItem[] = state.members
        .filter((m) => !status || status === 'ALL' || m.status === status)
        .filter(
          (m) =>
            !search ||
            `${m.memberCode} ${m.fullName} ${m.mobile} ${m.email} ${m.townCity}`.toLowerCase().includes(search),
        )
        .map((m) => {
          const myEnr = state.enrollments.filter((e) => e.memberId === m.userId);
          const rel = state.referrals.find((r) => r.referredMemberId === m.userId);
          const referrer = rel ? state.members.find((x) => x.userId === rel.referrerMemberId) : null;
          return {
            userId: m.userId,
            memberCode: m.memberCode,
            referralCode: m.referralCode,
            fullName: m.fullName,
            mobile: m.mobile,
            email: m.email,
            townCity: m.townCity,
            status: m.status,
            activeEnrollmentsCount: myEnr.filter((e) => e.status === 'ACTIVE').length,
            pendingRequestsCount: state.activationRequests.filter(
              (r) => r.memberId === m.userId && r.status === 'PENDING',
            ).length,
            referredByMemberCode: referrer?.memberCode ?? null,
            directReferralsCount: state.referrals.filter((r) => r.referrerMemberId === m.userId).length,
            createdAt: m.createdAt,
            enrollments: myEnr.map((e) => ({
              id: e.id,
              enrollmentCode: e.enrollmentCode,
              planName: e.planName,
              planVersionNumber: e.planVersionNumber,
              status: e.status,
            })),
          };
        });
      return jsonResponse({ members: list, count: list.length });
    }

    if (path.match(/^\/admin\/members\/[^/]+\/status$/) && method === 'PATCH') {
      const userId = decodeURIComponent(path.split('/')[3]);
      const member = state.members.find((m) => m.userId === userId);
      if (!member) return jsonResponse({ error: 'NOT_FOUND', message: 'Member not found.' }, 404);
      const body = await parseJsonBody(init);
      member.status = body.status as AccountStatus;
      addDemoAudit(state, 'MEMBER_STATUS_UPDATED', 'User', userId, String(body.reason ?? 'Demo status change'));
      savePreviewDemoState(state);
      return jsonResponse({ status: member.status, message: `Member status updated to ${member.status} (demo).` });
    }

    if (path === '/admin/payments/submissions' && method === 'GET') {
      const status = urlObj.searchParams.get('status');
      const search = (urlObj.searchParams.get('search') ?? '').trim().toLowerCase();
      const submissions = state.payments
        .filter((p) => !status || status === 'ALL' || p.status === status)
        .map((p) => {
          const m = state.members.find((x) => x.userId === p.memberId)!;
          const e = state.enrollments.find((x) => x.id === p.enrollmentId)!;
          const plan = state.plans.find((x) => x.id === p.planId);
          const row = plan?.activeVersion.monthlySchedules.find((s) => s.monthNumber === p.installmentMonth);
          return {
            id: p.id,
            enrollmentId: p.enrollmentId,
            enrollmentCode: e?.enrollmentCode ?? 'DEMO-E001',
            memberId: p.memberId,
            memberCode: m?.memberCode ?? 'MG000001',
            memberName: m?.fullName ?? 'Demo Member',
            memberMobile: m?.mobile ?? '9876500001',
            planId: p.planId,
            planName: p.planName,
            installmentMonth: p.installmentMonth,
            scheduledInstallmentPaise: row?.installmentPaise ?? p.submittedAmountPaise,
            submittedAmountPaise: p.submittedAmountPaise,
            utrNumber: p.utrNumber,
            proofMimeType: p.proofMimeType,
            submittedAt: p.submittedAt,
            status: p.status,
            approvedAmountPaise: p.approvedAmountPaise,
            adminRemarks: p.adminRemarks,
            reviewedAt: p.reviewedAt,
          };
        })
        .filter(
          (item) =>
            !search ||
            `${item.utrNumber} ${item.memberCode} ${item.memberName} ${item.planName}`.toLowerCase().includes(search),
        );
      return jsonResponse({ submissions, count: submissions.length });
    }

    if (path.match(/^\/admin\/payments\/[^/]+\/proof$/) && method === 'GET') {
      const id = decodeURIComponent(path.split('/')[3]);
      const sub = state.payments.find((p) => p.id === id) ?? state.payments[0];
      const svg = buildSampleReceiptSvg(
        sub?.utrNumber ?? 'DEMO0001',
        formatINRFromPaise(sub?.submittedAmountPaise ?? 500000),
        sub?.planName ?? 'Sample Chit Plan',
      );
      return new Response(svg, { status: 200, headers: { 'Content-Type': 'image/svg+xml' } });
    }

    if (path.match(/^\/admin\/payments\/[^/]+\/approve$/) && method === 'POST') {
      const id = decodeURIComponent(path.split('/')[3]);
      const body = await parseJsonBody(init);
      const outcome = approvePreviewPaymentInState(state, id, {
        approvedAmountRupees:
          body.approvedAmountRupees !== undefined ? Number(body.approvedAmountRupees) : undefined,
        adminRemarks: body.adminRemarks ? String(body.adminRemarks) : undefined,
      });
      if (!outcome.ok) {
        return jsonResponse({ error: 'PAYMENT_APPROVAL_ERROR', message: outcome.message }, outcome.statusCode);
      }
      savePreviewDemoState(state);
      return jsonResponse({
        status: 'APPROVED',
        idempotentReplay: outcome.idempotentReplay,
        commissionRecord: outcome.commissionRecord,
        message: outcome.message,
      });
    }

    if (path.match(/^\/admin\/payments\/[^/]+\/reject$/) && method === 'POST') {
      const id = decodeURIComponent(path.split('/')[3]);
      const sub = state.payments.find((p) => p.id === id);
      if (!sub) return jsonResponse({ error: 'NOT_FOUND', message: 'Submission not found.' }, 404);
      const body = await parseJsonBody(init);
      sub.status = 'REJECTED';
      sub.adminRemarks = String(body.adminRemarks ?? 'Rejected in demo preview.');
      sub.reviewedAt = now;
      addDemoAudit(state, 'PAYMENT_REJECTED', 'PaymentSubmission', sub.id, sub.adminRemarks);
      savePreviewDemoState(state);
      return jsonResponse({ status: 'REJECTED', submissionId: sub.id, message: 'Demo payment rejected.' });
    }

    if (path === '/admin/allocations/overview' && method === 'GET') {
      const status = urlObj.searchParams.get('status');
      const seatCapacities = state.plans.map((p) => ({
        planId: p.id,
        planCode: p.planCode,
        planName: p.name,
        status: p.status,
        allocatedSeats: state.allocationRecords.filter((r) => r.planId === p.id).length,
        maxSeats: p.maxSeats,
        pendingRequests: state.allocationRequests.filter((r) => r.planId === p.id && r.status === 'PENDING').length,
      }));
      return jsonResponse({
        seatCapacities,
        requests: state.allocationRequests.filter((r) => !status || status === 'ALL' || r.status === status),
        records: state.allocationRecords,
      });
    }

    if (path.match(/^\/admin\/allocations\/plans\/[^/]+\/seat-limit$/) && method === 'PATCH') {
      const planId = decodeURIComponent(path.split('/')[4]);
      const plan = state.plans.find((p) => p.id === planId);
      if (!plan) return jsonResponse({ error: 'NOT_FOUND', message: 'Plan not found.' }, 404);
      const body = await parseJsonBody(init);
      plan.maxSeats = Number(body.maxSeats ?? plan.maxSeats);
      addDemoAudit(state, 'PLAN_SEAT_LIMIT_UPDATED', 'ChitPlan', plan.id, String(body.reason ?? 'Demo seat limit'));
      savePreviewDemoState(state);
      return jsonResponse({ planId: plan.id, maxSeats: plan.maxSeats, message: 'Demo seat limit updated.' });
    }

    if (path.match(/^\/admin\/allocations\/requests\/[^/]+\/approve$/) && method === 'POST') {
      const requestId = decodeURIComponent(path.split('/')[4]);
      const req = state.allocationRequests.find((r) => r.id === requestId);
      if (!req) return jsonResponse({ error: 'NOT_FOUND', message: 'Allocation request not found.' }, 404);
      const body = await parseJsonBody(init);
      const seatNumber =
        body.seatNumber !== undefined
          ? Number(body.seatNumber)
          : state.allocationRecords.filter((r) => r.planId === req.planId).length + 1;
      req.status = 'APPROVED';
      req.adminRemarks = body.adminRemarks ? String(body.adminRemarks) : 'Approved in demo preview.';
      req.reviewedAt = now;
      const record = {
        id: `demo_alloc_rec_${Date.now()}`,
        requestId: req.id,
        enrollmentId: req.enrollmentId,
        enrollmentCode: req.enrollmentCode,
        memberId: req.memberId,
        memberCode: req.memberCode,
        memberName: req.memberName,
        planId: req.planId,
        planName: req.planName,
        seatNumber,
        allocatedMonth: req.requestedMonth,
        prizePaise: req.publishedPrizePaise,
        approvedByAdminName: DEMO_ADMIN_VIEW.fullName,
        allocatedAt: now,
      };
      state.allocationRecords.unshift(record);
      addDemoAudit(state, 'SEAT_ALLOCATION_APPROVED', 'SeatAllocationRecord', record.id, `Allocated Seat #${seatNumber}`);
      savePreviewDemoState(state);
      return jsonResponse({ status: 'APPROVED', record, message: `Demo Seat #${seatNumber} allocated.` });
    }

    if (path.match(/^\/admin\/allocations\/requests\/[^/]+\/reject$/) && method === 'POST') {
      const requestId = decodeURIComponent(path.split('/')[4]);
      const req = state.allocationRequests.find((r) => r.id === requestId);
      if (!req) return jsonResponse({ error: 'NOT_FOUND', message: 'Allocation request not found.' }, 404);
      const body = await parseJsonBody(init);
      req.status = 'REJECTED';
      req.adminRemarks = String(body.adminRemarks ?? 'Rejected in demo preview.');
      req.reviewedAt = now;
      addDemoAudit(state, 'SEAT_ALLOCATION_REJECTED', 'SeatAllocationRequest', req.id, req.adminRemarks);
      savePreviewDemoState(state);
      return jsonResponse({ status: 'REJECTED', requestId: req.id, message: 'Demo allocation rejected.' });
    }

    if (path === '/admin/referrals' && method === 'GET') {
      const referrals: AdminReferralTreeItem[] = state.referrals.map((r) => {
        const referred = state.members.find((m) => m.userId === r.referredMemberId)!;
        const referrer = state.members.find((m) => m.userId === r.referrerMemberId)!;
        const comms = state.commissions.filter((c) => c.payingMemberId === referred.userId);
        return {
          relationshipId: r.id,
          referredMemberId: referred.userId,
          referredMemberCode: referred.memberCode,
          referredMemberName: referred.fullName,
          referredMemberStatus: referred.status,
          referrerMemberId: referrer.userId,
          referrerMemberCode: referrer.memberCode,
          referrerMemberName: referrer.fullName,
          lockedAt: r.lockedAt,
          approvedPaymentsCount: state.payments.filter(
            (p) => p.memberId === referred.userId && p.status === 'APPROVED',
          ).length,
          totalCommissionGeneratedPaise: comms.reduce((s, c) => s + c.commissionPaise, 0),
        };
      });
      return jsonResponse({ referrals, count: referrals.length });
    }

    if (path === '/admin/commissions' && method === 'GET') {
      return jsonResponse({
        commissions: state.commissions,
        adjustments: state.leaderAdjustments,
        policy: state.policy,
        summary: {
          totalEntries: state.commissions.length,
          totalCommissionPaise: state.commissions.reduce((s, c) => s + c.commissionPaise, 0),
          totalHeldSurplusPaise: state.leaderAdjustments.reduce((s, a) => s + a.surplusHeldPaise, 0),
        },
      });
    }

    if (path.startsWith('/admin/reports/') && method === 'GET') {
      const reportType = path.split('/')[3];
      const format = urlObj.searchParams.get('format');
      const planOptions = state.plans.map((p) => ({ id: p.id, planCode: p.planCode, name: p.name }));

      if (format === 'csv') {
        const csv = `Report,Mode,GeneratedAt\r\n${reportType},PREVIEW_DEMO_ONLY,${now}\r\n`;
        return new Response(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="magizh-chit-demo-${reportType}-report.csv"`,
          },
        });
      }

      if (reportType === 'members') {
        const rows = state.members.map((m) => ({
          memberId: m.userId,
          memberCode: m.memberCode,
          fullName: m.fullName,
          mobile: m.mobile,
          email: m.email,
          townCity: m.townCity,
          status: m.status,
          referralCode: m.referralCode,
          activePlanCount: state.enrollments.filter((e) => e.memberId === m.userId && e.status === 'ACTIVE').length,
          pendingPlanCount: state.activationRequests.filter((r) => r.memberId === m.userId && r.status === 'PENDING').length,
          totalApprovedPaymentsPaise: state.payments
            .filter((p) => p.memberId === m.userId && p.status === 'APPROVED')
            .reduce((s, p) => s + (p.approvedAmountPaise ?? p.submittedAmountPaise), 0),
          totalPendingPaymentsPaise: state.payments
            .filter((p) => p.memberId === m.userId && p.status === 'PENDING')
            .reduce((s, p) => s + p.submittedAmountPaise, 0),
          registeredAt: m.createdAt,
        }));
        return jsonResponse({
          reportType: 'members',
          generatedAt: now,
          planOptions,
          rows,
          summary: {
            totalMembers: rows.length,
            activeMembers: rows.filter((r) => r.status === 'ACTIVE').length,
            pendingMembers: rows.filter((r) => r.status === 'PENDING').length,
            otherStatusMembers: rows.filter((r) => r.status !== 'ACTIVE' && r.status !== 'PENDING').length,
            totalActiveEnrollments: rows.reduce((s, r) => s + r.activePlanCount, 0),
            totalApprovedPaymentsPaise: rows.reduce((s, r) => s + r.totalApprovedPaymentsPaise, 0),
            totalPendingPaymentsPaise: rows.reduce((s, r) => s + r.totalPendingPaymentsPaise, 0),
          },
        });
      }

      if (reportType === 'payments') {
        const rows = state.payments.map((p) => {
          const m = state.members.find((x) => x.userId === p.memberId)!;
          const e = state.enrollments.find((x) => x.id === p.enrollmentId)!;
          return {
            submissionId: p.id,
            ledgerId: p.ledgerId,
            memberCode: m.memberCode,
            memberName: m.fullName,
            planId: p.planId,
            planName: p.planName,
            enrollmentCode: e.enrollmentCode,
            installmentMonth: p.installmentMonth,
            submittedAmountPaise: p.submittedAmountPaise,
            approvedAmountPaise: p.approvedAmountPaise,
            utrNumber: p.utrNumber,
            status: p.status,
            submittedAt: p.submittedAt,
            reviewedAt: p.reviewedAt,
            adminRemarks: p.adminRemarks,
          };
        });
        return jsonResponse({
          reportType: 'payments',
          generatedAt: now,
          planOptions,
          rows,
          summary: {
            totalSubmissions: rows.length,
            approvedCount: rows.filter((r) => r.status === 'APPROVED').length,
            pendingCount: rows.filter((r) => r.status === 'PENDING').length,
            rejectedCount: rows.filter((r) => r.status === 'REJECTED').length,
            totalApprovedLedgerPaise: rows
              .filter((r) => r.status === 'APPROVED')
              .reduce((s, r) => s + (r.approvedAmountPaise ?? 0), 0),
            totalPendingSubmissionsPaise: rows
              .filter((r) => r.status === 'PENDING')
              .reduce((s, r) => s + r.submittedAmountPaise, 0),
            totalRejectedSubmissionsPaise: rows
              .filter((r) => r.status === 'REJECTED')
              .reduce((s, r) => s + r.submittedAmountPaise, 0),
          },
        });
      }

      if (reportType === 'referrals') {
        const rows = state.referrals.map((r) => {
          const referrer = state.members.find((m) => m.userId === r.referrerMemberId)!;
          const referred = state.members.find((m) => m.userId === r.referredMemberId)!;
          const approved = state.payments.filter((p) => p.memberId === referred.userId && p.status === 'APPROVED');
          const comms = state.commissions.filter((c) => c.payingMemberId === referred.userId);
          return {
            relationshipId: r.id,
            referrerMemberCode: referrer.memberCode,
            referrerName: referrer.fullName,
            referredMemberCode: referred.memberCode,
            referredName: referred.fullName,
            referredStatus: referred.status,
            referredActivePlans: state.enrollments.filter((e) => e.memberId === referred.userId).length,
            approvedPaymentsCount: approved.length,
            totalApprovedPaymentPaise: approved.reduce((s, p) => s + (p.approvedAmountPaise ?? 0), 0),
            totalCommissionEarnedPaise: comms.reduce((s, c) => s + c.commissionPaise, 0),
            lockedAt: r.lockedAt,
          };
        });
        return jsonResponse({
          reportType: 'referrals',
          generatedAt: now,
          planOptions,
          rows,
          summary: {
            totalRelationships: rows.length,
            activeReferredMembers: rows.filter((r) => r.referredStatus === 'ACTIVE').length,
            pendingReferredMembers: rows.filter((r) => r.referredStatus === 'PENDING').length,
            totalQualifyingPayments: rows.reduce((s, r) => s + r.approvedPaymentsCount, 0),
            totalCommissionEarnedPaise: rows.reduce((s, r) => s + r.totalCommissionEarnedPaise, 0),
          },
        });
      }

      const commRows = state.commissions.map((c) => ({
        commissionId: c.id,
        paymentLedgerId: c.paymentLedgerId,
        payingMemberCode: c.payingMemberCode,
        payingMemberName: c.payingMemberName,
        referringMemberCode: c.referringMemberCode,
        referringMemberName: c.referringMemberName,
        planId: c.planId,
        planName: c.planName,
        paymentMonth: c.paymentMonth,
        eligiblePaymentSeqNo: c.eligiblePaymentSeqNo,
        approvedPaymentPaise: c.approvedPaymentPaise,
        commissionRateBps: c.commissionRateBps,
        commissionPaise: c.commissionPaise,
        cutoffEligible: c.cutoffEligible,
        cutoffEvaluatedDateIst: c.cutoffEvaluatedDateIst,
        adjustmentStatus: c.adjustmentStatus,
        approvalStatus: c.approvalStatus,
        calculatedAt: c.calculatedAt,
      }));
      return jsonResponse({
        reportType: 'commissions',
        generatedAt: now,
        planOptions,
        rows: commRows,
        summary: {
          totalEntries: commRows.length,
          eligibleEntries: commRows.filter((r) => r.cutoffEligible).length,
          postCutoffZeroEntries: commRows.filter((r) => !r.cutoffEligible).length,
          totalApprovedCommissionPaise: commRows.reduce((s, r) => s + r.commissionPaise, 0),
          adjustedCommissionPaise: commRows
            .filter((r) => r.adjustmentStatus === 'APPLIED_TO_SAME_MONTH_INSTALLMENT')
            .reduce((s, r) => s + r.commissionPaise, 0),
          pendingCommissionPaise: commRows
            .filter((r) => r.adjustmentStatus === 'PENDING')
            .reduce((s, r) => s + r.commissionPaise, 0),
          totalHeldSurplusPaise: 0,
        },
      });
    }

    if (path === '/admin/notifications' && method === 'GET') {
      const mapped = state.notifications.map((n) => {
        const m = state.members.find((x) => x.userId === n.userId);
        return {
          ...n,
          memberCode: m?.memberCode ?? 'MG000001',
          memberName: m?.fullName ?? 'Demo Member',
        };
      });
      return jsonResponse({
        notifications: mapped,
        summary: {
          totalSent: mapped.length,
          unreadCount: mapped.filter((n) => n.readAt === null).length,
          readCount: mapped.filter((n) => n.readAt !== null).length,
        },
        memberOptions: state.members.map((m) => ({
          userId: m.userId,
          memberCode: m.memberCode,
          fullName: m.fullName,
          status: m.status,
        })),
        planOptions: state.plans.map((p) => ({ id: p.id, planCode: p.planCode, name: p.name })),
      });
    }

    if (path === '/admin/notifications' && method === 'POST') {
      const body = await parseJsonBody(init);
      const targets =
        body.audience === 'SINGLE_MEMBER' && body.targetMemberId
          ? state.members.filter((m) => m.userId === body.targetMemberId)
          : state.members.filter((m) => m.status === 'ACTIVE');
      const ids: string[] = [];
      for (const m of targets) {
        const id = `demo_ntf_${Date.now()}_${m.memberCode}`;
        ids.push(id);
        state.notifications.unshift({
          id,
          userId: m.userId,
          category: String(body.category ?? 'ANNOUNCEMENT'),
          title: String(body.title ?? 'Demo Announcement'),
          body: String(body.body ?? ''),
          readAt: null,
          createdAt: now,
        });
      }
      addDemoAudit(state, 'ADMIN_NOTIFICATION_SENT', 'Notification', ids[0] ?? 'demo', `Sent demo alert to ${ids.length} member(s)`);
      savePreviewDemoState(state);
      return jsonResponse(
        {
          recipientCount: ids.length,
          notificationIds: ids,
          message: `Demo notification delivered to ${ids.length} member(s) in preview session.`,
        },
        201,
      );
    }

    if (path === '/admin/audit-logs' && method === 'GET') {
      const action = urlObj.searchParams.get('action');
      const logs = state.auditLogs.filter((l) => !action || action === 'ALL' || l.action === action);
      return jsonResponse({ logs, count: logs.length });
    }

    if (path === '/admin/settings' && method === 'GET') {
      return jsonResponse({ settings: state.settings });
    }

    if (path === '/admin/settings' && method === 'PATCH') {
      const body = await parseJsonBody(init);
      state.settings = {
        organizationName: String(body.organizationName ?? state.settings.organizationName),
        defaultUpiId: String(body.defaultUpiId ?? state.settings.defaultUpiId),
        supportEmail: String(body.supportEmail ?? state.settings.supportEmail),
        officeHours: String(body.officeHours ?? state.settings.officeHours),
        updatedAt: now,
      };
      addDemoAudit(state, 'SETTINGS_UPDATED', 'OrgSettings', 'default', 'Updated preview settings');
      savePreviewDemoState(state);
      return jsonResponse({ settings: state.settings, message: 'Preview Mode: Demo settings updated.' });
    }
  }

  return jsonResponse({ error: 'DEMO_ENDPOINT_NOT_FOUND', message: `Unhandled preview path: ${path}` }, 404);
}

let installed = false;

/**
 * Installs the preview-only API interceptor on window.fetch strictly for /chit/api/v1/* calls.
 * NEVER imported or bundled in production (import.meta.env.MODE === 'preview' dead-code guard).
 */
export function installPreviewDemoInterceptor(): void {
  if (installed) return;
  installed = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;

    const urlObj = new URL(rawUrl, window.location.origin);
    if (urlObj.pathname.startsWith('/chit/api/v1/')) {
      const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
      return handlePreviewApiRequest(urlObj, method, init);
    }

    return originalFetch(input, init);
  };
}
