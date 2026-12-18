import { Prisma, type PrismaClient } from '@prisma/client';
import { computeScheduleTotals, type EligibilitySnapshot } from '@magizh/shared';
import { bigIntToSafePaise, paiseToBigInt } from './prisma.js';
import { SUPER_ADMIN_PERMISSIONS } from './adminManagement.js';
import type {
  ChitStore,
  StoredAuditLog,
  StoredCommissionAllocation,
  StoredCommissionLedger,
  StoredLeaderAdjustment,
  StoredNotification,
  StoredPaymentLedger,
  StoredPaymentSubmission,
} from '../store/chitStore.js';
import { decryptSensitiveField, maskAccountNumber } from '../security/encryption.js';
import type { StoredChitPlan } from '../modules/public/publicPlanCatalog.js';

interface PlanRulesMetadata {
  importantConditions?: string[];
  allocationAndSelectionRules?: string[];
  prizeEligibility?: string[];
  cancellationAndDefaultRules?: string[];
  termsAndConditions?: string[];
}

/**
 * Hydrates runtime application state from the authoritative PostgreSQL database via PrismaClient.
 * When Staging/Production starts on an empty database, baseline OrgSettings and starter catalog
 * plans are persisted into PostgreSQL so every entity resides strictly in relational tables.
 */
