import { Router, type Request, type Response } from 'express';
import {
  adminCorrectReferralSchema,
  type AdminReferralTreeItem,
  type CommissionPolicySnapshot,
  type LeaderAdjustmentView,
  type ReferralCommissionLedgerView,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import { DEFAULT_COMMISSION_POLICY } from '../../config/commissionPolicy.js';
import type { ChitStore, StoredCommissionLedger } from '../../store/chitStore.js';
import { requireAdminAuth, requireMemberAuth } from '../../middleware/auth.js';
import { generateRecordId } from '../../security/tokens.js';

function mapCommissionRow(
  store: ChitStore,
  c: StoredCommissionLedger,
): ReferralCommissionLedgerView {
  const payingProfile = store.data.memberProfiles.find((m) => m.userId === c.payingMemberId);
  const referringProfile = store.data.memberProfiles.find((m) => m.userId === c.referringMemberId);
  const enrollment = store.data.enrollments.find((e) => e.id === c.enrollmentId);
  const plan = store.data.plans.find((p) => p.id === c.planId);

  return {
    id: c.id,
    paymentLedgerId: c.paymentLedgerId,
    paymentSubmissionId: c.paymentSubmissionId,
    payingMemberId: c.payingMemberId,
    payingMemberCode: payingProfile?.memberCode ?? 'UNKNOWN',
    payingMemberName: payingProfile?.fullName ?? 'Member',
    referringMemberId: c.referringMemberId,
    referringMemberCode: referringProfile?.memberCode ?? 'UNKNOWN',
    referringMemberName: referringProfile?.fullName ?? 'Leader',
    planId: c.planId,
    planName: plan?.name ?? enrollment?.planName ?? 'Chit Plan',
    enrollmentCode: enrollment?.enrollmentCode ?? 'UNKNOWN',
    paymentMonth: c.paymentMonth,
    eligiblePaymentSeqNo: c.eligiblePaymentSeqNo,
    approvedPaymentPaise: c.approvedPaymentPaise,
    commissionRateBps: c.commissionRateBps,
    commissionPaise: c.commissionPaise,
    cutoffEligible: c.cutoffEligible,
    cutoffDayApplied: c.cutoffDayApplied ?? 15,
    cutoffDateBasis: c.cutoffDateBasis ?? 'ADMIN_APPROVAL_DATE_IST',
    cutoffEvaluatedDateIst: c.cutoffEvaluatedDateIst,
    paymentSubmittedAt: c.paymentSubmittedAt ?? null,
    paymentApprovedAt: c.paymentApprovedAt ?? null,
    adjustmentStatus: c.adjustmentStatus,
    approvalStatus: c.approvalStatus,
    calculatedAt: c.calculatedAt,
  };
}

function mapLeaderAdjustment(
  store: ChitStore,
  adj: ChitStore['data']['leaderAdjustments'][number],
): LeaderAdjustmentView {
  const enr = store.data.enrollments.find((e) => e.id === adj.leaderEnrollmentId);
  return {
    leaderMemberId: adj.leaderMemberId,
    leaderEnrollmentId: adj.leaderEnrollmentId,
    leaderEnrollmentCode: enr?.enrollmentCode ?? 'UNKNOWN',
    leaderPlanName: enr?.planName ?? 'Chit Plan',
    targetMonth: adj.targetMonth,
    originalInstallmentPaise: adj.originalInstallmentPaise,
    commissionDeductionPaise: adj.commissionDeductionPaise,
    netAmountDuePaise: adj.netAmountDuePaise,
    surplusHeldPaise: adj.surplusHeldPaise,
    carriedInPaise: adj.carriedInPaise ?? 0,
    carriedOutPaise: adj.carriedOutPaise ?? 0,
    updatedAt: adj.updatedAt,
  };
}

export function createMemberReferralsRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();
  router.use(requireMemberAuth(store, env));

  /**
   * GET /chit/api/v1/member/referrals/commissions
   * Strictly scoped to req.memberAuth.userId.
   */
  router.get('/referrals/commissions', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;

    const commissions = store.data.commissionLedger
      .filter((c) => c.referringMemberId === memberId)
      .sort((a, b) => Date.parse(b.calculatedAt) - Date.parse(a.calculatedAt))
      .map((c) => mapCommissionRow(store, c));

    const adjustments = store.data.leaderAdjustments
      .filter((a) => a.leaderMemberId === memberId)
      .map((a) => mapLeaderAdjustment(store, a));

    res.status(200).json({ commissions, adjustments });
  });

  return router;
}

