import { Router, type Request, type Response } from 'express';
import {
  adminChangePasswordSchema,
  adminLoginSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  memberLoginSchema,
  publicActivationRegistrationSchema,
  resetPasswordSchema,
  type AuthenticatedAdminView,
  type AuthenticatedMemberView,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type { ChitStore } from '../../store/chitStore.js';
import { getPublishedPlanFromStore } from '../public/publicPlanCatalog.js';
import { hashPassword, verifyPassword } from '../../security/password.js';
import { generateOpaqueToken, generateRecordId, hashOpaqueToken } from '../../security/tokens.js';
import { requireAdminAuth, requireMemberAuth } from '../../middleware/auth.js';
import type { EmailService } from '../../services/emailService.js';

function cookieOptions(env: AppEnv, maxAgeMs: number) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.NODE_ENV === 'staging' || env.COOKIE_SAME_SITE === 'none',
    sameSite: env.COOKIE_SAME_SITE,
    path: `${env.APP_BASE_PATH.replace(/\/$/, '')}/api/v1`,
    maxAge: maxAgeMs,
  };
}

function buildMemberView(store: ChitStore, userId: string): AuthenticatedMemberView | null {
  const user = store.data.users.find((u) => u.id === userId && u.userType === 'MEMBER');
  const profile = store.data.memberProfiles.find((m) => m.userId === userId);
  if (!user || !profile) return null;

  const enrollments = store.data.enrollments
    .filter((e) => e.memberId === userId)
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
    }));

  const pendingRequests = store.data.activationRequests
    .filter((r) => r.memberId === userId && r.status === 'PENDING')
    .map((r) => ({
      id: r.id,
      planId: r.planId,
      planSlug: r.planSlug,
      planName: r.planName,
      status: r.status,
      createdAt: r.createdAt,
    }));

  const externalIdentity = store.data.externalIdentities.find(
    (ext) => ext.userId === userId && ext.provider === 'MAGIZH_SHOPPING' && ext.linkStatus !== 'REVOKED',
  );

  return {
    userId: user.id,
    memberCode: profile.memberCode,
    externalShoppingMemberId: externalIdentity?.externalMemberId ?? null,
    referralCode: profile.referralCode,
    fullName: profile.fullName,
    mobile: user.mobile,
    email: user.email,
    townCity: profile.townCity,
    status: user.status,
    portalScope: 'MEMBER',
    enrollments,
    pendingRequests,
  };
}