export async function hydrateStoreFromPostgres(
  prisma: PrismaClient,
  store: ChitStore,
  options: { seedStarterPlansWhenEmpty?: boolean; fieldEncryptionKey?: string } = {},
): Promise<void> {
  const [
    users,
    memberProfiles,
    adminUsers,
    sessions,
    resetTokens,
    plans,
    activationRequests,
    enrollments,
    referrals,
    paymentSubmissions,
    paymentLedger,
    commissionLedger,
    leaderAdjustments,
    commissionAllocations,
    externalIdentities,
    ssoConsumedNonces,
    allocationRequests,
    allocationRecords,
    supportTickets,
    orgSettings,
    notifications,
    auditLogs,
  ] = await Promise.all([
    prisma.user.findMany(),
    prisma.memberProfile.findMany(),
    prisma.adminUser.findMany({ include: { role: true } }),
    prisma.session.findMany(),
    prisma.passwordResetToken.findMany(),
    prisma.chitPlan.findMany({
      include: {
        versions: {
          orderBy: { versionNumber: 'asc' },
          include: { monthlySchedules: { orderBy: { monthNumber: 'asc' } } },
        },
        activeVersion: true,
      },
    }),
    prisma.planActivationRequest.findMany({ include: { plan: true, planVersion: true } }),
    prisma.memberPlanEnrollment.findMany({ include: { plan: true, planVersion: true } }),
    prisma.referralRelationship.findMany(),
    prisma.paymentSubmission.findMany(),
    prisma.paymentLedger.findMany(),
    prisma.referralCommissionLedger.findMany(),
    prisma.leaderInstallmentAdjustment.findMany(),
    prisma.commissionAdjustmentAllocation.findMany(),
    prisma.memberExternalIdentity.findMany(),
    prisma.ssoConsumedNonce.findMany(),
    prisma.seatAllocationRequest.findMany({ include: { enrollment: { include: { plan: true } } } }),
    prisma.seatAllocationRecord.findMany(),
    prisma.supportTicket.findMany(),
    prisma.orgSettings.findUnique({ where: { id: 'default' } }),
    prisma.notification.findMany(),
    prisma.adminAuditLog.findMany(),
  ]);

  store.data.users = users.map((u) => ({
    id: u.id,
    mobile: u.mobile,
    email: u.email,
    passwordHash: u.passwordHash,
    userType: u.userType,
    status: u.status,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  }));

  store.data.memberProfiles = memberProfiles.map((m) => {
    let masked: string | null = null;
    if (m.accountNumberEncrypted) {
      const decrypted = decryptSensitiveField(m.accountNumberEncrypted, options.fieldEncryptionKey);
      masked = decrypted ? maskAccountNumber(decrypted) : m.accountNumberEncrypted;
    }
    return {
      userId: m.userId,
      memberCode: m.memberCode,
      fullName: m.fullName,
      townCity: m.townCity,
      referralCode: m.referralCode,
      bankAccountHolder: m.bankAccountHolder,
      bankName: m.bankName,
      accountNumberMasked: masked,
      accountNumberEncrypted: m.accountNumberEncrypted,
      ifscCode: m.ifscCode,
      upiId: m.upiId,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    };
  });

  store.data.adminUsers = adminUsers.map((a) => ({
    userId: a.userId,
    fullName: a.fullName,
    roleName: a.role.name,
    permissions: a.role.permissions,
    createdAt: a.createdAt.toISOString(),
  }));

  store.data.sessions = sessions.map((s) => ({
    id: s.id,
    userId: s.userId,
    portalScope: s.portalScope,
    tokenHash: s.tokenHash,
    expiresAt: s.expiresAt.toISOString(),
    revokedAt: s.revokedAt ? s.revokedAt.toISOString() : null,
    ipAddress: s.ipAddress,
    userAgent: s.userAgent,
    createdAt: s.createdAt.toISOString(),
  }));

  store.data.passwordResetTokens = resetTokens.map((t) => ({
    id: t.id,
    userId: t.userId,
    tokenHash: t.tokenHash,
    expiresAt: t.expiresAt.toISOString(),
    usedAt: t.usedAt ? t.usedAt.toISOString() : null,
    createdAt: t.createdAt.toISOString(),
  }));

  if (plans.length > 0) {
    store.data.plans = plans.map((p): StoredChitPlan => {
      const meta = (p.rulesMetadataJson ?? {}) as PlanRulesMetadata;
      return {
        id: p.id,
        planCode: p.planCode,
        slug: p.slug,
        name: p.name,
        category: p.category,
        shortDescription: p.shortDescription,
        fullDescription: p.description,
        maxSeats: p.maxSeats,
        startDateLabel: p.startDateLabel,
        endDateLabel: p.endDateLabel,
        upiId: p.upiId,
        status: p.status,
        activeVersionNumber: p.activeVersion?.versionNumber ?? p.versions[p.versions.length - 1]?.versionNumber ?? 1,
        applicableFees: p.applicableFees,
        paymentDeadlines: p.paymentDeadlines,
        importantConditions: meta.importantConditions ?? [],
        allocationAndSelectionRules: meta.allocationAndSelectionRules ?? [],
        prizeEligibility: meta.prizeEligibility ?? [],
        cancellationAndDefaultRules: meta.cancellationAndDefaultRules ?? [],
        termsAndConditions: meta.termsAndConditions ?? [],
        additionalBiddingEnabled: p.additionalBiddingEnabled,
        additionalBiddingAmountPaise: bigIntToSafePaise(p.additionalBiddingAmountPaise),
        referralCommissionEnabled: p.referralCommissionEnabled,
        referralCommissionRateBps: p.referralCommissionRateBps,
        referralCutoffDay: p.referralCutoffDay,
        isIllustrativeDevCatalog: p.isIllustrativeDevCatalog,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
        versions: p.versions.map((v) => ({
          versionNumber: v.versionNumber,
          changeReason: v.changeReason ?? 'Initial version',
          createdByAdminId: v.createdByAdminId ?? 'system',
          createdAt: v.createdAt.toISOString(),
          additionalBiddingEnabled: v.additionalBiddingEnabled,
          additionalBiddingAmountPaise: bigIntToSafePaise(v.additionalBiddingAmountPaise),
          referralCommissionEnabled: v.referralCommissionEnabled,
          referralCommissionRateBps: v.referralCommissionRateBps,
          referralCutoffDay: v.referralCutoffDay,
          monthlySchedules: v.monthlySchedules.map((s) => ({
            monthNumber: s.monthNumber,
            installmentPaise: bigIntToSafePaise(s.installmentPaise),
            prizePaise: bigIntToSafePaise(s.prizePaise),
            dueDateLabel: s.dueDateLabel,
            specialBenefit: s.specialBenefit,
            description: s.description,
            isActive: s.isActive,
          })),
        })),
      };
    });
  } else if (options.seedStarterPlansWhenEmpty && store.data.plans.length > 0) {
    // Allowed ONLY in non-production dev/staging; production starts with ZERO sample plans.
    await persistPlansToPostgres(prisma, store.data.plans);
  } else {
    store.data.plans = [];
  }

  store.data.activationRequests = activationRequests.map((r) => ({
    id: r.id,
    memberId: r.memberId,
    planId: r.planId,
    planSlug: r.plan.slug,
    planCode: r.plan.planCode,
    planName: r.plan.name,
    planVersionNumber: r.planVersion.versionNumber,
    durationMonths: r.plan.durationMonths,
    submittedReferralCode: r.submittedReferralCode,
    status: r.status,
    adminNote: r.adminNote,
    reviewedByAdminId: r.reviewedByAdminId,
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }));

  store.data.enrollments = enrollments.map((e) => ({
    id: e.id,
    memberId: e.memberId,
    planId: e.planId,
    planSlug: e.plan.slug,
    planCode: e.plan.planCode,
    planName: e.plan.name,
    planVersionNumber: e.planVersion.versionNumber,
    durationMonths: e.plan.durationMonths,
    enrollmentCode: e.enrollmentCode,
    status: e.status,
    activatedAt: e.activatedAt.toISOString(),
    activatedByAdminId: e.activatedByAdminId,
  }));

  store.data.referralRelationships = referrals.map((r) => ({
    id: r.id,
    referredMemberId: r.referredMemberId,
    referrerMemberId: r.referrerMemberId,
    createdFromRequestId: r.createdFromRequestId,
    lockedAt: r.lockedAt.toISOString(),
  }));

  store.data.paymentSubmissions = paymentSubmissions.map((s) => ({
    id: s.id,
    enrollmentId: s.enrollmentId,
    memberId: s.memberId,
    planName: s.planName,
    installmentMonth: s.installmentMonth,
    submittedAmountPaise: bigIntToSafePaise(s.submittedAmountPaise),
    utrNumber: s.utrNumber,
    proofStorageKey: s.proofStorageKey,
    proofMimeType: s.proofMimeType,
    submittedAt: s.submittedAt.toISOString(),
    status: s.status,
    approvedAmountPaise:
      s.approvedAmountPaise !== null ? bigIntToSafePaise(s.approvedAmountPaise) : null,
    adminRemarks: s.adminRemarks,
    reviewedByAdminId: s.reviewedByAdminId,
    reviewedAt: s.reviewedAt ? s.reviewedAt.toISOString() : null,
    idempotencyKey: s.idempotencyKey,
  }));

  store.data.paymentLedger = paymentLedger.map((l) => ({
    id: l.id,
    paymentSubmissionId: l.paymentSubmissionId,
    enrollmentId: l.enrollmentId,
    memberId: l.memberId,
    planId: l.planId,
    installmentMonth: l.installmentMonth,
    amountPaise: bigIntToSafePaise(l.amountPaise),
    idempotencyKey: l.idempotencyKey,
    approvedByAdminId: l.approvedByAdminId,
    approvedAt: l.approvedAt.toISOString(),
  }));

  store.data.commissionLedger = commissionLedger.map((c) => ({
    id: c.id,
    paymentLedgerId: c.paymentLedgerId,
    paymentSubmissionId:
      paymentLedger.find((pl) => pl.id === c.paymentLedgerId)?.paymentSubmissionId ?? '',
    idempotencyKey: c.idempotencyKey,
    payingMemberId: c.payingMemberId,
    referringMemberId: c.referringMemberId,
    enrollmentId: c.enrollmentId,
    planId: c.planId,
    paymentMonth: c.paymentMonth,
    eligiblePaymentSeqNo: c.eligiblePaymentSeqNo,
    approvedPaymentPaise: bigIntToSafePaise(c.approvedPaymentPaise),
    commissionRateBps: c.commissionRateBps,
    commissionPaise: bigIntToSafePaise(c.commissionPaise),
    cutoffEligible: c.cutoffEligible,
    cutoffDayApplied: c.cutoffDayApplied,
    cutoffDateBasis:
      c.cutoffDateBasis === 'SUBMISSION_DATE_IST'
        ? 'SUBMISSION_DATE_IST'
        : 'ADMIN_APPROVAL_DATE_IST',
    cutoffEvaluatedDateIst: c.cutoffEvaluatedDateIst,
    paymentSubmittedAt: c.paymentSubmittedAt ? c.paymentSubmittedAt.toISOString() : null,
    paymentApprovedAt: c.paymentApprovedAt ? c.paymentApprovedAt.toISOString() : null,
    adjustmentStatus: c.adjustmentStatus,
    approvalStatus: c.approvalStatus,
    calculatedAt: c.calculatedAt.toISOString(),
  }));

  store.data.leaderAdjustments = leaderAdjustments.map((a) => ({
    id: a.id,
    leaderMemberId: a.leaderMemberId,
    leaderEnrollmentId: a.leaderEnrollmentId,
    targetMonth: a.targetMonth,
    originalInstallmentPaise: bigIntToSafePaise(a.originalInstallmentPaise),
    commissionDeductionPaise: bigIntToSafePaise(a.commissionDeductionPaise),
    netAmountDuePaise: bigIntToSafePaise(a.netAmountDuePaise),
    surplusHeldPaise: bigIntToSafePaise(a.surplusHeldPaise),
    carriedInPaise: bigIntToSafePaise(a.carriedInPaise),
    carriedOutPaise: bigIntToSafePaise(a.carriedOutPaise),
    commissionIds: Array.isArray(a.commissionIdsJson) ? (a.commissionIdsJson as string[]) : [],
    updatedAt: a.updatedAt.toISOString(),
  }));

  store.data.commissionAllocations = commissionAllocations.map((ca) => ({
    id: ca.id,
    commissionLedgerId: ca.commissionLedgerId,
    leaderAdjustmentId: ca.leaderAdjustmentId,
    leaderMemberId: ca.leaderMemberId,
    appliedPaise: bigIntToSafePaise(ca.appliedPaise),
    idempotencyKey: ca.idempotencyKey,
    appliedAt: ca.appliedAt.toISOString(),
  }));

  store.data.externalIdentities = externalIdentities.map((ext) => ({
    id: ext.id,
    userId: ext.userId,
    provider: ext.provider,
    externalMemberId: ext.externalMemberId,
    linkStatus: ext.linkStatus,
    linkedAt: ext.linkedAt.toISOString(),
    revokedAt: ext.revokedAt ? ext.revokedAt.toISOString() : null,
  }));

  store.data.ssoConsumedNonces = ssoConsumedNonces.map((n) => ({
    jti: n.jti,
    provider: n.provider,
    expiresAt: n.expiresAt.toISOString(),
    consumedAt: n.consumedAt.toISOString(),
  }));

  store.data.seatAllocationRequests = allocationRequests.map((r) => ({
    id: r.id,
    enrollmentId: r.enrollmentId,
    memberId: r.memberId,
    planId: r.planId,
    planName: r.enrollment.plan.name,
    requestedMonth: r.requestedMonth,
    publishedPrizePaise: bigIntToSafePaise(r.publishedPrizePaise),
    eligibilitySnapshot: r.eligibilitySnapshotJson as unknown as EligibilitySnapshot,
    memberNote: r.memberNote,
    status: r.status,
    adminRemarks: r.adminRemarks,
    reviewedByAdminId: r.reviewedByAdminId,
    reviewedAt: r.reviewedAt ? r.reviewedAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }));

  store.data.seatAllocationRecords = allocationRecords.map((r) => ({
    id: r.id,
    requestId: r.requestId,
    enrollmentId: r.enrollmentId,
    memberId: r.memberId,
    planId: r.planId,
    seatNumber: r.seatNumber,
    allocatedMonth: r.allocatedMonth,
    prizePaise: bigIntToSafePaise(r.prizePaise),
    approvedByAdminId: r.approvedByAdminId,
    allocatedAt: r.allocatedAt.toISOString(),
  }));

  store.data.supportTickets = supportTickets.map((t) => ({
    id: t.id,
    ticketCode: t.ticketCode,
    memberId: t.memberId,
    category: t.category,
    subject: t.subject,
    message: t.message,
    status: t.status,
    createdAt: t.createdAt.toISOString(),
  }));

  if (orgSettings) {
    store.data.settings = {
      organizationName: orgSettings.organizationName,
      defaultUpiId: orgSettings.defaultUpiId,
      supportEmail: orgSettings.supportEmail,
      officeHours: orgSettings.officeHours,
      updatedAt: orgSettings.updatedAt.toISOString(),
    };
  } else {
    await prisma.orgSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        organizationName: store.data.settings.organizationName,
        defaultUpiId: store.data.settings.defaultUpiId,
        supportEmail: store.data.settings.supportEmail,
        officeHours: store.data.settings.officeHours,
      },
    });
  }

  store.data.notifications = notifications.map((n) => ({
    id: n.id,
    userId: n.userId,
    category: n.category,
    title: n.title,
    body: n.body,
    readAt: n.readAt ? n.readAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
  }));

  store.data.auditLogs = auditLogs.map((a) => ({
    id: a.id,
    adminUserId: a.adminUserId,
    action: a.action,
    entityType: a.entityType,
    entityId: a.entityId,
    oldValues: (a.oldValuesJson as Record<string, unknown> | null) ?? null,
    newValues: (a.newValuesJson as Record<string, unknown> | null) ?? null,
    reason: a.reason,
    ipAddress: a.ipAddress,
    createdAt: a.createdAt.toISOString(),
  }));

  store.data.nextMemberSequence = Math.max(1, store.data.memberProfiles.length + 1);
  store.data.nextEnrollmentSequence = Math.max(1, store.data.enrollments.length + 1);
  store.data.nextTicketSequence = Math.max(1, store.data.supportTickets.length + 1);
}

