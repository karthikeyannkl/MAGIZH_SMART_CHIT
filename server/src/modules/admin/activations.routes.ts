import { Router, type Request, type Response } from 'express';
import {
  adminReviewDecisionSchema,
  type AdminActivationRequestItem,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type { ChitStore } from '../../store/chitStore.js';
import { requireAdminAuth } from '../../middleware/auth.js';
import { generateRecordId } from '../../security/tokens.js';
import { applyPendingCarryForwardToNewEnrollment } from '../referrals/commissionEngine.js';
import type { EmailService } from '../../services/emailService.js';

export function createAdminActivationsRouter(
  store: ChitStore,
  env: AppEnv,
  emailService?: EmailService,
): Router {
  const router = Router();

  router.use(requireAdminAuth(store, env, 'activations.review'));

  /**
   * GET /chit/api/v1/admin/activation-requests
   */
  router.get('/activation-requests', (req: Request, res: Response) => {
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';

    const items: AdminActivationRequestItem[] = store.data.activationRequests
      .filter((r) => statusFilter === 'ALL' || r.status === statusFilter)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((r) => {
        const user = store.data.users.find((u) => u.id === r.memberId);
        const profile = store.data.memberProfiles.find((m) => m.userId === r.memberId);
        const referrerProfile = r.submittedReferralCode
          ? store.data.memberProfiles.find(
              (m) => m.referralCode.toUpperCase() === r.submittedReferralCode?.toUpperCase(),
            )
          : undefined;

        return {
          id: r.id,
          status: r.status,
          createdAt: r.createdAt,
          reviewedAt: r.reviewedAt,
          adminNote: r.adminNote,
          applicant: {
            userId: r.memberId,
            memberCode: profile?.memberCode ?? 'UNKNOWN',
            fullName: profile?.fullName ?? 'Unknown Applicant',
            mobile: user?.mobile ?? '',
            email: user?.email ?? '',
            townCity: profile?.townCity ?? '',
            accountStatus: user?.status ?? 'PENDING',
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
            resolvedReferrerName: referrerProfile?.fullName ?? null,
            resolvedReferrerMemberCode: referrerProfile?.memberCode ?? null,
          },
        };
      });

    res.status(200).json({ requests: items, count: items.length });
  });

  /**
   * POST /chit/api/v1/admin/activation-requests/:id/approve
   * Activates member account (if pending), creates plan enrollment, locks permanent referral,
   * and writes an immutable AdminAuditLog entry.
   */
  router.post('/activation-requests/:id/approve', async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const parsed = adminReviewDecisionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid admin note.' });
      return;
    }

    const request = store.data.activationRequests.find((r) => r.id === id);
    if (!request) {
      res.status(404).json({ error: 'REQUEST_NOT_FOUND', message: 'Activation request not found.' });
      return;
    }

    if (request.status !== 'PENDING') {
      res.status(409).json({
        error: 'REQUEST_ALREADY_REVIEWED',
        message: `This request has already been marked as ${request.status}.`,
      });
      return;
    }

    const user = store.data.users.find((u) => u.id === request.memberId);
    const profile = store.data.memberProfiles.find((m) => m.userId === request.memberId);
    if (!user || !profile) {
      res.status(404).json({ error: 'APPLICANT_NOT_FOUND', message: 'Applicant record not found.' });
      return;
    }

    const now = new Date().toISOString();
    const prevAccountStatus = user.status;
    user.status = 'ACTIVE';
    user.updatedAt = now;

    const enrollmentCode = store.allocateNextEnrollmentCode(request.planCode);
    const enrollmentId = generateRecordId('enr');
    const newEnrollment = {
      id: enrollmentId,
      memberId: user.id,
      planId: request.planId,
      planSlug: request.planSlug,
      planCode: request.planCode,
      planName: request.planName,
      planVersionNumber: request.planVersionNumber,
      durationMonths: request.durationMonths,
      enrollmentCode,
      status: 'ACTIVE' as const,
      activatedAt: now,
      activatedByAdminId: req.adminAuth!.userId,
    };
    store.data.enrollments.push(newEnrollment);

    // Verify any pending MAGIZH SHOPPING external identity mapping for this approved member
    for (const ext of store.data.externalIdentities) {
      if (ext.userId === user.id && ext.linkStatus === 'PENDING_APPROVAL') {
        ext.linkStatus = 'VERIFIED';
      }
    }

    // Automatically apply any pending carried-forward commission credits to this newly active plan
    applyPendingCarryForwardToNewEnrollment(store, newEnrollment);

    // Lock permanent referral relationship if provided and not self-referral
    let linkedReferrerMemberCode: string | null = null;
    if (request.submittedReferralCode) {
      const alreadyLinked = store.data.referralRelationships.find(
        (rel) => rel.referredMemberId === user.id,
      );
      if (!alreadyLinked) {
        const referrer = store.data.memberProfiles.find(
          (m) =>
            m.referralCode.toUpperCase() === request.submittedReferralCode?.toUpperCase() &&
            m.userId !== user.id,
        );
        if (referrer) {
          store.data.referralRelationships.push({
            id: generateRecordId('ref'),
            referredMemberId: user.id,
            referrerMemberId: referrer.userId,
            createdFromRequestId: request.id,
            lockedAt: now,
          });
          linkedReferrerMemberCode = referrer.memberCode;
        }
      }
    }

    request.status = 'APPROVED';
    request.adminNote = parsed.data.adminNote ?? null;
    request.reviewedByAdminId = req.adminAuth!.userId;
    request.reviewedAt = now;

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'ACTIVATION_REQUEST_APPROVED',
      entityType: 'PlanActivationRequest',
      entityId: request.id,
      oldValues: { requestStatus: 'PENDING', accountStatus: prevAccountStatus },
      newValues: {
        requestStatus: 'APPROVED',
        accountStatus: 'ACTIVE',
        enrollmentCode,
        linkedReferrerMemberCode,
      },
      reason: parsed.data.adminNote ?? 'Approved by Admin',
      ipAddress: req.ip ?? null,
    });

    store.addNotification({
      userId: user.id,
      category: 'ACTIVATION',
      title: 'Chit Plan Activated',
      body: `Your plan "${request.planName}" (${enrollmentCode}) is now active. Welcome to MAGIZH SMART CHIT.`,
    });

    await store.commit();

    if (emailService) {
      void emailService.sendActivationDecisionEmail({
        to: user.email,
        fullName: profile.fullName,
        memberCode: profile.memberCode,
        planName: request.planName,
        approved: true,
      });
    }

    res.status(200).json({
      status: 'APPROVED',
      requestId: request.id,
      enrollmentId,
      enrollmentCode,
      memberCode: profile.memberCode,
      linkedReferrerMemberCode,
    });
  });

  /**
   * POST /chit/api/v1/admin/activation-requests/:id/reject
   */
  router.post('/activation-requests/:id/reject', async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const parsed = adminReviewDecisionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid admin note.' });
      return;
    }

    const request = store.data.activationRequests.find((r) => r.id === id);
    if (!request) {
      res.status(404).json({ error: 'REQUEST_NOT_FOUND', message: 'Activation request not found.' });
      return;
    }

    if (request.status !== 'PENDING') {
      res.status(409).json({
        error: 'REQUEST_ALREADY_REVIEWED',
        message: `This request has already been marked as ${request.status}.`,
      });
      return;
    }

    const user = store.data.users.find((u) => u.id === request.memberId);
    const now = new Date().toISOString();
    const prevAccountStatus = user?.status ?? 'PENDING';

    // Only reject the member account if they were PENDING and have zero existing active plans
    const hasExistingEnrollments = store.data.enrollments.some(
      (e) => e.memberId === request.memberId && e.status === 'ACTIVE',
    );
    if (user && user.status === 'PENDING' && !hasExistingEnrollments) {
      user.status = 'REJECTED';
      user.updatedAt = now;
    }

    request.status = 'REJECTED';
    request.adminNote = parsed.data.adminNote ?? null;
    request.reviewedByAdminId = req.adminAuth!.userId;
    request.reviewedAt = now;

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'ACTIVATION_REQUEST_REJECTED',
      entityType: 'PlanActivationRequest',
      entityId: request.id,
      oldValues: { requestStatus: 'PENDING', accountStatus: prevAccountStatus },
      newValues: { requestStatus: 'REJECTED', accountStatus: user?.status ?? prevAccountStatus },
      reason: parsed.data.adminNote ?? 'Rejected by Admin',
      ipAddress: req.ip ?? null,
    });

    await store.commit();

    if (emailService && user) {
      const profile = store.data.memberProfiles.find((m) => m.userId === user.id);
      void emailService.sendActivationDecisionEmail({
        to: user.email,
        fullName: profile?.fullName ?? 'Applicant',
        memberCode: profile?.memberCode ?? '',
        planName: request.planName,
        approved: false,
        adminNote: parsed.data.adminNote ?? null,
      });
    }

    res.status(200).json({
      status: 'REJECTED',
      requestId: request.id,
      accountStatus: user?.status ?? prevAccountStatus,
    });
  });

  return router;
}