export function createPublicActivationRouter(
  store: ChitStore,
  emailService?: EmailService,
): Router {
  const router = Router();

  /**
   * POST /chit/api/v1/public/activation-requests
   * Public user requests plan activation + member registration (no prior login required).
   * Account remains in PENDING status until Admin approval.
   */
  router.post('/activation-requests', async (req: Request, res: Response) => {
    const parsed = publicActivationRegistrationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please correct the highlighted registration fields.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const input = parsed.data;
    const plan = getPublishedPlanFromStore(store.data.plans, input.planSlug);
    if (!plan) {
      res.status(404).json({
        error: 'PLAN_NOT_FOUND',
        message: 'The selected chit plan is not currently published.',
      });
      return;
    }

    // Prevent duplicate user accounts (existing members must log in to add another plan)
    const existingMobile = store.data.users.find((u) => u.mobile === input.mobile);
    if (existingMobile) {
      res.status(409).json({
        error: 'DUPLICATE_MOBILE',
        message:
          'An account with this mobile number already exists. Approved members can log in to request additional chit plans under the same account.',
        fieldErrors: { mobile: ['This mobile number is already registered.'] },
      });
      return;
    }

    const existingEmail = store.data.users.find(
      (u) => u.email.toLowerCase() === input.email.toLowerCase(),
    );
    if (existingEmail) {
      res.status(409).json({
        error: 'DUPLICATE_EMAIL',
        message: 'An account with this email address already exists.',
        fieldErrors: { email: ['This email address is already registered.'] },
      });
      return;
    }

    // Prevent duplicate or conflicting external MAGIZH SHOPPING Member ID mappings
    if (input.externalShoppingMemberId) {
      const existingExt = store.data.externalIdentities.find(
        (ext) =>
          ext.provider === 'MAGIZH_SHOPPING' &&
          ext.externalMemberId.toUpperCase() === input.externalShoppingMemberId &&
          ext.linkStatus !== 'REVOKED',
      );
      if (existingExt) {
        res.status(409).json({
          error: 'DUPLICATE_EXTERNAL_MEMBER_ID',
          message:
            'This MAGIZH SHOPPING Member ID is already mapped to a MAGIZH SMART CHIT account. Please log in to add another plan.',
          fieldErrors: {
            externalShoppingMemberId: ['This MAGIZH SHOPPING Member ID is already linked.'],
          },
        });
        return;
      }
    }

    // Validate optional Referral ID strictly against ACTIVE referring members
    let resolvedReferrerName: string | null = null;
    if (input.referralCode) {
      const referrerProfile = store.data.memberProfiles.find(
        (m) => m.referralCode.toUpperCase() === input.referralCode,
      );
      const referrerUser = referrerProfile
        ? store.data.users.find(
            (u) => u.id === referrerProfile.userId && u.userType === 'MEMBER' && u.status === 'ACTIVE',
          )
        : undefined;

      if (!referrerProfile || !referrerUser) {
        res.status(400).json({
          error: 'INVALID_REFERRAL_CODE',
          message:
            'The entered Referral ID does not match an active MAGIZH SMART CHIT member. Leave Referral ID blank if you were not referred.',
          fieldErrors: { referralCode: ['Invalid or inactive Referral ID.'] },
        });
        return;
      }
      resolvedReferrerName = referrerProfile.fullName;
    }

    const now = new Date().toISOString();
    const userId = generateRecordId('usr_mem');
    const passwordHash = await hashPassword(input.password);
    const { memberCode, referralCode } = store.allocateNextMemberIdentity();

    store.data.users.push({
      id: userId,
      mobile: input.mobile,
      email: input.email.toLowerCase(),
      passwordHash,
      userType: 'MEMBER',
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    });

    store.data.memberProfiles.push({
      userId,
      memberCode,
      fullName: input.fullName,
      townCity: input.townCity,
      referralCode,
      bankAccountHolder: null,
      bankName: null,
      accountNumberMasked: null,
      ifscCode: null,
      upiId: null,
      createdAt: now,
      updatedAt: now,
    });

    const requestId = generateRecordId('req');
    store.data.activationRequests.push({
      id: requestId,
      memberId: userId,
      planId: plan.id,
      planSlug: plan.slug,
      planCode: plan.planCode,
      planName: plan.name,
      planVersionNumber: plan.versionNumber,
      durationMonths: plan.durationMonths,
      submittedReferralCode: input.referralCode ?? null,
      status: 'PENDING',
      adminNote: null,
      reviewedByAdminId: null,
      reviewedAt: null,
      createdAt: now,
    });

    if (input.externalShoppingMemberId) {
      store.data.externalIdentities.push({
        id: generateRecordId('ext'),
        userId,
        provider: 'MAGIZH_SHOPPING',
        externalMemberId: input.externalShoppingMemberId,
        linkStatus: 'PENDING_APPROVAL',
        linkedAt: now,
        revokedAt: null,
      });
    }

    await store.commit();

    if (emailService) {
      void emailService.sendAdminAlert(
        `New Plan Activation Request (${memberCode})`,
        `Applicant ${input.fullName} (${input.mobile}) requested activation for "${plan.name}".`,
      );
    }

    res.status(201).json({
      requestId,
      memberCode,
      externalShoppingMemberId: input.externalShoppingMemberId ?? null,
      accountStatus: 'PENDING',
      requestStatus: 'PENDING',
      planName: plan.name,
      resolvedReferrerName,
      message:
        'Your plan activation request has been submitted and is Pending Admin Approval. You can log in once an Administrator approves your account.',
    });
  });

  return router;
}