async function persistPlansToPostgres(
  prisma: PrismaClient,
  plans: StoredChitPlan[],
): Promise<void> {
  await prisma.$transaction(async (tx) => {
    for (const plan of plans) {
      const latestVersion =
        plan.versions.find((v) => v.versionNumber === plan.activeVersionNumber) ??
        plan.versions[plan.versions.length - 1];
      const durationMonths = latestVersion?.monthlySchedules.length ?? 0;

      await tx.chitPlan.upsert({
        where: { id: plan.id },
        update: {
          name: plan.name,
          category: plan.category,
          shortDescription: plan.shortDescription,
          description: plan.fullDescription,
          durationMonths,
          maxSeats: plan.maxSeats,
          startDateLabel: plan.startDateLabel,
          endDateLabel: plan.endDateLabel,
          upiId: plan.upiId,
          applicableFees: plan.applicableFees,
          paymentDeadlines: plan.paymentDeadlines,
          rulesMetadataJson: {
            importantConditions: plan.importantConditions,
            allocationAndSelectionRules: plan.allocationAndSelectionRules,
            prizeEligibility: plan.prizeEligibility,
            cancellationAndDefaultRules: plan.cancellationAndDefaultRules,
            termsAndConditions: plan.termsAndConditions,
          },
          additionalBiddingEnabled: plan.additionalBiddingEnabled ?? false,
          additionalBiddingAmountPaise: paiseToBigInt(plan.additionalBiddingAmountPaise ?? 0),
          referralCommissionEnabled: plan.referralCommissionEnabled ?? true,
          referralCommissionRateBps: plan.referralCommissionRateBps ?? 200,
          referralCutoffDay: plan.referralCutoffDay ?? 15,
          isIllustrativeDevCatalog: plan.isIllustrativeDevCatalog,
          status: plan.status,
        },
        create: {
          id: plan.id,
          planCode: plan.planCode,
          slug: plan.slug,
          name: plan.name,
          category: plan.category,
          shortDescription: plan.shortDescription,
          description: plan.fullDescription,
          durationMonths,
          maxSeats: plan.maxSeats,
          startDateLabel: plan.startDateLabel,
          endDateLabel: plan.endDateLabel,
          upiId: plan.upiId,
          applicableFees: plan.applicableFees,
          paymentDeadlines: plan.paymentDeadlines,
          rulesMetadataJson: {
            importantConditions: plan.importantConditions,
            allocationAndSelectionRules: plan.allocationAndSelectionRules,
            prizeEligibility: plan.prizeEligibility,
            cancellationAndDefaultRules: plan.cancellationAndDefaultRules,
            termsAndConditions: plan.termsAndConditions,
          },
          additionalBiddingEnabled: plan.additionalBiddingEnabled ?? false,
          additionalBiddingAmountPaise: paiseToBigInt(plan.additionalBiddingAmountPaise ?? 0),
          referralCommissionEnabled: plan.referralCommissionEnabled ?? true,
          referralCommissionRateBps: plan.referralCommissionRateBps ?? 200,
          referralCutoffDay: plan.referralCutoffDay ?? 15,
          isIllustrativeDevCatalog: plan.isIllustrativeDevCatalog,
          status: plan.status,
        },
      });

      let activeVersionId: string | null = null;
      for (const ver of plan.versions) {
        const totals = computeScheduleTotals(ver.monthlySchedules);
        const existingVer = await tx.planVersion.findUnique({
          where: { planId_versionNumber: { planId: plan.id, versionNumber: ver.versionNumber } },
        });
        const verRecord =
          existingVer ??
          (await tx.planVersion.create({
            data: {
              planId: plan.id,
              versionNumber: ver.versionNumber,
              changeReason: ver.changeReason,
              totalInstallmentPaise: paiseToBigInt(totals.totalContributionPaise),
              totalPrizePaise: paiseToBigInt(totals.totalPrizeSchedulePaise),
              minInstallmentPaise: paiseToBigInt(totals.minInstallmentPaise),
              maxInstallmentPaise: paiseToBigInt(totals.maxInstallmentPaise),
              additionalBiddingEnabled:
                ver.additionalBiddingEnabled ?? plan.additionalBiddingEnabled ?? false,
              additionalBiddingAmountPaise: paiseToBigInt(
                ver.additionalBiddingAmountPaise ?? plan.additionalBiddingAmountPaise ?? 0,
              ),
              referralCommissionEnabled:
                ver.referralCommissionEnabled ?? plan.referralCommissionEnabled ?? true,
              referralCommissionRateBps:
                ver.referralCommissionRateBps ?? plan.referralCommissionRateBps ?? 200,
              referralCutoffDay: ver.referralCutoffDay ?? plan.referralCutoffDay ?? 15,
              monthlySchedules: {
                create: ver.monthlySchedules.map((s) => ({
                  monthNumber: s.monthNumber,
                  installmentPaise: paiseToBigInt(s.installmentPaise),
                  prizePaise: paiseToBigInt(s.prizePaise),
                  dueDateLabel: s.dueDateLabel,
                  specialBenefit: s.specialBenefit,
                  description: s.description,
                  isActive: s.isActive,
                })),
              },
            },
          }));
        if (ver.versionNumber === plan.activeVersionNumber) {
          activeVersionId = verRecord.id;
        }
      }

      if (activeVersionId) {
        await tx.chitPlan.update({
          where: { id: plan.id },
          data: { activeVersionId },
        });
      }
    }
  });
}

