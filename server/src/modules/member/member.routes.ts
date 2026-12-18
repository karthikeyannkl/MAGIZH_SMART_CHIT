import { Router, type Request, type Response } from 'express';
import {
  computeLeaderInstallmentBreakdown,
  memberAdditionalPlanRequestSchema,
  memberBankDetailsSchema,
  memberProfileUpdateSchema,
  memberSupportTicketSchema,
  type MemberBankDetailsView,
  type MemberDashboardSummary,
  type MemberEnrollmentCard,
  type MemberEnrollmentDetail,
  type MemberPaymentHistoryItem,
  type MemberPendingRequestCard,
  type MemberReferralDashboardView,
  type MemberSupportTicketView,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type { ChitStore, StoredEnrollment } from '../../store/chitStore.js';
import { requireMemberAuth } from '../../middleware/auth.js';
import {
  buildEffectiveSchedulesForEnrollment,
  getPublishedPlanFromStore,
  listPublishedPlansFromStore,
} from '../public/publicPlanCatalog.js';
import {
  getEnrollmentAllocatedMonth,
  getLeaderAdjustmentForEnrollmentMonth,
  getMemberUnappliedCommissionBalancePaise,
} from '../referrals/commissionEngine.js';
import { encryptSensitiveField, maskAccountNumber } from '../../security/encryption.js';
import { generateRecordId } from '../../security/tokens.js';

function buildEnrollmentCard(store: ChitStore, enrollment: StoredEnrollment): MemberEnrollmentCard {
  const allocatedMonth = getEnrollmentAllocatedMonth(store, enrollment.id);
  const schedules = buildEffectiveSchedulesForEnrollment({
    plans: store.data.plans,
    planId: enrollment.planId,
    planVersionNumber: enrollment.planVersionNumber,
    memberAllocatedMonth: allocatedMonth,
  });
  const totalScheduledPaise = schedules.reduce((acc, s) => acc + s.installmentPaise, 0);

  const ledgerEntries = store.data.paymentLedger.filter(
    (entry) => entry.enrollmentId === enrollment.id,
  );
  const totalApprovedPaidPaise = ledgerEntries.reduce((acc, e) => acc + e.amountPaise, 0);

  const pendingSubmissions = store.data.paymentSubmissions.filter(
    (s) => s.enrollmentId === enrollment.id && s.status === 'PENDING',
  );
  const totalPendingPaidPaise = pendingSubmissions.reduce(
    (acc, s) => acc + s.submittedAmountPaise,
    0,
  );

  // Determine current/next unpaid month strictly from approved ledger count
  const paidMonthsSet = new Set(ledgerEntries.map((e) => e.installmentMonth));
  const nextScheduleRow =
    schedules.find((s) => !paidMonthsSet.has(s.monthNumber)) ?? schedules[schedules.length - 1];
  const currentMonth = nextScheduleRow?.monthNumber ?? 1;
  const currentMonthInstallmentPaise = nextScheduleRow?.installmentPaise ?? 0;

  const outstandingPaise = Math.max(0, totalScheduledPaise - totalApprovedPaidPaise);

  return {
    id: enrollment.id,
    enrollmentCode: enrollment.enrollmentCode,
    planId: enrollment.planId,
    planCode: enrollment.planCode,
    planSlug: enrollment.planSlug,
    planName: enrollment.planName,
    planVersionNumber: enrollment.planVersionNumber,
    durationMonths: enrollment.durationMonths,
    currentMonth,
    currentMonthInstallmentPaise,
    status: enrollment.status,
    activatedAt: enrollment.activatedAt,
    totalScheduledPaise,
    totalApprovedPaidPaise,
    totalPendingPaidPaise,
    outstandingPaise,
  };
}

export function createMemberRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();

  // Strictly enforce active Member session for every /member/* route
  router.use(requireMemberAuth(store, env));

  /**
   * GET /chit/api/v1/member/dashboard
   * Never combines pending and approved payments into one misleading balance.
   */
  router.get('/dashboard', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const user = store.data.users.find((u) => u.id === memberId)!;
    const profile = store.data.memberProfiles.find((m) => m.userId === memberId)!;

    const myEnrollments = store.data.enrollments.filter((e) => e.memberId === memberId);
    const activeCards = myEnrollments
      .filter((e) => e.status === 'ACTIVE')
      .map((e) => buildEnrollmentCard(store, e));

    const pendingActivationCount = store.data.activationRequests.filter(
      (r) => r.memberId === memberId && r.status === 'PENDING',
    ).length;

    const totalApprovedPaymentsPaise = store.data.paymentLedger
      .filter((e) => e.memberId === memberId)
      .reduce((acc, e) => acc + e.amountPaise, 0);

    const totalPendingPaymentsPaise = store.data.paymentSubmissions
      .filter((s) => s.memberId === memberId && s.status === 'PENDING')
      .reduce((acc, s) => acc + s.submittedAmountPaise, 0);

    const totalOutstandingPaise = activeCards.reduce((acc, c) => acc + c.outstandingPaise, 0);

    let nextPaymentDue: MemberDashboardSummary['nextPaymentDue'] = null;
    const firstActive = activeCards[0];
    if (firstActive && firstActive.outstandingPaise > 0) {
      const allocatedMonth = getEnrollmentAllocatedMonth(store, firstActive.id);
      const effectiveSchedules = buildEffectiveSchedulesForEnrollment({
        plans: store.data.plans,
        planId: firstActive.planId,
        planVersionNumber: firstActive.planVersionNumber,
        memberAllocatedMonth: allocatedMonth,
      });
      const dueRow = effectiveSchedules.find((s) => s.monthNumber === firstActive.currentMonth);
      const leaderAdj = getLeaderAdjustmentForEnrollmentMonth(
        store,
        firstActive.id,
        firstActive.currentMonth,
      );
      const breakdown = computeLeaderInstallmentBreakdown(
        firstActive.currentMonthInstallmentPaise,
        leaderAdj?.commissionDeductionPaise ?? 0,
      );
      nextPaymentDue = {
        enrollmentId: firstActive.id,
        enrollmentCode: firstActive.enrollmentCode,
        planName: firstActive.planName,
        monthNumber: firstActive.currentMonth,
        dueDateLabel: dueRow?.dueDateLabel ?? `Month ${firstActive.currentMonth}`,
        originalInstallmentPaise: breakdown.originalInstallmentPaise,
        commissionDeductionPaise: breakdown.commissionDeductionPaise,
        netAmountDuePaise: breakdown.netAmountDuePaise,
      };
    }

    const summary: MemberDashboardSummary = {
      memberCode: profile.memberCode,
      fullName: profile.fullName,
      accountStatus: user.status,
      activePlanCount: activeCards.length,
      pendingActivationCount,
      totalApprovedPaymentsPaise,
      totalPendingPaymentsPaise,
      nextPaymentDue,
      carriedForwardCommissionBalancePaise: getMemberUnappliedCommissionBalancePaise(store, memberId),
      totalOutstandingPaise,
    };

    res.status(200).json({ dashboard: summary });
  });

  /**
   * GET /chit/api/v1/member/plans
   * Returns member's active enrollments, pending plan requests, and available published plans.
   */
  router.get('/plans', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;

    const enrollments = store.data.enrollments
      .filter((e) => e.memberId === memberId)
      .map((e) => buildEnrollmentCard(store, e));

    const pendingRequests: MemberPendingRequestCard[] = store.data.activationRequests
      .filter((r) => r.memberId === memberId && r.status === 'PENDING')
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

    const availablePlans = listPublishedPlansFromStore(store.data.plans);

    res.status(200).json({
      enrollments,
      pendingRequests,
      availablePlans,
    });
  });

  /**
   * GET /chit/api/v1/member/plans/:enrollmentId
   * Dedicated plan-specific dashboard. Strictly enforces ownership (IDOR-safe).
   */
  router.get('/plans/:enrollmentId', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const rawId = req.params.enrollmentId;
    const enrollmentId = Array.isArray(rawId) ? rawId[0] : rawId;

    const enrollment = store.data.enrollments.find(
      (e) => e.id === enrollmentId && e.memberId === memberId,
    );

    if (!enrollment) {
      res.status(404).json({
        error: 'ENROLLMENT_NOT_FOUND',
        message: 'The requested chit plan enrollment was not found on your account.',
      });
      return;
    }

    const card = buildEnrollmentCard(store, enrollment);
    const allocatedMonth = getEnrollmentAllocatedMonth(store, enrollment.id);
    const schedules = buildEffectiveSchedulesForEnrollment({
      plans: store.data.plans,
      planId: enrollment.planId,
      planVersionNumber: enrollment.planVersionNumber,
      memberAllocatedMonth: allocatedMonth,
    });
    const dueRow = schedules.find((s) => s.monthNumber === card.currentMonth);
    const leaderAdj = getLeaderAdjustmentForEnrollmentMonth(
      store,
      enrollment.id,
      card.currentMonth,
    );
    const breakdown = computeLeaderInstallmentBreakdown(
      card.currentMonthInstallmentPaise,
      leaderAdj?.commissionDeductionPaise ?? 0,
    );

    const paymentHistory: MemberPaymentHistoryItem[] = store.data.paymentSubmissions
      .filter((s) => s.enrollmentId === enrollment.id && s.memberId === memberId)
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))
      .map((s) => ({
        id: s.id,
        enrollmentId: s.enrollmentId,
        planName: s.planName,
        paymentMonth: s.installmentMonth,
        submittedAmountPaise: s.submittedAmountPaise,
        utrNumber: s.utrNumber,
        submittedAt: s.submittedAt,
        status: s.status,
        approvedAmountPaise: s.approvedAmountPaise,
        adminRemarks: s.adminRemarks,
      }));

    const detail: MemberEnrollmentDetail = {
      ...card,
      monthlySchedules: schedules,
      paymentHistory,
      currentMonthBreakdown: dueRow
        ? {
            monthNumber: dueRow.monthNumber,
            dueDateLabel: dueRow.dueDateLabel,
            originalInstallmentPaise: breakdown.originalInstallmentPaise,
            commissionDeductionPaise: breakdown.commissionDeductionPaise,
            netAmountDuePaise: breakdown.netAmountDuePaise,
          }
        : null,
    };

    res.status(200).json({ enrollment: detail });
  });

  /**
   * POST /chit/api/v1/member/plans/request-activation
   * Allows an approved member to request an additional chit plan under the SAME Member Account.
   * Existing active plans are completely unaffected.
   */
  router.post('/plans/request-activation', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const parsed = memberAdditionalPlanRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please select a valid chit plan.',
      });
      return;
    }

    const plan = getPublishedPlanFromStore(store.data.plans, parsed.data.planSlug);
    if (!plan) {
      res.status(404).json({
        error: 'PLAN_NOT_FOUND',
        message: 'Selected chit plan is not published.',
      });
      return;
    }

    const duplicatePending = store.data.activationRequests.find(
      (r) => r.memberId === memberId && r.planId === plan.id && r.status === 'PENDING',
    );
    if (duplicatePending) {
      res.status(409).json({
        error: 'DUPLICATE_PENDING_REQUEST',
        message: `You already have a pending activation request for "${plan.name}".`,
      });
      return;
    }

    const now = new Date().toISOString();
    const requestId = generateRecordId('req');
    store.data.activationRequests.push({
      id: requestId,
      memberId,
      planId: plan.id,
      planSlug: plan.slug,
      planCode: plan.planCode,
      planName: plan.name,
      planVersionNumber: plan.versionNumber,
      durationMonths: plan.durationMonths,
      submittedReferralCode: null,
      status: 'PENDING',
      adminNote: null,
      reviewedByAdminId: null,
      reviewedAt: null,
      createdAt: now,
    });
    store.save();

    res.status(201).json({
      requestId,
      status: 'PENDING',
      planName: plan.name,
      message: `Activation request for "${plan.name}" submitted under your existing Member ID (${req.memberAuth!.memberCode}). Pending Admin Approval.`,
    });
  });

  /**
   * GET /chit/api/v1/member/payment-history
   */
  router.get('/payment-history', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const items: MemberPaymentHistoryItem[] = store.data.paymentSubmissions
      .filter((s) => s.memberId === memberId)
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))
      .map((s) => ({
        id: s.id,
        enrollmentId: s.enrollmentId,
        planName: s.planName,
        paymentMonth: s.installmentMonth,
        submittedAmountPaise: s.submittedAmountPaise,
        utrNumber: s.utrNumber,
        submittedAt: s.submittedAt,
        status: s.status,
        approvedAmountPaise: s.approvedAmountPaise,
        adminRemarks: s.adminRemarks,
      }));

    res.status(200).json({ payments: items });
  });

  /**
   * GET /chit/api/v1/member/referrals/dashboard
   * Linked strictly to real member records in referralRelationships.
   */
  router.get('/referrals/dashboard', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const profile = store.data.memberProfiles.find((m) => m.userId === memberId)!;

    const relationships = store.data.referralRelationships.filter(
      (r) => r.referrerMemberId === memberId,
    );

    const directReferrals = relationships.map((rel) => {
      const refUser = store.data.users.find((u) => u.id === rel.referredMemberId);
      const refProfile = store.data.memberProfiles.find((m) => m.userId === rel.referredMemberId);
      return {
        memberCode: refProfile?.memberCode ?? 'UNKNOWN',
        fullName: refProfile?.fullName ?? 'Member',
        townCity: refProfile?.townCity ?? '',
        accountStatus: refUser?.status ?? 'PENDING',
        joinedAt: rel.lockedAt,
      };
    });

    const referredIds = new Set(relationships.map((r) => r.referredMemberId));
    const referralsWithApprovedPayments = new Set(
      store.data.paymentLedger
        .filter((e) => referredIds.has(e.memberId))
        .map((e) => e.memberId),
    ).size;

    const myCommissions = store.data.commissionLedger.filter(
      (c) => c.referringMemberId === memberId,
    );
    const commissionPendingPaise = myCommissions
      .filter((c) => c.adjustmentStatus === 'PENDING' || c.adjustmentStatus === 'ON_HOLD_PENDING_POLICY')
      .reduce((acc, c) => acc + c.commissionPaise, 0);
    const commissionApprovedPaise = myCommissions
      .filter((c) => c.approvalStatus === 'APPROVED')
      .reduce((acc, c) => acc + c.commissionPaise, 0);
    const commissionAdjustedOrPaidPaise = store.data.commissionAllocations
      .filter((a) => a.leaderMemberId === memberId)
      .reduce((acc, a) => acc + a.appliedPaise, 0);
    const carriedForwardBalancePaise = getMemberUnappliedCommissionBalancePaise(store, memberId);

    const dashboard: MemberReferralDashboardView = {
      referralCode: profile.referralCode,
      referralPath: `/chit/plans?ref=${encodeURIComponent(profile.referralCode)}`,
      totalDirectReferrals: directReferrals.length,
      activeReferrals: directReferrals.filter((r) => r.accountStatus === 'ACTIVE').length,
      pendingReferrals: directReferrals.filter((r) => r.accountStatus === 'PENDING').length,
      referralsWithApprovedPayments,
      commissionPendingPaise,
      commissionApprovedPaise,
      commissionAdjustedOrPaidPaise,
      carriedForwardBalancePaise,
      directReferrals,
    };

    res.status(200).json({ referrals: dashboard });
  });

  /**
   * GET & PUT /chit/api/v1/member/bank-details
   */
  router.get('/bank-details', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const profile = store.data.memberProfiles.find((m) => m.userId === memberId)!;

    const bankDetails: MemberBankDetailsView = {
      bankAccountHolder: profile.bankAccountHolder,
      bankName: profile.bankName,
      accountNumberMasked: profile.accountNumberMasked,
      ifscCode: profile.ifscCode,
      upiId: profile.upiId,
      updatedAt: profile.bankAccountHolder ? profile.updatedAt : null,
    };
    res.status(200).json({ bankDetails });
  });

  router.put('/bank-details', async (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const parsed = memberBankDetailsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted bank details.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const profile = store.data.memberProfiles.find((m) => m.userId === memberId)!;
    const now = new Date().toISOString();
    profile.bankAccountHolder = parsed.data.bankAccountHolder;
    profile.bankName = parsed.data.bankName;
    profile.accountNumberMasked = maskAccountNumber(parsed.data.accountNumber);
    profile.accountNumberEncrypted = encryptSensitiveField(
      parsed.data.accountNumber,
      env.FIELD_ENCRYPTION_KEY,
    );
    profile.ifscCode = parsed.data.ifscCode;
    profile.upiId = parsed.data.upiId ?? null;
    profile.updatedAt = now;
    await store.commit();

    const bankDetails: MemberBankDetailsView = {
      bankAccountHolder: profile.bankAccountHolder,
      bankName: profile.bankName,
      accountNumberMasked: profile.accountNumberMasked,
      ifscCode: profile.ifscCode,
      upiId: profile.upiId,
      updatedAt: now,
    };
    res.status(200).json({
      bankDetails,
      message: 'Bank details saved securely.',
    });
  });

  /**
   * PATCH /chit/api/v1/member/profile
   */
  router.patch('/profile', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const parsed = memberProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please check your profile fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const profile = store.data.memberProfiles.find((m) => m.userId === memberId)!;
    profile.fullName = parsed.data.fullName;
    profile.townCity = parsed.data.townCity;
    profile.updatedAt = new Date().toISOString();
    store.save();

    res.status(200).json({
      profile: {
        memberCode: profile.memberCode,
        fullName: profile.fullName,
        townCity: profile.townCity,
      },
      message: 'Profile updated successfully.',
    });
  });

  /**
   * GET & POST /chit/api/v1/member/support-tickets
   */
  router.get('/support-tickets', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const tickets: MemberSupportTicketView[] = store.data.supportTickets
      .filter((t) => t.memberId === memberId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((t) => ({
        id: t.id,
        ticketCode: t.ticketCode,
        category: t.category,
        subject: t.subject,
        message: t.message,
        status: t.status,
        createdAt: t.createdAt,
      }));
    res.status(200).json({ tickets });
  });

  router.post('/support-tickets', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const parsed = memberSupportTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please complete all support ticket fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const ticket: MemberSupportTicketView = {
      id: generateRecordId('tkt'),
      ticketCode: store.allocateNextTicketCode(),
      category: parsed.data.category,
      subject: parsed.data.subject,
      message: parsed.data.message,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };

    store.data.supportTickets.push({ ...ticket, memberId });
    store.save();

    res.status(201).json({
      ticket,
      message: `Support ticket ${ticket.ticketCode} submitted. Our team will respond shortly.`,
    });
  });

  return router;
}
