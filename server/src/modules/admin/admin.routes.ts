import { Router, type Request, type Response } from 'express';
import {
  adminMemberStatusSchema,
  adminPlanStatusSchema,
  adminSettingsUpdateSchema,
  adminUpsertPlanSchema,
  computeScheduleTotals,
  rupeesToPaise,
  type AdminAuditLogView,
  type AdminDashboardMetrics,
  type AdminMemberListItem,
  type AdminPlanView,
  type AdminSettingsView,
  type PublicMonthlyScheduleRow,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type { ChitStore } from '../../store/chitStore.js';
import { requireAdminAuth } from '../../middleware/auth.js';
import {
  getPlanVersion,
  toAdminPlanView,
  type StoredChitPlan,
} from '../public/publicPlanCatalog.js';
import { generateRecordId } from '../../security/tokens.js';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function mapInputSchedulesToPaise(
  rows: Array<{
    monthNumber: number;
    installmentRupees: number;
    prizeRupees: number;
    dueDateLabel: string;
    specialBenefit: string | null;
    description: string | null;
    isActive: boolean;
  }>,
): PublicMonthlyScheduleRow[] {
  return [...rows]
    .sort((a, b) => a.monthNumber - b.monthNumber)
    .map((r) => ({
      monthNumber: r.monthNumber,
      installmentPaise: rupeesToPaise(r.installmentRupees),
      prizePaise: rupeesToPaise(r.prizeRupees),
      dueDateLabel: r.dueDateLabel,
      specialBenefit: r.specialBenefit,
      description: r.description,
      isActive: r.isActive,
    }));
}

export function createAdminPortalRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();

  router.use(requireAdminAuth(store, env));

  /**
   * GET /chit/api/v1/admin/dashboard
   * Every metric comes directly from actual store/DB records.
   */
  router.get('/dashboard', (_req: Request, res: Response) => {
    const memberUsers = store.data.users.filter((u) => u.userType === 'MEMBER');
    const activePlanIds = new Set(
      store.data.enrollments.filter((e) => e.status === 'ACTIVE').map((e) => e.planId),
    );
    const approvedPayments = store.data.paymentLedger;

    const metrics: AdminDashboardMetrics = {
      totalMembers: memberUsers.length,
      activeMembers: memberUsers.filter((u) => u.status === 'ACTIVE').length,
      pendingMembers: memberUsers.filter((u) => u.status === 'PENDING').length,
      rejectedMembers: memberUsers.filter((u) => u.status === 'REJECTED').length,
      totalPlans: store.data.plans.length,
      totalPublishedPlans: store.data.plans.filter((p) => p.status === 'PUBLISHED').length,
      activePlansWithEnrollments: activePlanIds.size,
      pendingActivationRequests: store.data.activationRequests.filter((r) => r.status === 'PENDING')
        .length,
      pendingPaymentRequests: store.data.paymentSubmissions.filter((s) => s.status === 'PENDING')
        .length,
      approvedPaymentsCount: approvedPayments.length,
      approvedPaymentsTotalPaise: approvedPayments.reduce((acc, e) => acc + e.amountPaise, 0),
      rejectedPaymentsCount: store.data.paymentSubmissions.filter((s) => s.status === 'REJECTED')
        .length,
      referralCommissionTotalPaise: store.data.commissionLedger.reduce(
        (acc, c) => acc + c.commissionPaise,
        0,
      ),
    };

    res.status(200).json({ metrics });
  });

  // ======================== CHIT PLAN MANAGEMENT & VERSIONING ========================

  router.get('/plans', requireAdminAuth(store, env, 'plans.read'), (_req: Request, res: Response) => {
    const plans: AdminPlanView[] = store.data.plans.map((p) => {
      const enrolledCount = store.data.enrollments.filter(
        (e) => e.planId === p.id && e.status === 'ACTIVE',
      ).length;
      return toAdminPlanView(p, enrolledCount);
    });
    res.status(200).json({ plans, count: plans.length });
  });

  router.get('/plans/:id', requireAdminAuth(store, env, 'plans.read'), (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const plan = store.data.plans.find((p) => p.id === id || p.slug === id);
    if (!plan) {
      res.status(404).json({ error: 'PLAN_NOT_FOUND', message: 'Chit plan not found.' });
      return;
    }
    const enrolledCount = store.data.enrollments.filter(
      (e) => e.planId === plan.id && e.status === 'ACTIVE',
    ).length;
    res.status(200).json({ plan: toAdminPlanView(plan, enrolledCount) });
  });

  /**
   * POST /chit/api/v1/admin/plans
   * Creates a new Chit Plan with dynamic monthly schedules (10, 12, 15, 20, or custom months).
   */
  router.post('/plans', requireAdminAuth(store, env, 'plans.write'), async (req: Request, res: Response) => {
    const parsed = adminUpsertPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted plan details or monthly schedule rows.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const input = parsed.data;
    const duplicateCode = store.data.plans.find(
      (p) => p.planCode.toUpperCase() === input.planCode.toUpperCase(),
    );
    if (duplicateCode) {
      res.status(409).json({
        error: 'DUPLICATE_PLAN_CODE',
        message: `Plan code "${input.planCode}" already exists. Choose a unique code.`,
        fieldErrors: { planCode: ['Plan code must be unique.'] },
      });
      return;
    }

    const baseSlug = slugify(input.name) || slugify(input.planCode);
    let slug = baseSlug;
    let suffix = 2;
    while (store.data.plans.some((p) => p.slug === slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const now = new Date().toISOString();
    const schedules = mapInputSchedulesToPaise(input.monthlySchedules);
    const totals = computeScheduleTotals(schedules);

    const newPlan: StoredChitPlan = {
      id: generateRecordId('plan'),
      planCode: input.planCode,
      slug,
      name: input.name,
      category: input.category,
      shortDescription: input.shortDescription,
      fullDescription: input.fullDescription,
      maxSeats: input.maxSeats,
      startDateLabel: input.startDateLabel,
      endDateLabel: input.endDateLabel,
      upiId: input.upiId,
      status: input.status,
      activeVersionNumber: 1,
      applicableFees: input.applicableFees,
      paymentDeadlines: input.paymentDeadlines,
      importantConditions: input.importantConditions,
      allocationAndSelectionRules:
        input.allocationAndSelectionRules.length > 0
          ? input.allocationAndSelectionRules
          : ['Seat and prize allocations follow published plan schedule terms and Admin verification.'],
      prizeEligibility:
        input.prizeEligibility.length > 0
          ? input.prizeEligibility
          : ['Active enrollment with Admin-verified installment payments up to date.'],
      cancellationAndDefaultRules:
        input.cancellationAndDefaultRules.length > 0
          ? input.cancellationAndDefaultRules
          : ['Handled strictly per published Admin cancellation and default policy.'],
      termsAndConditions: input.termsAndConditions,
      additionalBiddingEnabled: input.additionalBiddingEnabled,
      additionalBiddingAmountPaise: input.additionalBiddingEnabled
        ? rupeesToPaise(input.additionalBiddingAmountRupees)
        : 0,
      referralCommissionEnabled: input.referralCommissionEnabled,
      referralCommissionRateBps: Math.round(input.referralCommissionRatePercent * 100),
      referralCutoffDay: input.referralCutoffDay,
      isIllustrativeDevCatalog: false,
      createdAt: now,
      updatedAt: now,
      versions: [
        {
          versionNumber: 1,
          changeReason: input.changeReason ?? 'Initial plan creation',
          createdByAdminId: req.adminAuth!.userId,
          createdAt: now,
          additionalBiddingEnabled: input.additionalBiddingEnabled,
          additionalBiddingAmountPaise: input.additionalBiddingEnabled
            ? rupeesToPaise(input.additionalBiddingAmountRupees)
            : 0,
          referralCommissionEnabled: input.referralCommissionEnabled,
          referralCommissionRateBps: Math.round(input.referralCommissionRatePercent * 100),
          referralCutoffDay: input.referralCutoffDay,
          monthlySchedules: schedules,
        },
      ],
    };

    store.data.plans.unshift(newPlan);

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'PLAN_CREATED',
      entityType: 'ChitPlan',
      entityId: newPlan.id,
      oldValues: null,
      newValues: {
        planCode: newPlan.planCode,
        name: newPlan.name,
        status: newPlan.status,
        versionNumber: 1,
        monthCount: totals.monthCount,
        totalContributionPaise: totals.totalContributionPaise,
        additionalBiddingEnabled: newPlan.additionalBiddingEnabled,
        additionalBiddingAmountPaise: newPlan.additionalBiddingAmountPaise,
        referralCommissionEnabled: newPlan.referralCommissionEnabled,
        referralCommissionRateBps: newPlan.referralCommissionRateBps,
        referralCutoffDay: newPlan.referralCutoffDay,
      },
      reason: input.changeReason ?? 'Created via Dynamic Schedule Builder',
      ipAddress: req.ip ?? null,
    });

    await store.commit();

    res.status(201).json({
      plan: toAdminPlanView(newPlan, 0),
      message: `Plan "${newPlan.name}" (${newPlan.planCode}) created as ${newPlan.status}.`,
    });
  });

  /**
   * PUT /chit/api/v1/admin/plans/:id
   * Plan Versioning Protection (Blueprint Part 9):
   * - If the plan is PUBLISHED or has enrolled members, modifying the schedule creates a NEW
   *   immutable PlanVersion (v2, v3, ...) with old/new audit history so existing enrolled members'
   *   locked schedules are NEVER silently altered.
   */
  router.put('/plans/:id', requireAdminAuth(store, env, 'plans.write'), async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const plan = store.data.plans.find((p) => p.id === id);
    if (!plan) {
      res.status(404).json({ error: 'PLAN_NOT_FOUND', message: 'Chit plan not found.' });
      return;
    }

    const parsed = adminUpsertPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted plan fields or schedule rows.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const input = parsed.data;
    const enrolledCount = store.data.enrollments.filter((e) => e.planId === plan.id).length;
    const mustCreateNewVersion = enrolledCount > 0 || plan.status === 'PUBLISHED';

    if (mustCreateNewVersion && (!input.changeReason || input.changeReason.trim().length < 5)) {
      res.status(400).json({
        error: 'CHANGE_REASON_REQUIRED',
        message:
          'Editing a published or enrolled plan requires a Change Reason (at least 5 characters) for version audit history.',
        fieldErrors: { changeReason: ['Enter a clear reason for creating a new schedule version.'] },
      });
      return;
    }

    const prevVersion = getPlanVersion(plan);
    const prevTotals = computeScheduleTotals(prevVersion.monthlySchedules);
    const nextSchedules = mapInputSchedulesToPaise(input.monthlySchedules);
    const nextTotals = computeScheduleTotals(nextSchedules);
    const now = new Date().toISOString();

    plan.name = input.name;
    plan.category = input.category;
    plan.shortDescription = input.shortDescription;
    plan.fullDescription = input.fullDescription;
    plan.maxSeats = input.maxSeats;
    plan.startDateLabel = input.startDateLabel;
    plan.endDateLabel = input.endDateLabel;
    plan.upiId = input.upiId;
    plan.status = input.status;
    plan.applicableFees = input.applicableFees;
    plan.paymentDeadlines = input.paymentDeadlines;
    plan.importantConditions = input.importantConditions;
    plan.allocationAndSelectionRules = input.allocationAndSelectionRules;
    plan.prizeEligibility = input.prizeEligibility;
    plan.cancellationAndDefaultRules = input.cancellationAndDefaultRules;
    plan.termsAndConditions = input.termsAndConditions;
    plan.additionalBiddingEnabled = input.additionalBiddingEnabled;
    plan.additionalBiddingAmountPaise = input.additionalBiddingEnabled
      ? rupeesToPaise(input.additionalBiddingAmountRupees)
      : 0;
    plan.referralCommissionEnabled = input.referralCommissionEnabled;
    plan.referralCommissionRateBps = Math.round(input.referralCommissionRatePercent * 100);
    plan.referralCutoffDay = input.referralCutoffDay;
    plan.isIllustrativeDevCatalog = false;
    plan.updatedAt = now;

    let createdNewVersion = false;
    if (mustCreateNewVersion) {
      const nextVersionNum =
        Math.max(...plan.versions.map((v) => v.versionNumber)) + 1;
      plan.versions.push({
        versionNumber: nextVersionNum,
        changeReason: input.changeReason!.trim(),
        createdByAdminId: req.adminAuth!.userId,
        createdAt: now,
        additionalBiddingEnabled: plan.additionalBiddingEnabled,
        additionalBiddingAmountPaise: plan.additionalBiddingAmountPaise,
        referralCommissionEnabled: plan.referralCommissionEnabled,
        referralCommissionRateBps: plan.referralCommissionRateBps,
        referralCutoffDay: plan.referralCutoffDay,
        monthlySchedules: nextSchedules,
      });
      plan.activeVersionNumber = nextVersionNum;
      createdNewVersion = true;
    } else {
      // Unpublished draft with 0 enrollments -> safe to update current draft version in place
      prevVersion.monthlySchedules = nextSchedules;
      prevVersion.additionalBiddingEnabled = plan.additionalBiddingEnabled;
      prevVersion.additionalBiddingAmountPaise = plan.additionalBiddingAmountPaise;
      prevVersion.referralCommissionEnabled = plan.referralCommissionEnabled;
      prevVersion.referralCommissionRateBps = plan.referralCommissionRateBps;
      prevVersion.referralCutoffDay = plan.referralCutoffDay;
      prevVersion.changeReason = input.changeReason ?? 'Draft updated';
      prevVersion.createdAt = now;
    }

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: createdNewVersion ? 'PLAN_VERSION_CREATED' : 'PLAN_DRAFT_UPDATED',
      entityType: 'ChitPlan',
      entityId: plan.id,
      oldValues: {
        versionNumber: prevVersion.versionNumber,
        monthCount: prevTotals.monthCount,
        totalContributionPaise: prevTotals.totalContributionPaise,
      },
      newValues: {
        versionNumber: plan.activeVersionNumber,
        monthCount: nextTotals.monthCount,
        totalContributionPaise: nextTotals.totalContributionPaise,
        status: plan.status,
        additionalBiddingEnabled: plan.additionalBiddingEnabled,
        additionalBiddingAmountPaise: plan.additionalBiddingAmountPaise,
        referralCommissionEnabled: plan.referralCommissionEnabled,
        referralCutoffDay: plan.referralCutoffDay,
        existingEnrolledMembersProtected: enrolledCount,
      },
      reason: input.changeReason ?? 'Plan updated',
      ipAddress: req.ip ?? null,
    });

    await store.commit();

    res.status(200).json({
      plan: toAdminPlanView(plan, enrolledCount),
      createdNewVersion,
      message: createdNewVersion
        ? `Saved as new Plan Version v${plan.activeVersionNumber}. Existing enrolled members remain locked to their prior version.`
        : `Draft plan "${plan.name}" updated.`,
    });
  });

  router.post(
    '/plans/:id/status',
    requireAdminAuth(store, env, 'plans.write'),
    (req: Request, res: Response) => {
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;
      const plan = store.data.plans.find((p) => p.id === id);
      if (!plan) {
        res.status(404).json({ error: 'PLAN_NOT_FOUND', message: 'Chit plan not found.' });
        return;
      }

      const parsed = adminPlanStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid plan status.' });
        return;
      }

      const oldStatus = plan.status;
      plan.status = parsed.data.status;
      plan.updatedAt = new Date().toISOString();

      store.recordAuditLog({
        adminUserId: req.adminAuth!.userId,
        action: 'PLAN_STATUS_CHANGED',
        entityType: 'ChitPlan',
        entityId: plan.id,
        oldValues: { status: oldStatus },
        newValues: { status: plan.status },
        reason: parsed.data.reason ?? `Status changed to ${plan.status}`,
        ipAddress: req.ip ?? null,
      });

      store.save();
      const enrolledCount = store.data.enrollments.filter(
        (e) => e.planId === plan.id && e.status === 'ACTIVE',
      ).length;
      res.status(200).json({
        plan: toAdminPlanView(plan, enrolledCount),
        message: `Plan "${plan.name}" status updated to ${plan.status}.`,
      });
    },
  );

  // ======================== MEMBER MANAGEMENT ========================

  router.get('/members', requireAdminAuth(store, env, 'members.read'), (req: Request, res: Response) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';

    const members: AdminMemberListItem[] = store.data.users
      .filter((u) => u.userType === 'MEMBER')
      .filter((u) => statusFilter === 'ALL' || u.status === statusFilter)
      .map((u) => {
        const profile = store.data.memberProfiles.find((m) => m.userId === u.id)!;
        const enrollments = store.data.enrollments.filter((e) => e.memberId === u.id);
        const pendingRequestsCount = store.data.activationRequests.filter(
          (r) => r.memberId === u.id && r.status === 'PENDING',
        ).length;

        const parentRel = store.data.referralRelationships.find(
          (rel) => rel.referredMemberId === u.id,
        );
        const parentProfile = parentRel
          ? store.data.memberProfiles.find((m) => m.userId === parentRel.referrerMemberId)
          : undefined;

        const directReferralsCount = store.data.referralRelationships.filter(
          (rel) => rel.referrerMemberId === u.id,
        ).length;

        return {
          userId: u.id,
          memberCode: profile?.memberCode ?? 'UNKNOWN',
          referralCode: profile?.referralCode ?? 'UNKNOWN',
          fullName: profile?.fullName ?? 'Member',
          mobile: u.mobile,
          email: u.email,
          townCity: profile?.townCity ?? '',
          status: u.status,
          activeEnrollmentsCount: enrollments.filter((e) => e.status === 'ACTIVE').length,
          pendingRequestsCount,
          referredByMemberCode: parentProfile?.memberCode ?? null,
          directReferralsCount,
          createdAt: u.createdAt,
          enrollments: enrollments.map((e) => ({
            id: e.id,
            enrollmentCode: e.enrollmentCode,
            planName: e.planName,
            planVersionNumber: e.planVersionNumber,
            status: e.status,
          })),
        };
      })
      .filter((m) => {
        if (!search) return true;
        const hay = `${m.memberCode} ${m.fullName} ${m.mobile} ${m.email} ${m.townCity}`.toLowerCase();
        return hay.includes(search);
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    res.status(200).json({ members, count: members.length });
  });

  router.patch(
    '/members/:userId/status',
    requireAdminAuth(store, env, 'members.write'),
    (req: Request, res: Response) => {
      const rawId = req.params.userId;
      const userId = Array.isArray(rawId) ? rawId[0] : rawId;
      const parsed = adminMemberStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Provide a valid status and audit reason.',
        });
        return;
      }

      const user = store.data.users.find((u) => u.id === userId && u.userType === 'MEMBER');
      if (!user) {
        res.status(404).json({ error: 'MEMBER_NOT_FOUND', message: 'Member not found.' });
        return;
      }

      const oldStatus = user.status;
      user.status = parsed.data.status;
      user.updatedAt = new Date().toISOString();

      // If suspended or rejected, immediately revoke active member sessions
      if (user.status !== 'ACTIVE') {
        const now = new Date().toISOString();
        for (const s of store.data.sessions) {
          if (s.userId === user.id && s.revokedAt === null) {
            s.revokedAt = now;
          }
        }
      }

      store.recordAuditLog({
        adminUserId: req.adminAuth!.userId,
        action: 'MEMBER_STATUS_UPDATED',
        entityType: 'User',
        entityId: user.id,
        oldValues: { status: oldStatus },
        newValues: { status: user.status },
        reason: parsed.data.reason,
        ipAddress: req.ip ?? null,
      });

      store.save();
      res.status(200).json({ status: user.status, message: `Member status updated to ${user.status}.` });
    },
  );

  // ======================== IMMUTABLE AUDIT HISTORY ========================

  router.get('/audit-logs', requireAdminAuth(store, env, 'audit.read'), (req: Request, res: Response) => {
    const actionFilter = typeof req.query.action === 'string' ? req.query.action.trim().toUpperCase() : '';

    const logs: AdminAuditLogView[] = store.data.auditLogs
      .filter((l) => !actionFilter || actionFilter === 'ALL' || l.action === actionFilter)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((l) => {
        const adm = store.data.adminUsers.find((a) => a.userId === l.adminUserId);
        return {
          ...l,
          adminName: adm?.fullName ?? 'Administrator',
        };
      });

    res.status(200).json({ logs, count: logs.length });
  });

  // ======================== SETTINGS ========================

  router.get('/settings', (_req: Request, res: Response) => {
    const settings: AdminSettingsView = store.data.settings;
    res.status(200).json({ settings });
  });

  router.patch(
    '/settings',
    requireAdminAuth(store, env, 'settings.write'),
    (req: Request, res: Response) => {
      const parsed = adminSettingsUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Please correct the highlighted settings fields.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const oldSettings = { ...store.data.settings };
      const now = new Date().toISOString();
      store.data.settings = {
        ...parsed.data,
        updatedAt: now,
      };

      store.recordAuditLog({
        adminUserId: req.adminAuth!.userId,
        action: 'SETTINGS_UPDATED',
        entityType: 'OrganizationSettings',
        entityId: 'global',
        oldValues: oldSettings,
        newValues: { ...store.data.settings },
        reason: 'Updated via Admin Settings',
        ipAddress: req.ip ?? null,
      });

      store.save();
      res.status(200).json({
        settings: store.data.settings,
        message: 'Organization settings updated and recorded in audit history.',
      });
    },
  );

  return router;
}