export function createAdminReferralsRouter(
  store: ChitStore,
  env: AppEnv,
  policy: CommissionPolicySnapshot = DEFAULT_COMMISSION_POLICY,
): Router {
  const router = Router();
  router.use(requireAdminAuth(store, env));

  /**
   * GET /chit/api/v1/admin/referrals
   */
  router.get('/referrals', requireAdminAuth(store, env, 'referrals.manage'), (_req: Request, res: Response) => {
    const items: AdminReferralTreeItem[] = store.data.referralRelationships
      .map((rel) => {
        const referredUser = store.data.users.find((u) => u.id === rel.referredMemberId);
        const referredProfile = store.data.memberProfiles.find(
          (m) => m.userId === rel.referredMemberId,
        );
        const referrerProfile = store.data.memberProfiles.find(
          (m) => m.userId === rel.referrerMemberId,
        );

        const approvedPaymentsCount = store.data.paymentLedger.filter(
          (l) => l.memberId === rel.referredMemberId,
        ).length;

        const totalCommissionGeneratedPaise = store.data.commissionLedger
          .filter(
            (c) =>
              c.payingMemberId === rel.referredMemberId &&
              c.referringMemberId === rel.referrerMemberId,
          )
          .reduce((acc, c) => acc + c.commissionPaise, 0);

        return {
          relationshipId: rel.id,
          referredMemberId: rel.referredMemberId,
          referredMemberCode: referredProfile?.memberCode ?? 'UNKNOWN',
          referredMemberName: referredProfile?.fullName ?? 'Member',
          referredMemberStatus: referredUser?.status ?? 'PENDING',
          referrerMemberId: rel.referrerMemberId,
          referrerMemberCode: referrerProfile?.memberCode ?? 'UNKNOWN',
          referrerMemberName: referrerProfile?.fullName ?? 'Leader',
          lockedAt: rel.lockedAt,
          approvedPaymentsCount,
          totalCommissionGeneratedPaise,
        };
      })
      .sort((a, b) => Date.parse(b.lockedAt) - Date.parse(a.lockedAt));

    res.status(200).json({ referrals: items, count: items.length });
  });

  /**
   * POST /chit/api/v1/admin/referrals/:memberId/correct
   * Controlled admin referral correction with mandatory audit reason & self-referral prevention.
   */
  router.post(
    '/referrals/:memberId/correct',
    requireAdminAuth(store, env, 'referrals.manage'),
    (req: Request, res: Response) => {
      const rawId = req.params.memberId;
      const memberId = Array.isArray(rawId) ? rawId[0] : rawId;
      const parsed = adminCorrectReferralSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Enter a valid referring Member ID and audit reason.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const targetMember = store.data.memberProfiles.find((m) => m.userId === memberId);
      if (!targetMember) {
        res.status(404).json({ error: 'MEMBER_NOT_FOUND', message: 'Target member not found.' });
        return;
      }

      const newReferrer = store.data.memberProfiles.find(
        (m) =>
          m.memberCode.toUpperCase() === parsed.data.newReferrerMemberCode ||
          m.referralCode.toUpperCase() === parsed.data.newReferrerMemberCode,
      );
      const newReferrerUser = newReferrer
        ? store.data.users.find((u) => u.id === newReferrer.userId && u.status === 'ACTIVE')
        : undefined;

      if (!newReferrer || !newReferrerUser) {
        res.status(400).json({
          error: 'INVALID_REFERRER',
          message: 'Referring Member ID does not match an active member.',
        });
        return;
      }

      if (newReferrer.userId === targetMember.userId) {
        res.status(400).json({
          error: 'SELF_REFERRAL_FORBIDDEN',
          message: 'Self-referral is strictly prohibited.',
        });
        return;
      }

      const existing = store.data.referralRelationships.find(
        (r) => r.referredMemberId === targetMember.userId,
      );
      const prevReferrerId = existing?.referrerMemberId ?? null;
      const now = new Date().toISOString();

      if (existing) {
        existing.referrerMemberId = newReferrer.userId;
        existing.lockedAt = now;
      } else {
        store.data.referralRelationships.push({
          id: generateRecordId('ref'),
          referredMemberId: targetMember.userId,
          referrerMemberId: newReferrer.userId,
          createdFromRequestId: null,
          lockedAt: now,
        });
      }

      store.recordAuditLog({
        adminUserId: req.adminAuth!.userId,
        action: 'REFERRAL_CORRECTED',
        entityType: 'ReferralRelationship',
        entityId: targetMember.userId,
        oldValues: { referrerMemberId: prevReferrerId },
        newValues: {
          referrerMemberId: newReferrer.userId,
          referrerMemberCode: newReferrer.memberCode,
        },
        reason: parsed.data.reason,
        ipAddress: req.ip ?? null,
      });

      store.save();

      res.status(200).json({
        status: 'corrected',
        referredMemberCode: targetMember.memberCode,
        referrerMemberCode: newReferrer.memberCode,
        message: `Referral parent for ${targetMember.memberCode} updated to ${newReferrer.memberCode} and logged in audit history.`,
      });
    },
  );

  /**
   * GET /chit/api/v1/admin/commissions
   */
  router.get(
    '/commissions',
    requireAdminAuth(store, env, 'commissions.manage'),
    (req: Request, res: Response) => {
      const filter = typeof req.query.filter === 'string' ? req.query.filter.toUpperCase() : 'ALL';

      const commissions = store.data.commissionLedger
        .filter((c) => {
          if (filter === 'ELIGIBLE') return c.cutoffEligible && c.commissionPaise > 0;
          if (filter === 'INELIGIBLE') return !c.cutoffEligible;
          if (filter === 'ON_HOLD') return c.adjustmentStatus === 'ON_HOLD_PENDING_POLICY';
          return true;
        })
        .sort((a, b) => Date.parse(b.calculatedAt) - Date.parse(a.calculatedAt))
        .map((c) => mapCommissionRow(store, c));

      const adjustments = store.data.leaderAdjustments.map((a) => mapLeaderAdjustment(store, a));

      const totalCommissionPaise = store.data.commissionLedger.reduce(
        (acc, c) => acc + c.commissionPaise,
        0,
      );
      const totalHeldSurplusPaise = store.data.leaderAdjustments.reduce(
        (acc, a) => acc + a.surplusHeldPaise,
        0,
      );

      res.status(200).json({
        commissions,
        adjustments,
        policy,
        summary: {
          totalEntries: store.data.commissionLedger.length,
          totalCommissionPaise,
          totalHeldSurplusPaise,
        },
      });
    },
  );

  return router;
}
