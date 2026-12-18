import { Router, type NextFunction, type Request, type Response } from 'express';
import type { PrismaClient } from '@prisma/client';
import multer from 'multer';
import { persistPaymentApprovalAcid } from '../../db/prismaPersistence.js';
import {
  adminApprovePaymentSchema,
  adminRejectPaymentSchema,
  memberPaymentSubmissionSchema,
  rupeesToPaise,
  type AdminPaymentSubmissionView,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type { ChitStore } from '../../store/chitStore.js';
import { requireAdminAuth, requireMemberAuth } from '../../middleware/auth.js';
import {
  detectAllowedProofMagicBytes,
  MAX_PROOF_BYTES,
  type ProofStorage,
} from '../../storage/proofStorage.js';
import {
  buildEffectiveSchedulesForEnrollment,
} from '../public/publicPlanCatalog.js';
import {
  getEnrollmentAllocatedMonth,
  getLeaderAdjustmentForEnrollmentMonth,
  processCommissionForApprovedPayment,
} from '../referrals/commissionEngine.js';
import type { EmailService } from '../../services/emailService.js';
import { DEFAULT_COMMISSION_POLICY } from '../../config/commissionPolicy.js';
import { generateRecordId } from '../../security/tokens.js';
import type { CommissionPolicySnapshot } from '@magizh/shared';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PROOF_BYTES,
    files: 1,
  },
});

function handleProofUploadMiddleware(req: Request, res: Response, next: NextFunction): void {
  upload.single('proof')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({
        error: 'FILE_TOO_LARGE',
        message: 'Payment screenshot must be 5 MB or smaller.',
      });
      return;
    }
    res.status(400).json({
      error: 'UPLOAD_ERROR',
      message: 'Unable to read uploaded payment screenshot.',
    });
  });
}