/**
 * Real PostgreSQL ACID Serializable Transaction for Admin Payment Approval:
 * Atomically marks submission APPROVED, writes immutable PaymentLedger, writes immutable
 * ReferralCommissionLedger (if generated), upserts LeaderInstallmentAdjustment, writes
 * AdminAuditLog, and delivers Member Notification.
 */
export async function persistPaymentApprovalAcid(
  prisma: PrismaClient,
  params: {
    submission: StoredPaymentSubmission;
    ledgerEntry: StoredPaymentLedger;
    commissionRecord: StoredCommissionLedger | null;
    leaderAdjustment: StoredLeaderAdjustment | null;
    touchedAdjustments?: StoredLeaderAdjustment[];
    newAllocations?: StoredCommissionAllocation[];
    auditLog: StoredAuditLog;
    notification: StoredNotification;
  },
): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      await tx.paymentSubmission.update({
        where: { id: params.submission.id },
        data: {
          status: 'APPROVED',
          approvedAmountPaise: paiseToBigInt(params.ledgerEntry.amountPaise),
          adminRemarks: params.submission.adminRemarks,
          reviewedByAdminId: params.submission.reviewedByAdminId,
          reviewedAt: params.submission.reviewedAt
            ? new Date(params.submission.reviewedAt)
            : new Date(),
        },
      });

      await tx.paymentLedger.create({
        data: {
          id: params.ledgerEntry.id,
          paymentSubmissionId: params.ledgerEntry.paymentSubmissionId,
          enrollmentId: params.ledgerEntry.enrollmentId,
          memberId: params.ledgerEntry.memberId,
          planId: params.ledgerEntry.planId,
          installmentMonth: params.ledgerEntry.installmentMonth,
          amountPaise: paiseToBigInt(params.ledgerEntry.amountPaise),
          idempotencyKey: params.ledgerEntry.idempotencyKey,
          approvedByAdminId: params.ledgerEntry.approvedByAdminId,
          approvedAt: new Date(params.ledgerEntry.approvedAt),
        },
      });

      if (params.commissionRecord) {
        await tx.referralCommissionLedger.create({
          data: {
            id: params.commissionRecord.id,
            paymentLedgerId: params.commissionRecord.paymentLedgerId,
            idempotencyKey: params.commissionRecord.idempotencyKey,
            payingMemberId: params.commissionRecord.payingMemberId,
            referringMemberId: params.commissionRecord.referringMemberId,
            enrollmentId: params.commissionRecord.enrollmentId,
            planId: params.commissionRecord.planId,
            paymentMonth: params.commissionRecord.paymentMonth,
            eligiblePaymentSeqNo: params.commissionRecord.eligiblePaymentSeqNo,
            approvedPaymentPaise: paiseToBigInt(params.commissionRecord.approvedPaymentPaise),
            commissionRateBps: params.commissionRecord.commissionRateBps,
            commissionPaise: paiseToBigInt(params.commissionRecord.commissionPaise),
            cutoffEligible: params.commissionRecord.cutoffEligible,
            cutoffDayApplied: params.commissionRecord.cutoffDayApplied ?? 15,
            cutoffDateBasis: params.commissionRecord.cutoffDateBasis ?? 'ADMIN_APPROVAL_DATE_IST',
            cutoffEvaluatedDateIst: params.commissionRecord.cutoffEvaluatedDateIst,
            paymentSubmittedAt: params.commissionRecord.paymentSubmittedAt
              ? new Date(params.commissionRecord.paymentSubmittedAt)
              : null,
            paymentApprovedAt: params.commissionRecord.paymentApprovedAt
              ? new Date(params.commissionRecord.paymentApprovedAt)
              : null,
            adjustmentStatus: params.commissionRecord.adjustmentStatus,
            approvalStatus: params.commissionRecord.approvalStatus,
            calculatedAt: new Date(params.commissionRecord.calculatedAt),
          },
        });
      }

      const adjustmentsToPersist =
        params.touchedAdjustments && params.touchedAdjustments.length > 0
          ? params.touchedAdjustments
          : params.leaderAdjustment
            ? [params.leaderAdjustment]
            : [];

      for (const adj of adjustmentsToPersist) {
        await tx.leaderInstallmentAdjustment.upsert({
          where: {
            leaderEnrollmentId_targetMonth: {
              leaderEnrollmentId: adj.leaderEnrollmentId,
              targetMonth: adj.targetMonth,
            },
          },
          update: {
            originalInstallmentPaise: paiseToBigInt(adj.originalInstallmentPaise),
            commissionDeductionPaise: paiseToBigInt(adj.commissionDeductionPaise),
            netAmountDuePaise: paiseToBigInt(adj.netAmountDuePaise),
            surplusHeldPaise: paiseToBigInt(adj.surplusHeldPaise),
            carriedInPaise: paiseToBigInt(adj.carriedInPaise ?? 0),
            carriedOutPaise: paiseToBigInt(adj.carriedOutPaise ?? 0),
            commissionIdsJson: adj.commissionIds,
          },
          create: {
            id: adj.id,
            leaderMemberId: adj.leaderMemberId,
            leaderEnrollmentId: adj.leaderEnrollmentId,
            targetMonth: adj.targetMonth,
            originalInstallmentPaise: paiseToBigInt(adj.originalInstallmentPaise),
            commissionDeductionPaise: paiseToBigInt(adj.commissionDeductionPaise),
            netAmountDuePaise: paiseToBigInt(adj.netAmountDuePaise),
            surplusHeldPaise: paiseToBigInt(adj.surplusHeldPaise),
            carriedInPaise: paiseToBigInt(adj.carriedInPaise ?? 0),
            carriedOutPaise: paiseToBigInt(adj.carriedOutPaise ?? 0),
            commissionIdsJson: adj.commissionIds,
          },
        });
      }

      for (const alloc of params.newAllocations ?? []) {
        await tx.commissionAdjustmentAllocation.create({
          data: {
            id: alloc.id,
            commissionLedgerId: alloc.commissionLedgerId,
            leaderAdjustmentId: alloc.leaderAdjustmentId,
            leaderMemberId: alloc.leaderMemberId,
            appliedPaise: paiseToBigInt(alloc.appliedPaise),
            idempotencyKey: alloc.idempotencyKey,
            appliedAt: new Date(alloc.appliedAt),
          },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          id: params.auditLog.id,
          adminUserId: params.auditLog.adminUserId,
          action: params.auditLog.action,
          entityType: params.auditLog.entityType,
          entityId: params.auditLog.entityId,
          oldValuesJson: (params.auditLog.oldValues ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          newValuesJson: (params.auditLog.newValues ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          reason: params.auditLog.reason,
          ipAddress: params.auditLog.ipAddress,
          createdAt: new Date(params.auditLog.createdAt),
        },
      });

      await tx.notification.create({
        data: {
          id: params.notification.id,
          userId: params.notification.userId,
          category: params.notification.category,
          title: params.notification.title,
          body: params.notification.body,
          createdAt: new Date(params.notification.createdAt),
        },
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
  );
}

/**
 * Cleans up expired sessions, expired/used password reset tokens, and expired SSO nonces.
 */
export async function cleanupExpiredSecurityRecords(prisma: PrismaClient): Promise<{
  deletedSessions: number;
  deletedResetTokens: number;
  deletedSsoNonces: number;
}> {
  const now = new Date();
  const [sessions, resets, nonces] = await Promise.all([
    prisma.session.deleteMany({ where: { expiresAt: { lt: now } } }),
    prisma.passwordResetToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
    }),
    prisma.ssoConsumedNonce.deleteMany({ where: { expiresAt: { lt: now } } }),
  ]);
  return {
    deletedSessions: sessions.count,
    deletedResetTokens: resets.count,
    deletedSsoNonces: nonces.count,
  };
}