export function createAuthRouter(
  store: ChitStore,
  env: AppEnv,
  emailService?: EmailService,
): Router {
  const router = Router();

  // ======================== MEMBER AUTH ========================

  router.post('/member/login', async (req: Request, res: Response) => {
    const parsed = memberLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Enter a valid 10-digit mobile number and password.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { mobile, password } = parsed.data;
    const user = store.data.users.find((u) => u.mobile === mobile && u.userType === 'MEMBER');
    if (!user) {
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid mobile number or password.',
      });
      return;
    }

    const ok = await verifyPassword(user.passwordHash, password);
    if (!ok) {
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid mobile number or password.',
      });
      return;
    }

    if (user.status === 'PENDING') {
      res.status(403).json({
        error: 'ACCOUNT_PENDING_APPROVAL',
        message:
          'Your account is currently Pending Admin Approval. Login will be enabled once your registration is approved.',
      });
      return;
    }

    if (user.status === 'REJECTED') {
      res.status(403).json({
        error: 'ACCOUNT_REJECTED',
        message:
          'Your activation request was not approved. Please contact MAGIZH SMART CHIT support for details.',
      });
      return;
    }

    if (user.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'ACCOUNT_SUSPENDED',
        message: 'Your account is currently inactive. Please contact support.',
      });
      return;
    }

    const rawToken = generateOpaqueToken(32);
    const maxAgeMs = env.MEMBER_SESSION_HOURS * 60 * 60 * 1000;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + maxAgeMs);

    store.data.sessions.push({
      id: generateRecordId('ses_m'),
      userId: user.id,
      portalScope: 'MEMBER',
      tokenHash: hashOpaqueToken(rawToken),
      expiresAt: expiresAt.toISOString(),
      revokedAt: null,
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
      createdAt: now.toISOString(),
    });
    store.save();

    res.cookie(env.MEMBER_COOKIE_NAME, rawToken, cookieOptions(env, maxAgeMs));
    const member = buildMemberView(store, user.id);
    res.status(200).json({ member });
  });

  router.get('/member/me', requireMemberAuth(store, env), (req: Request, res: Response) => {
    const member = buildMemberView(store, req.memberAuth!.userId);
    res.status(200).json({ member });
  });

  router.post('/member/logout', (req: Request, res: Response) => {
    const rawToken = req.cookies?.[env.MEMBER_COOKIE_NAME] as string | undefined;
    if (rawToken) {
      const tokenHash = hashOpaqueToken(rawToken);
      const session = store.data.sessions.find(
        (s) => s.tokenHash === tokenHash && s.portalScope === 'MEMBER' && s.revokedAt === null,
      );
      if (session) {
        session.revokedAt = new Date().toISOString();
        store.save();
      }
    }
    res.clearCookie(env.MEMBER_COOKIE_NAME, cookieOptions(env, 0));
    res.status(200).json({ status: 'logged_out' });
  });

  router.post('/member/forgot-password', async (req: Request, res: Response) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Enter your registered mobile number or email address.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const id = parsed.data.identifier.trim().toLowerCase();
    const user = store.data.users.find(
      (u) =>
        u.userType === 'MEMBER' &&
        u.status === 'ACTIVE' &&
        (u.mobile === id || u.email.toLowerCase() === id),
    );

    let devResetToken: string | undefined;
    if (user) {
      const rawToken = generateOpaqueToken(24);
      const now = new Date();
      const expiresAt = new Date(now.getTime() + 30 * 60 * 1000); // 30 min expiry
      store.data.passwordResetTokens.push({
        id: generateRecordId('rst'),
        userId: user.id,
        tokenHash: hashOpaqueToken(rawToken),
        expiresAt: expiresAt.toISOString(),
        usedAt: null,
        createdAt: now.toISOString(),
      });
      await store.commit();
      if (emailService) {
        const profile = store.data.memberProfiles.find((m) => m.userId === user.id);
        void emailService.sendPasswordResetEmail({
          to: user.email,
          fullName: profile?.fullName ?? 'Member',
          rawResetToken: rawToken,
          expiresMinutes: 30,
        });
      }
      if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') {
        devResetToken = rawToken;
      }
    }

    // Generic message prevents account enumeration
    res.status(200).json({
      status: 'ok',
      message:
        'If an active MAGIZH SMART CHIT member account matches the details provided, password reset instructions have been issued.',
      ...(devResetToken ? { devResetToken } : {}),
    });
  });

  router.post('/member/reset-password', async (req: Request, res: Response) => {
    const parsed = resetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please provide a valid reset token and strong matching passwords.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const tokenHash = hashOpaqueToken(parsed.data.token);
    const now = Date.now();
    const record = store.data.passwordResetTokens.find(
      (t) => t.tokenHash === tokenHash && t.usedAt === null && Date.parse(t.expiresAt) > now,
    );

    if (!record) {
      res.status(400).json({
        error: 'INVALID_OR_EXPIRED_TOKEN',
        message: 'This password reset link is invalid or has expired. Please request a new one.',
      });
      return;
    }

    const user = store.data.users.find((u) => u.id === record.userId && u.userType === 'MEMBER');
    if (!user) {
      res.status(400).json({
        error: 'INVALID_OR_EXPIRED_TOKEN',
        message: 'Reset token is no longer valid.',
      });
      return;
    }

    const isoNow = new Date().toISOString();
    user.passwordHash = await hashPassword(parsed.data.newPassword);
    user.updatedAt = isoNow;
    record.usedAt = isoNow;

    // Revoke all existing sessions for security
    for (const s of store.data.sessions) {
      if (s.userId === user.id && s.revokedAt === null) {
        s.revokedAt = isoNow;
      }
    }
    store.save();

    res.status(200).json({
      status: 'password_reset',
      message: 'Your password has been updated securely. Please log in with your new password.',
    });
  });

  router.post(
    '/member/change-password',
    requireMemberAuth(store, env),
    async (req: Request, res: Response) => {
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Please check your current and new password fields.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const user = store.data.users.find((u) => u.id === req.memberAuth!.userId);
      if (!user) {
        res.status(404).json({ error: 'USER_NOT_FOUND', message: 'Member account not found.' });
        return;
      }

      const validCurrent = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
      if (!validCurrent) {
        res.status(400).json({
          error: 'WRONG_CURRENT_PASSWORD',
          message: 'Current password is incorrect.',
          fieldErrors: { currentPassword: ['Current password is incorrect.'] },
        });
        return;
      }

      const isoNow = new Date().toISOString();
      user.passwordHash = await hashPassword(parsed.data.newPassword);
      user.updatedAt = isoNow;

      // Revoke all other sessions except current session
      for (const s of store.data.sessions) {
        if (s.userId === user.id && s.id !== req.memberAuth!.sessionId && s.revokedAt === null) {
          s.revokedAt = isoNow;
        }
      }
      store.save();

      res.status(200).json({
        status: 'password_changed',
        message: 'Your password has been updated and other active sessions were signed out.',
      });
    },
  );

  // ======================== ADMIN AUTH (COMPLETELY SEPARATE) ========================

  router.post('/admin/login', async (req: Request, res: Response) => {
    const parsed = adminLoginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Enter a valid administrator email and password.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { email, password } = parsed.data;
    const user = store.data.users.find(
      (u) => u.email.toLowerCase() === email.toLowerCase() && u.userType === 'ADMIN',
    );
    const adminProfile = user
      ? store.data.adminUsers.find((a) => a.userId === user.id)
      : undefined;

    if (!user || !adminProfile || user.status !== 'ACTIVE') {
      res.status(401).json({
        error: 'INVALID_ADMIN_CREDENTIALS',
        message: 'Invalid administrator credentials.',
      });
      return;
    }

    const ok = await verifyPassword(user.passwordHash, password);
    if (!ok) {
      res.status(401).json({
        error: 'INVALID_ADMIN_CREDENTIALS',
        message: 'Invalid administrator credentials.',
      });
      return;
    }

    const rawToken = generateOpaqueToken(32);
    const maxAgeMs = env.ADMIN_SESSION_HOURS * 60 * 60 * 1000;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + maxAgeMs);

    store.data.sessions.push({
      id: generateRecordId('ses_a'),
      userId: user.id,
      portalScope: 'ADMIN',
      tokenHash: hashOpaqueToken(rawToken),
      expiresAt: expiresAt.toISOString(),
      revokedAt: null,
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
      createdAt: now.toISOString(),
    });
    store.recordAuditLog({
      adminUserId: user.id,
      action: 'ADMIN_LOGIN_SUCCESS',
      entityType: 'AdminSession',
      entityId: user.id,
      oldValues: null,
      newValues: { roleName: adminProfile.roleName },
      reason: 'Administrator authenticated via /auth/admin/login.',
      ipAddress: req.ip ?? null,
    });
    store.save();

    res.cookie(env.ADMIN_COOKIE_NAME, rawToken, cookieOptions(env, maxAgeMs));
    const adminView: AuthenticatedAdminView = {
      userId: user.id,
      fullName: adminProfile.fullName,
      email: user.email,
      roleName: adminProfile.roleName,
      permissions: adminProfile.permissions,
      portalScope: 'ADMIN',
    };
    res.status(200).json({ admin: adminView });
  });

  router.get('/admin/me', requireAdminAuth(store, env), (req: Request, res: Response) => {
    const user = store.data.users.find((u) => u.id === req.adminAuth!.userId)!;
    const adminView: AuthenticatedAdminView = {
      userId: req.adminAuth!.userId,
      fullName: req.adminAuth!.fullName,
      email: user.email,
      roleName: req.adminAuth!.roleName,
      permissions: req.adminAuth!.permissions,
      portalScope: 'ADMIN',
    };
    res.status(200).json({ admin: adminView });
  });

  router.post(
    '/admin/change-password',
    requireAdminAuth(store, env),
    async (req: Request, res: Response) => {
      const parsed = adminChangePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Please provide your current password and a strong 12+ character new password.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const user = store.data.users.find(
        (u) => u.id === req.adminAuth!.userId && u.userType === 'ADMIN',
      );
      if (!user) {
        res.status(404).json({ error: 'ADMIN_NOT_FOUND', message: 'Administrator account not found.' });
        return;
      }

      const validCurrent = await verifyPassword(user.passwordHash, parsed.data.currentPassword);
      if (!validCurrent) {
        res.status(400).json({
          error: 'WRONG_CURRENT_PASSWORD',
          message: 'Current administrator password is incorrect.',
          fieldErrors: { currentPassword: ['Current administrator password is incorrect.'] },
        });
        return;
      }

      const isoNow = new Date().toISOString();
      user.passwordHash = await hashPassword(parsed.data.newPassword);
      user.updatedAt = isoNow;

      let revokedOtherSessions = 0;
      for (const s of store.data.sessions) {
        if (
          s.userId === user.id &&
          s.portalScope === 'ADMIN' &&
          s.id !== req.adminAuth!.sessionId &&
          s.revokedAt === null
        ) {
          s.revokedAt = isoNow;
          revokedOtherSessions++;
        }
      }

      store.recordAuditLog({
        adminUserId: user.id,
        action: 'ADMIN_PASSWORD_CHANGED',
        entityType: 'AdminUser',
        entityId: user.id,
        oldValues: null,
        newValues: { revokedOtherSessions },
        reason: 'Administrator rotated account password and revoked other active sessions.',
        ipAddress: req.ip ?? null,
      });
      store.save();

      res.status(200).json({
        status: 'admin_password_changed',
        revokedOtherSessions,
        message: 'Administrator password updated securely. Other active sessions have been signed out.',
      });
    },
  );

  router.post(
    '/admin/revoke-all-sessions',
    requireAdminAuth(store, env),
    (req: Request, res: Response) => {
      const isoNow = new Date().toISOString();
      let revokedCount = 0;

      for (const s of store.data.sessions) {
        if (
          s.userId === req.adminAuth!.userId &&
          s.portalScope === 'ADMIN' &&
          s.revokedAt === null
        ) {
          s.revokedAt = isoNow;
          revokedCount++;
        }
      }

      store.recordAuditLog({
        adminUserId: req.adminAuth!.userId,
        action: 'ADMIN_SESSIONS_REVOKED',
        entityType: 'AdminSession',
        entityId: req.adminAuth!.userId,
        oldValues: null,
        newValues: { revokedCount },
        reason: 'Administrator revoked all active Admin Portal sessions.',
        ipAddress: req.ip ?? null,
      });
      store.save();

      res.clearCookie(env.ADMIN_COOKIE_NAME, cookieOptions(env, 0));
      res.status(200).json({
        status: 'sessions_revoked',
        revokedCount,
        message: `Revoked ${revokedCount} active administrator session(s). Please sign in again.`,
      });
    },
  );

  router.post('/admin/logout', (req: Request, res: Response) => {
    const rawToken = req.cookies?.[env.ADMIN_COOKIE_NAME] as string | undefined;
    if (rawToken) {
      const tokenHash = hashOpaqueToken(rawToken);
      const session = store.data.sessions.find(
        (s) => s.tokenHash === tokenHash && s.portalScope === 'ADMIN' && s.revokedAt === null,
      );
      if (session) {
        session.revokedAt = new Date().toISOString();
        store.recordAuditLog({
          adminUserId: session.userId,
          action: 'ADMIN_LOGOUT',
          entityType: 'AdminSession',
          entityId: session.id,
          oldValues: null,
          newValues: { revokedAt: session.revokedAt },
          reason: 'Administrator signed out.',
          ipAddress: req.ip ?? null,
        });
        store.save();
      }
    }
    res.clearCookie(env.ADMIN_COOKIE_NAME, cookieOptions(env, 0));
    res.status(200).json({ status: 'logged_out' });
  });

  return router;
}