export function createMemberPaymentsRouter(
  store: ChitStore,
  proofStorage: ProofStorage,
  env: AppEnv,
  emailService?: EmailService,
): Router {
  const router = Router();
  router.use(requireMemberAuth(store, env));

  /**
   * GET /chit/api/v1/member/payments/upi-context/:enrollmentId
   * Returns configured UPI ID for the plan so Member can launch UPI manually.
   */
  router.get('/payments/upi-context/:enrollmentId', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const rawId = req.params.enrollmentId;
    const enrollmentId = Array.isArray(rawId) ? rawId[0] : rawId;

    const enrollment = store.data.enrollments.find(
      (e) => e.id === enrollmentId && e.memberId === memberId && e.status === 'ACTIVE',
    );
    if (!enrollment) {
      res.status(404).json({
        error: 'ENROLLMENT_NOT_FOUND',
        message: 'Active chit plan enrollment not found on your account.',
      });
      return;
    }

    const plan = store.data.plans.find((p) => p.id === enrollment.planId);
    const upiId = plan?.upiId ?? store.data.settings.defaultUpiId;
    const allocatedMonth = getEnrollmentAllocatedMonth(store, enrollment.id);
    const effectiveSchedules = buildEffectiveSchedulesForEnrollment({
      plans: store.data.plans,
      planId: enrollment.planId,
      planVersionNumber: enrollment.planVersionNumber,
      memberAllocatedMonth: allocatedMonth,
    });
    const paidMonths = new Set(
      store.data.paymentLedger
        .filter((l) => l.enrollmentId === enrollment.id)
        .map((l) => l.installmentMonth),
    );
    const nextRow =
      effectiveSchedules.find((s) => !paidMonths.has(s.monthNumber)) ??
      effectiveSchedules[effectiveSchedules.length - 1];
    const targetMonth = nextRow?.monthNumber ?? 1;
    const originalInstallmentPaise = nextRow?.installmentPaise ?? 0;
    const adj = getLeaderAdjustmentForEnrollmentMonth(store, enrollment.id, targetMonth);
    const commissionDeductionPaise = adj?.commissionDeductionPaise ?? 0;
    const netAmountDuePaise = Math.max(0, originalInstallmentPaise - commissionDeductionPaise);

    res.status(200).json({
      upiContext: {
        enrollmentId: enrollment.id,
        enrollmentCode: enrollment.enrollmentCode,
        planName: enrollment.planName,
        upiId,
        payeeName: store.data.settings.organizationName,
        targetMonth,
        originalInstallmentPaise,
        commissionDeductionPaise,
        netAmountDuePaise,
      },
    });
  });

  /**
   * POST /chit/api/v1/member/payments/submissions
   * Multipart upload: screenshot file (`proof`) + enrollmentId + installmentMonth + amountRupees + utrNumber + idempotencyKey.
   * NEVER credits payment_ledger directly; saves as PENDING for Admin verification.
   */
  router.post(
    '/payments/submissions',
    handleProofUploadMiddleware,
    async (req: Request, res: Response) => {
      const memberId = req.memberAuth!.userId;
      const parsed = memberPaymentSubmissionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'VALIDATION_ERROR',
          message: 'Please correct the highlighted payment submission fields.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const input = parsed.data;

      // Idempotency guard: replay returns existing record without creating duplicates
      const existingByKey = store.data.paymentSubmissions.find(
        (s) => s.idempotencyKey === input.idempotencyKey && s.memberId === memberId,
      );
      if (existingByKey) {
        res.status(200).json({
          submission: existingByKey,
          idempotentReplay: true,
          message: 'This payment submission was already recorded and is awaiting verification.',
        });
        return;
      }

      // Verify ownership & active status of enrollment
      const enrollment = store.data.enrollments.find(
        (e) => e.id === input.enrollmentId && e.memberId === memberId && e.status === 'ACTIVE',
      );
      if (!enrollment) {
        res.status(404).json({
          error: 'ENROLLMENT_NOT_FOUND',
          message: 'Selected active chit plan enrollment was not found on your account.',
        });
        return;
      }

      if (input.installmentMonth > enrollment.durationMonths) {
        res.status(400).json({
          error: 'INVALID_MONTH',
          message: `Installment month must be between 1 and ${enrollment.durationMonths}.`,
        });
        return;
      }

      // Require actual uploaded screenshot file + strict magic-byte check
      if (!req.file || !req.file.buffer) {
        res.status(400).json({
          error: 'PROOF_REQUIRED',
          message: 'Please upload your actual UPI payment screenshot (PNG, JPG, WebP, or PDF).',
        });
        return;
      }

      const validatedFile = detectAllowedProofMagicBytes(req.file.buffer);
      if (!validatedFile) {
        res.status(400).json({
          error: 'INVALID_PROOF_FILE',
          message: 'Uploaded file is not a valid PNG, JPEG, WebP image, or PDF document.',
        });
        return;
      }

      // Prevent reusing a UTR that is already PENDING or APPROVED
      const duplicateUtr = store.data.paymentSubmissions.find(
        (s) =>
          s.utrNumber.toUpperCase() === input.utrNumber.toUpperCase() &&
          (s.status === 'PENDING' || s.status === 'APPROVED'),
      );
      if (duplicateUtr) {
        res.status(409).json({
          error: 'DUPLICATE_UTR',
          message: `UTR reference "${input.utrNumber}" has already been submitted. Each transfer must have a unique UTR.`,
          fieldErrors: { utrNumber: ['This UTR reference has already been used.'] },
        });
        return;
      }

      const storageKey = proofStorage.saveProof(req.file.buffer, validatedFile.extension);
      const submissionId = generateRecordId('pay');
      const now = new Date().toISOString();

      const submission = {
        id: submissionId,
        enrollmentId: enrollment.id,
        memberId,
        planName: enrollment.planName,
        installmentMonth: input.installmentMonth,
        submittedAmountPaise: rupeesToPaise(input.amountRupees),
        utrNumber: input.utrNumber,
        proofStorageKey: storageKey,
        proofMimeType: validatedFile.mimeType,
        submittedAt: now,
        status: 'PENDING' as const,
        approvedAmountPaise: null,
        adminRemarks: null,
        reviewedByAdminId: null,
        reviewedAt: null,
        idempotencyKey: input.idempotencyKey,
      };

      store.data.paymentSubmissions.push(submission);
      await store.commit();
      if (emailService) {
        void emailService.sendAdminAlert(
          `New Payment Proof Pending Review (UTR ${submission.utrNumber})`,
          `Plan: ${submission.planName}, Month ${submission.installmentMonth}, Amount: ₹${(submission.submittedAmountPaise / 100).toLocaleString('en-IN')}.`,
        );
      }

      res.status(201).json({
        submission: {
          id: submission.id,
          enrollmentId: submission.enrollmentId,
          planName: submission.planName,
          paymentMonth: submission.installmentMonth,
          submittedAmountPaise: submission.submittedAmountPaise,
          utrNumber: submission.utrNumber,
          submittedAt: submission.submittedAt,
          status: submission.status,
          approvedAmountPaise: null,
          adminRemarks: null,
        },
        message:
          'Payment screenshot and UTR submitted successfully. Status: Pending Admin Verification (ledger updates only after Admin approval).',
      });
    },
  );

  /**
   * GET /chit/api/v1/member/payments/:id/proof
   * Streams member's OWN payment proof privately. Cross-member requests return 404.
   */
  router.get('/payments/:id/proof', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    const submission = store.data.paymentSubmissions.find(
      (s) => s.id === id && s.memberId === memberId,
    );
    if (!submission) {
      res.status(404).json({ error: 'PROOF_NOT_FOUND', message: 'Payment proof not found.' });
      return;
    }

    const bytes = proofStorage.readProof(submission.proofStorageKey);
    if (!bytes) {
      res.status(404).json({ error: 'PROOF_MISSING', message: 'Payment proof file unavailable.' });
      return;
    }

    res.setHeader('Content-Type', submission.proofMimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).send(bytes);
  });

  return router;
}