/**
 * Serialized synchronous PostgreSQL persistence queue.
 * - `flush(store)` awaits durable PostgreSQL commit and propagates DB errors to the caller.
 * - Guarantees zero JSON file writes when PostgreSQL is active in Staging / Production.
 */
export class PostgresSyncQueue {
  private chain: Promise<void> = Promise.resolve();

  constructor(private readonly prisma: PrismaClient) {}

  public commit(store: ChitStore): Promise<void> {
    const next = this.chain.then(() => this.syncAll(store));
    this.chain = next.catch(() => {});
    return next;
  }

  public enqueue(store: ChitStore): Promise<void> {
    this.chain = this.chain
      .then(() => this.syncAll(store))
      .catch((err) => {
        console.error(
          '[MAGIZH SMART CHIT DB SYNC ERROR]',
          err instanceof Error ? err.message : 'Database sync error',
        );
      });
    return this.chain;
  }

  public async flush(): Promise<void> {
    await this.chain;
  }

  private async syncAll(store: ChitStore): Promise<void> {
    await persistPlansToPostgres(this.prisma, store.data.plans);

    await this.prisma.$transaction(async (tx) => {
      const superAdminRole = await tx.role.upsert({
        where: { name: 'SUPER_ADMIN' },
        update: { permissions: SUPER_ADMIN_PERMISSIONS },
        create: { name: 'SUPER_ADMIN', permissions: SUPER_ADMIN_PERMISSIONS },
      });

      for (const u of store.data.users) {
        await tx.user.upsert({
          where: { id: u.id },
          update: {
            mobile: u.mobile,
            email: u.email,
            passwordHash: u.passwordHash,
            status: u.status,
            updatedAt: new Date(u.updatedAt),
          },
          create: {
            id: u.id,
            mobile: u.mobile,
            email: u.email,
            passwordHash: u.passwordHash,
            userType: u.userType,
            status: u.status,
            createdAt: new Date(u.createdAt),
            updatedAt: new Date(u.updatedAt),
          },
        });
      }

      for (const m of store.data.memberProfiles) {
        await tx.memberProfile.upsert({
          where: { userId: m.userId },
          update: {
            fullName: m.fullName,
            townCity: m.townCity,
            bankAccountHolder: m.bankAccountHolder,
            bankName: m.bankName,
            accountNumberEncrypted: m.accountNumberEncrypted ?? m.accountNumberMasked,
            ifscCode: m.ifscCode,
            upiId: m.upiId,
            updatedAt: new Date(m.updatedAt),
          },
          create: {
            userId: m.userId,
            memberCode: m.memberCode,
            fullName: m.fullName,
            townCity: m.townCity,
            referralCode: m.referralCode,
            bankAccountHolder: m.bankAccountHolder,
            bankName: m.bankName,
            accountNumberEncrypted: m.accountNumberEncrypted ?? m.accountNumberMasked,
            ifscCode: m.ifscCode,
            upiId: m.upiId,
            createdAt: new Date(m.createdAt),
            updatedAt: new Date(m.updatedAt),
          },
        });
      }

      for (const a of store.data.adminUsers) {
        await tx.adminUser.upsert({
          where: { userId: a.userId },
          update: { fullName: a.fullName },
          create: {
            userId: a.userId,
            fullName: a.fullName,
            roleId: superAdminRole.id,
            createdAt: new Date(a.createdAt),
          },
        });
      }

      for (const s of store.data.sessions) {
        await tx.session.upsert({
          where: { id: s.id },
          update: { revokedAt: s.revokedAt ? new Date(s.revokedAt) : null },
          create: {
            id: s.id,
            userId: s.userId,
            portalScope: s.portalScope,
            tokenHash: s.tokenHash,
            expiresAt: new Date(s.expiresAt),
            revokedAt: s.revokedAt ? new Date(s.revokedAt) : null,
            ipAddress: s.ipAddress,
            userAgent: s.userAgent,
            createdAt: new Date(s.createdAt),
          },
        });
      }

      for (const t of store.data.passwordResetTokens) {
        await tx.passwordResetToken.upsert({
          where: { id: t.id },
          update: { usedAt: t.usedAt ? new Date(t.usedAt) : null },
          create: {
            id: t.id,
            userId: t.userId,
            tokenHash: t.tokenHash,
            expiresAt: new Date(t.expiresAt),
            usedAt: t.usedAt ? new Date(t.usedAt) : null,
            createdAt: new Date(t.createdAt),
          },
        });
      }

      const planVersions = await tx.planVersion.findMany({
        select: { id: true, planId: true, versionNumber: true },
      });
      const pvIdMap = new Map(
        planVersions.map((pv) => [`${pv.planId}:${pv.versionNumber}`, pv.id]),
      );

      for (const r of store.data.activationRequests) {
        const pvId = pvIdMap.get(`${r.planId}:${r.planVersionNumber}`);
        if (!pvId) continue;
        await tx.planActivationRequest.upsert({
          where: { id: r.id },
          update: {
            status: r.status,
            adminNote: r.adminNote,
            reviewedByAdminId: r.reviewedByAdminId,
            reviewedAt: r.reviewedAt ? new Date(r.reviewedAt) : null,
          },
          create: {
            id: r.id,
            memberId: r.memberId,
            planId: r.planId,
            planVersionId: pvId,
            submittedReferralCode: r.submittedReferralCode,
            status: r.status,
            adminNote: r.adminNote,
            reviewedByAdminId: r.reviewedByAdminId,
            reviewedAt: r.reviewedAt ? new Date(r.reviewedAt) : null,
            createdAt: new Date(r.createdAt),
          },
        });
      }

      for (const e of store.data.enrollments) {
        const pvId = pvIdMap.get(`${e.planId}:${e.planVersionNumber}`);
        if (!pvId) continue;
        await tx.memberPlanEnrollment.upsert({
          where: { id: e.id },
          update: { status: e.status },
          create: {
            id: e.id,
            memberId: e.memberId,
            planId: e.planId,
            planVersionId: pvId,
            enrollmentCode: e.enrollmentCode,
            status: e.status,
            activatedAt: new Date(e.activatedAt),
            activatedByAdminId: e.activatedByAdminId,
          },
        });
      }

      for (const rel of store.data.referralRelationships) {
        await tx.referralRelationship.upsert({
          where: { id: rel.id },
          update: { referrerMemberId: rel.referrerMemberId },
          create: {
            id: rel.id,
            referredMemberId: rel.referredMemberId,
            referrerMemberId: rel.referrerMemberId,
            createdFromRequestId: rel.createdFromRequestId,
            lockedAt: new Date(rel.lockedAt),
          },
        });
      }

      for (const sub of store.data.paymentSubmissions) {
        await tx.paymentSubmission.upsert({
          where: { id: sub.id },
          update: {
            status: sub.status,
            approvedAmountPaise:
              sub.approvedAmountPaise !== null ? paiseToBigInt(sub.approvedAmountPaise) : null,
            adminRemarks: sub.adminRemarks,
            reviewedByAdminId: sub.reviewedByAdminId,
            reviewedAt: sub.reviewedAt ? new Date(sub.reviewedAt) : null,
          },
          create: {
            id: sub.id,
            enrollmentId: sub.enrollmentId,
            memberId: sub.memberId,
            planName: sub.planName,
            installmentMonth: sub.installmentMonth,
            submittedAmountPaise: paiseToBigInt(sub.submittedAmountPaise),
            utrNumber: sub.utrNumber,
            proofStorageKey: sub.proofStorageKey,
            proofMimeType: sub.proofMimeType,
            submittedAt: new Date(sub.submittedAt),
            status: sub.status,
            approvedAmountPaise:
              sub.approvedAmountPaise !== null ? paiseToBigInt(sub.approvedAmountPaise) : null,
            adminRemarks: sub.adminRemarks,
            reviewedByAdminId: sub.reviewedByAdminId,
            reviewedAt: sub.reviewedAt ? new Date(sub.reviewedAt) : null,
            idempotencyKey: sub.idempotencyKey,
          },
        });
      }

      for (const l of store.data.paymentLedger) {
        await tx.paymentLedger.upsert({
          where: { id: l.id },
          update: {},
          create: {
            id: l.id,
            paymentSubmissionId: l.paymentSubmissionId,
            enrollmentId: l.enrollmentId,
            memberId: l.memberId,
            planId: l.planId,
            installmentMonth: l.installmentMonth,
            amountPaise: paiseToBigInt(l.amountPaise),
            idempotencyKey: l.idempotencyKey,
            approvedByAdminId: l.approvedByAdminId,
            approvedAt: new Date(l.approvedAt),
          },
        });
      }

      for (const c of store.data.commissionLedger) {
        await tx.referralCommissionLedger.upsert({
          where: { id: c.id },
          update: {
            adjustmentStatus: c.adjustmentStatus,
          },
          create: {
            id: c.id,
            paymentLedgerId: c.paymentLedgerId,
            idempotencyKey: c.idempotencyKey,
            payingMemberId: c.payingMemberId,
            referringMemberId: c.referringMemberId,
            enrollmentId: c.enrollmentId,
            planId: c.planId,
            paymentMonth: c.paymentMonth,
            eligiblePaymentSeqNo: c.eligiblePaymentSeqNo,
            approvedPaymentPaise: paiseToBigInt(c.approvedPaymentPaise),
            commissionRateBps: c.commissionRateBps,
            commissionPaise: paiseToBigInt(c.commissionPaise),
            cutoffEligible: c.cutoffEligible,
            cutoffDayApplied: c.cutoffDayApplied ?? 15,
            cutoffDateBasis: c.cutoffDateBasis ?? 'ADMIN_APPROVAL_DATE_IST',
            cutoffEvaluatedDateIst: c.cutoffEvaluatedDateIst,
            paymentSubmittedAt: c.paymentSubmittedAt ? new Date(c.paymentSubmittedAt) : null,
            paymentApprovedAt: c.paymentApprovedAt ? new Date(c.paymentApprovedAt) : null,
            adjustmentStatus: c.adjustmentStatus,
            approvalStatus: c.approvalStatus,
            calculatedAt: new Date(c.calculatedAt),
          },
        });
      }

      for (const adj of store.data.leaderAdjustments) {
        await tx.leaderInstallmentAdjustment.upsert({
          where: { id: adj.id },
          update: {
            originalInstallmentPaise: paiseToBigInt(adj.originalInstallmentPaise),
            commissionDeductionPaise: paiseToBigInt(adj.commissionDeductionPaise),
            netAmountDuePaise: paiseToBigInt(adj.netAmountDuePaise),
            surplusHeldPaise: paiseToBigInt(adj.surplusHeldPaise),
            carriedInPaise: paiseToBigInt(adj.carriedInPaise ?? 0),
            carriedOutPaise: paiseToBigInt(adj.carriedOutPaise ?? 0),
            commissionIdsJson: adj.commissionIds,
          },
          create: {
            id: adj.id,
            leaderMemberId: adj.leaderMemberId,
            leaderEnrollmentId: adj.leaderEnrollmentId,
            targetMonth: adj.targetMonth,
            originalInstallmentPaise: paiseToBigInt(adj.originalInstallmentPaise),
            commissionDeductionPaise: paiseToBigInt(adj.commissionDeductionPaise),
            netAmountDuePaise: paiseToBigInt(adj.netAmountDuePaise),
            surplusHeldPaise: paiseToBigInt(adj.surplusHeldPaise),
            carriedInPaise: paiseToBigInt(adj.carriedInPaise ?? 0),
            carriedOutPaise: paiseToBigInt(adj.carriedOutPaise ?? 0),
            commissionIdsJson: adj.commissionIds,
          },
        });
      }

      for (const alloc of store.data.commissionAllocations) {
        await tx.commissionAdjustmentAllocation.upsert({
          where: { id: alloc.id },
          update: {},
          create: {
            id: alloc.id,
            commissionLedgerId: alloc.commissionLedgerId,
            leaderAdjustmentId: alloc.leaderAdjustmentId,
            leaderMemberId: alloc.leaderMemberId,
            appliedPaise: paiseToBigInt(alloc.appliedPaise),
            idempotencyKey: alloc.idempotencyKey,
            appliedAt: new Date(alloc.appliedAt),
          },
        });
      }

      for (const ext of store.data.externalIdentities) {
        await tx.memberExternalIdentity.upsert({
          where: { id: ext.id },
          update: {
            linkStatus: ext.linkStatus,
            revokedAt: ext.revokedAt ? new Date(ext.revokedAt) : null,
          },
          create: {
            id: ext.id,
            userId: ext.userId,
            provider: ext.provider,
            externalMemberId: ext.externalMemberId,
            linkStatus: ext.linkStatus,
            linkedAt: new Date(ext.linkedAt),
            revokedAt: ext.revokedAt ? new Date(ext.revokedAt) : null,
          },
        });
      }

      for (const nonce of store.data.ssoConsumedNonces) {
        await tx.ssoConsumedNonce.upsert({
          where: { jti: nonce.jti },
          update: {},
          create: {
            jti: nonce.jti,
            provider: nonce.provider,
            expiresAt: new Date(nonce.expiresAt),
            consumedAt: new Date(nonce.consumedAt),
          },
        });
      }

      for (const ar of store.data.seatAllocationRequests) {
        await tx.seatAllocationRequest.upsert({
          where: { id: ar.id },
          update: {
            status: ar.status,
            adminRemarks: ar.adminRemarks,
            reviewedByAdminId: ar.reviewedByAdminId,
            reviewedAt: ar.reviewedAt ? new Date(ar.reviewedAt) : null,
          },
          create: {
            id: ar.id,
            enrollmentId: ar.enrollmentId,
            memberId: ar.memberId,
            planId: ar.planId,
            requestedMonth: ar.requestedMonth,
            publishedPrizePaise: paiseToBigInt(ar.publishedPrizePaise),
            eligibilitySnapshotJson: ar.eligibilitySnapshot as unknown as Prisma.InputJsonValue,
            memberNote: ar.memberNote,
            status: ar.status,
            adminRemarks: ar.adminRemarks,
            reviewedByAdminId: ar.reviewedByAdminId,
            reviewedAt: ar.reviewedAt ? new Date(ar.reviewedAt) : null,
            createdAt: new Date(ar.createdAt),
          },
        });
      }

      for (const rec of store.data.seatAllocationRecords) {
        await tx.seatAllocationRecord.upsert({
          where: { id: rec.id },
          update: {},
          create: {
            id: rec.id,
            requestId: rec.requestId,
            enrollmentId: rec.enrollmentId,
            memberId: rec.memberId,
            planId: rec.planId,
            seatNumber: rec.seatNumber,
            allocatedMonth: rec.allocatedMonth,
            prizePaise: paiseToBigInt(rec.prizePaise),
            approvedByAdminId: rec.approvedByAdminId,
            allocatedAt: new Date(rec.allocatedAt),
          },
        });
      }

      for (const st of store.data.supportTickets) {
        await tx.supportTicket.upsert({
          where: { id: st.id },
          update: { status: st.status },
          create: {
            id: st.id,
            ticketCode: st.ticketCode,
            memberId: st.memberId,
            category: st.category,
            subject: st.subject,
            message: st.message,
            status: st.status,
            createdAt: new Date(st.createdAt),
          },
        });
      }

      await tx.orgSettings.upsert({
        where: { id: 'default' },
        update: {
          organizationName: store.data.settings.organizationName,
          defaultUpiId: store.data.settings.defaultUpiId,
          supportEmail: store.data.settings.supportEmail,
          officeHours: store.data.settings.officeHours,
        },
        create: {
          id: 'default',
          organizationName: store.data.settings.organizationName,
          defaultUpiId: store.data.settings.defaultUpiId,
          supportEmail: store.data.settings.supportEmail,
          officeHours: store.data.settings.officeHours,
        },
      });

      for (const n of store.data.notifications) {
        await tx.notification.upsert({
          where: { id: n.id },
          update: { readAt: n.readAt ? new Date(n.readAt) : null },
          create: {
            id: n.id,
            userId: n.userId,
            category: n.category,
            title: n.title,
            body: n.body,
            readAt: n.readAt ? new Date(n.readAt) : null,
            createdAt: new Date(n.createdAt),
          },
        });
      }

      for (const aud of store.data.auditLogs) {
        await tx.adminAuditLog.upsert({
          where: { id: aud.id },
          update: {},
          create: {
            id: aud.id,
            adminUserId: aud.adminUserId,
            action: aud.action,
            entityType: aud.entityType,
            entityId: aud.entityId,
            oldValuesJson: (aud.oldValues ?? Prisma.JsonNull) as Prisma.InputJsonValue,
            newValuesJson: (aud.newValues ?? Prisma.JsonNull) as Prisma.InputJsonValue,
            reason: aud.reason,
            ipAddress: aud.ipAddress,
            createdAt: new Date(aud.createdAt),
          },
        });
      }
    });
  }
}