export function createAdminPaymentsRouter(
  store: ChitStore,
  proofStorage: ProofStorage,
  env: AppEnv,
  commissionPolicy: CommissionPolicySnapshot = DEFAULT_COMMISSION_POLICY,
  prisma?: PrismaClient,
  emailService?: EmailService,
): Router {
  const router = Router();
  router.use(requireAdminAuth(store, env, 'payments.verify'));

  /**
   * GET /chit/api/v1/admin/payments/submissions
   */
  router.get('/payments/submissions', (req: Request, res: Response) => {
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const submissions: AdminPaymentSubmissionView[] = store.data.paymentSubmissions
      .filter((s) => statusFilter === 'ALL' || s.status === statusFilter)
      .map((s) => {
        const user = store.data.users.find((u) => u.id === s.memberId);
        const profile = store.data.memberProfiles.find((m) => m.userId === s.memberId);
        const enrollment = store.data.enrollments.find((e) => e.id === s.enrollmentId);
        const effectiveSchedules = enrollment
          ? buildEffectiveSchedulesForEnrollment({
              plans: store.data.plans,
              planId: enrollment.planId,
              planVersionNumber: enrollment.planVersionNumber,
              memberAllocatedMonth: getEnrollmentAllocatedMonth(store, enrollment.id),
            })
          : [];
        const scheduleRow = effectiveSchedules.find(
          (r) => r.monthNumber === s.installmentMonth,
        );

        return {
          id: s.id,
          enrollmentId: s.enrollmentId,
          enrollmentCode: enrollment?.enrollmentCode ?? 'UNKNOWN',
          memberId: s.memberId,
          memberCode: profile?.memberCode ?? 'UNKNOWN',
          memberName: profile?.fullName ?? 'Member',
          memberMobile: user?.mobile ?? '',
          planId: enrollment?.planId ?? '',
          planName: s.planName,
          installmentMonth: s.installmentMonth,
          scheduledInstallmentPaise: scheduleRow?.installmentPaise ?? 0,
          submittedAmountPaise: s.submittedAmountPaise,
          utrNumber: s.utrNumber,
          proofMimeType: s.proofMimeType,
          submittedAt: s.submittedAt,
          status: s.status,
          approvedAmountPaise: s.approvedAmountPaise,
          adminRemarks: s.adminRemarks,
          reviewedAt: s.reviewedAt,
        };
      })
      .filter((item) => {
        if (!search) return true;
        const hay =
          `${item.utrNumber} ${item.memberCode} ${item.memberName} ${item.planName} ${item.enrollmentCode}`.toLowerCase();
        return hay.includes(search);
      })
      .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));

    res.status(200).json({ submissions, count: submissions.length });
  });

  /**
   * GET /chit/api/v1/admin/payments/:id/proof
   * Streams private payment screenshot strictly to authenticated Admin with payments.verify permission.
   */
  router.get('/payments/:id/proof', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;

    const submission = store.data.paymentSubmissions.find((s) => s.id === id);
    if (!submission) {
      res.status(404).json({ error: 'PROOF_NOT_FOUND', message: 'Payment submission not found.' });
      return;
    }

    const bytes = proofStorage.readProof(submission.proofStorageKey);
    if (!bytes) {
      res.status(404).json({ error: 'PROOF_MISSING', message: 'Payment proof file unavailable.' });
      return;
    }

    res.setHeader('Content-Type', submission.proofMimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).send(bytes);
  });

  /**
   * POST /chit/api/v1/admin/payments/:id/approve
   * Atomic, idempotent Admin payment verification:
   * 1. Guards submission status + unique payment_ledger constraint
   * 2. Marks submission APPROVED
   * 3. Appends immutable payment_ledger record (exact integer paise)
   * 4. Records immutable AdminAuditLog + notifies Member
   * Duplicate approvals NEVER create a second ledger row.
   */
  router.post('/payments/:id/approve', async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const parsed = adminApprovePaymentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid approval payload.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const submission = store.data.paymentSubmissions.find((s) => s.id === id);
    if (!submission) {
      res.status(404).json({ error: 'SUBMISSION_NOT_FOUND', message: 'Payment submission not found.' });
      return;
    }

    if (submission.status === 'REJECTED') {
      res.status(409).json({
        error: 'PAYMENT_ALREADY_REJECTED',
        message: 'A rejected payment submission cannot be approved.',
      });
      return;
    }

    // Strict Idempotency: if already approved, return existing ledger entry without duplicating!
    const existingLedger = store.data.paymentLedger.find(
      (l) => l.paymentSubmissionId === submission.id,
    );
    if (submission.status === 'APPROVED' && existingLedger) {
      res.status(200).json({
        status: 'APPROVED',
        idempotentReplay: true,
        ledgerEntry: existingLedger,
        message: 'Payment was already approved; existing immutable ledger record returned.',
      });
      return;
    }

    const enrollment = store.data.enrollments.find((e) => e.id === submission.enrollmentId);
    if (!enrollment) {
      res.status(404).json({ error: 'ENROLLMENT_NOT_FOUND', message: 'Associated enrollment not found.' });
      return;
    }

    const approvedAmountPaise =
      parsed.data.approvedAmountRupees !== undefined
        ? rupeesToPaise(parsed.data.approvedAmountRupees)
        : submission.submittedAmountPaise;
    const now = new Date().toISOString();
    const ledgerIdempotencyKey =
      parsed.data.idempotencyKey ?? `ledger_approve_${submission.id}`;

    // Double guard on ledger idempotencyKey
    const duplicateKeyLedger = store.data.paymentLedger.find(
      (l) => l.idempotencyKey === ledgerIdempotencyKey,
    );
    if (duplicateKeyLedger) {
      res.status(200).json({
        status: 'APPROVED',
        idempotentReplay: true,
        ledgerEntry: duplicateKeyLedger,
        message: 'Duplicate approval request ignored safely.',
      });
      return;
    }

    submission.status = 'APPROVED';
    submission.approvedAmountPaise = approvedAmountPaise;
    submission.adminRemarks = parsed.data.adminRemarks ?? null;
    submission.reviewedByAdminId = req.adminAuth!.userId;
    submission.reviewedAt = now;

    const ledgerEntry = {
      id: generateRecordId('led'),
      paymentSubmissionId: submission.id,
      enrollmentId: enrollment.id,
      memberId: submission.memberId,
      planId: enrollment.planId,
      installmentMonth: submission.installmentMonth,
      amountPaise: approvedAmountPaise,
      idempotencyKey: ledgerIdempotencyKey,
      approvedByAdminId: req.adminAuth!.userId,
      approvedAt: now,
    };
    store.data.paymentLedger.push(ledgerEntry);

    // Trigger atomic, idempotent Referral Commission & Leader Deduction inside the same approval flow
    const commissionOutcome = processCommissionForApprovedPayment(
      store,
      ledgerEntry,
      submission,
      commissionPolicy,
    );

    const auditLog = store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'PAYMENT_APPROVED',
      entityType: 'PaymentSubmission',
      entityId: submission.id,
      oldValues: { status: 'PENDING', approvedAmountPaise: null },
      newValues: {
        status: 'APPROVED',
        approvedAmountPaise,
        utrNumber: submission.utrNumber,
        ledgerId: ledgerEntry.id,
        enrollmentCode: enrollment.enrollmentCode,
        installmentMonth: submission.installmentMonth,
        commissionId: commissionOutcome.commissionRecord?.id ?? null,
        commissionPaise: commissionOutcome.commissionRecord?.commissionPaise ?? 0,
      },
      reason: parsed.data.adminRemarks ?? 'Verified screenshot & UTR',
      ipAddress: req.ip ?? null,
    });

    const notification = store.addNotification({
      userId: submission.memberId,
      category: 'PAYMENT',
      title: 'Payment Verified & Credited',
      body: `Your Month ${submission.installmentMonth} payment (UTR ${submission.utrNumber}) for ${submission.planName} has been approved and credited to your ledger.`,
    });

    if (prisma) {
      try {
        await persistPaymentApprovalAcid(prisma, {
          submission,
          ledgerEntry,
          commissionRecord: commissionOutcome.commissionRecord,
          leaderAdjustment: commissionOutcome.leaderAdjustment,
          touchedAdjustments: commissionOutcome.touchedAdjustments,
          newAllocations: commissionOutcome.newAllocations,
          auditLog,
          notification,
        });
      } catch (err) {
        // Roll back in-memory state cleanly if PostgreSQL Serializable transaction fails
        submission.status = 'PENDING';
        submission.approvedAmountPaise = null;
        submission.adminRemarks = null;
        submission.reviewedByAdminId = null;
        submission.reviewedAt = null;
        store.data.paymentLedger = store.data.paymentLedger.filter((l) => l.id !== ledgerEntry.id);
        if (commissionOutcome.commissionRecord) {
          store.data.commissionLedger = store.data.commissionLedger.filter(
            (c) => c.id !== commissionOutcome.commissionRecord!.id,
          );
        }
        if (commissionOutcome.newAllocations.length > 0) {
          const rollbackAllocIds = new Set(commissionOutcome.newAllocations.map((a) => a.id));
          store.data.commissionAllocations = store.data.commissionAllocations.filter(
            (a) => !rollbackAllocIds.has(a.id),
          );
        }
        store.data.auditLogs = store.data.auditLogs.filter((a) => a.id !== auditLog.id);
        store.data.notifications = store.data.notifications.filter((n) => n.id !== notification.id);
        res.status(500).json({
          error: 'PAYMENT_TRANSACTION_FAILED',
          message:
            env.NODE_ENV === 'production'
              ? 'Payment approval transaction could not be committed.'
              : err instanceof Error
                ? err.message
                : 'Database transaction failed.',
        });
        return;
      }
    } else {
      await store.commit();
    }

    if (emailService) {
      const payingUser = store.data.users.find((u) => u.id === submission.memberId);
      const payingProfile = store.data.memberProfiles.find((m) => m.userId === submission.memberId);
      if (payingUser && payingProfile) {
        void emailService.sendPaymentDecisionEmail({
          to: payingUser.email,
          fullName: payingProfile.fullName,
          planName: submission.planName,
          installmentMonth: submission.installmentMonth,
          utrNumber: submission.utrNumber,
          approved: true,
          approvedAmountPaise,
        });
      }
      if (commissionOutcome.commissionRecord && commissionOutcome.commissionRecord.commissionPaise > 0) {
        const refUser = store.data.users.find(
          (u) => u.id === commissionOutcome.commissionRecord!.referringMemberId,
        );
        const refProfile = store.data.memberProfiles.find(
          (m) => m.userId === commissionOutcome.commissionRecord!.referringMemberId,
        );
        if (refUser && refProfile) {
          const appliedNow = commissionOutcome.newAllocations.reduce(
            (acc, a) => acc + a.appliedPaise,
            0,
          );
          void emailService.sendCommissionCreditedEmail({
            to: refUser.email,
            fullName: refProfile.fullName,
            commissionPaise: commissionOutcome.commissionRecord.commissionPaise,
            appliedDeductionPaise: appliedNow,
            carriedForwardBalancePaise: commissionOutcome.carriedForwardBalancePaise,
          });
        }
      }
    }

    res.status(200).json({
      status: 'APPROVED',
      idempotentReplay: false,
      ledgerEntry,
      commissionRecord: commissionOutcome.commissionRecord,
      leaderAdjustment: commissionOutcome.leaderAdjustment,
      touchedAdjustments: commissionOutcome.touchedAdjustments,
      carriedForwardBalancePaise: commissionOutcome.carriedForwardBalancePaise,
      message: `Payment ${submission.utrNumber} approved and immutable ledger entry (${ledgerEntry.id}) created.`,
    });
  });

  /**
   * POST /chit/api/v1/admin/payments/:id/reject
   * Rejects a pending payment with mandatory remarks. Creates ZERO ledger or commission entries.
   */
  router.post('/payments/:id/reject', async (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const parsed = adminRejectPaymentSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Provide clear rejection remarks (at least 3 characters).',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const submission = store.data.paymentSubmissions.find((s) => s.id === id);
    if (!submission) {
      res.status(404).json({ error: 'SUBMISSION_NOT_FOUND', message: 'Payment submission not found.' });
      return;
    }

    if (submission.status !== 'PENDING') {
      res.status(409).json({
        error: 'PAYMENT_ALREADY_REVIEWED',
        message: `This payment submission has already been marked as ${submission.status}.`,
      });
      return;
    }

    const now = new Date().toISOString();
    submission.status = 'REJECTED';
    submission.approvedAmountPaise = null;
    submission.adminRemarks = parsed.data.adminRemarks;
    submission.reviewedByAdminId = req.adminAuth!.userId;
    submission.reviewedAt = now;

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'PAYMENT_REJECTED',
      entityType: 'PaymentSubmission',
      entityId: submission.id,
      oldValues: { status: 'PENDING' },
      newValues: { status: 'REJECTED', utrNumber: submission.utrNumber },
      reason: parsed.data.adminRemarks,
      ipAddress: req.ip ?? null,
    });

    store.addNotification({
      userId: submission.memberId,
      category: 'PAYMENT',
      title: 'Payment Proof Rejected',
      body: `Your Month ${submission.installmentMonth} submission (UTR ${submission.utrNumber}) was rejected: ${parsed.data.adminRemarks}`,
    });

    await store.commit();

    if (emailService) {
      const payingUser = store.data.users.find((u) => u.id === submission.memberId);
      const payingProfile = store.data.memberProfiles.find((m) => m.userId === submission.memberId);
      if (payingUser && payingProfile) {
        void emailService.sendPaymentDecisionEmail({
          to: payingUser.email,
          fullName: payingProfile.fullName,
          planName: submission.planName,
          installmentMonth: submission.installmentMonth,
          utrNumber: submission.utrNumber,
          approved: false,
          adminRemarks: parsed.data.adminRemarks,
        });
      }
    }

    res.status(200).json({
      status: 'REJECTED',
      submissionId: submission.id,
      message: 'Payment submission rejected. Zero ledger or commission records were created.',
    });
  });

  return router;
}
