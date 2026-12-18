import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { loadEnv } from '../config/env.js';
import { ChitStore } from '../store/chitStore.js';
import { hashPassword } from '../security/password.js';
import { generateRecordId } from '../security/tokens.js';

export interface StagingSeedResult {
  seeded: boolean;
  reason?: string;
  createdMemberCodes: string[];
}

/**
 * Controlled Staging Test Data Seeder.
 * STRICT RULE (Master Blueprint Part 19 #11):
 * MUST NEVER run in production. Refuses immediately if nodeEnv === 'production'.
 */
export async function seedStagingData(
  store: ChitStore,
  options: { nodeEnv: string; testPassword?: string } = { nodeEnv: process.env.NODE_ENV ?? 'development' },
): Promise<StagingSeedResult> {
  if (options.nodeEnv === 'production') {
    throw new Error(
      'STAGING_SEED_FORBIDDEN_IN_PRODUCTION: Refusing to seed controlled staging test members in production.',
    );
  }

  await store.ready();

  // Idempotency guard: if controlled staging accounts already exist, skip cleanly
  if (store.data.users.some((u) => u.email === 'staging.leader@example.com')) {
    return {
      seeded: false,
      reason: 'Staging test accounts already exist.',
      createdMemberCodes: [],
    };
  }

  const admin = store.data.adminUsers[0];
  if (!admin) {
    throw new Error('ADMIN_REQUIRED: Bootstrap a Staging administrator before seeding staging test members.');
  }

  const publishedPlans = store.data.plans.filter((p) => p.status === 'PUBLISHED');
  const pongalPlan = publishedPlans[0];
  const specialPlan = publishedPlans[1] ?? publishedPlans[0];
  if (!pongalPlan || !specialPlan) {
    throw new Error('STARTER_PLANS_MISSING: At least one published chit plan is required for staging seed.');
  }

  const getPlanDuration = (plan: typeof pongalPlan) => {
    const ver =
      plan.versions.find((v) => v.versionNumber === plan.activeVersionNumber) ??
      plan.versions[plan.versions.length - 1];
    return ver?.monthlySchedules.length ?? 0;
  };

  const passwordHash = await hashPassword(options.testPassword ?? 'StagingPass2026!');
  const now = new Date().toISOString();
  const createdMemberCodes: string[] = [];

  // 1. Controlled Active Leader Member (multi-plan enrolled)
  const leaderIdentity = store.allocateNextMemberIdentity();
  const leaderUserId = generateRecordId('usr_stg');
  store.data.users.push({
    id: leaderUserId,
    mobile: '9999900001',
    email: 'staging.leader@example.com',
    passwordHash,
    userType: 'MEMBER',
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  });
  store.data.memberProfiles.push({
    userId: leaderUserId,
    memberCode: leaderIdentity.memberCode,
    fullName: 'Staging Leader Kavitha',
    townCity: 'Coimbatore',
    referralCode: leaderIdentity.referralCode,
    bankAccountHolder: null,
    bankName: null,
    accountNumberMasked: null,
    ifscCode: null,
    upiId: null,
    createdAt: now,
    updatedAt: now,
  });
  for (const plan of [pongalPlan, specialPlan]) {
    store.data.enrollments.push({
      id: generateRecordId('enr_stg'),
      memberId: leaderUserId,
      planId: plan.id,
      planSlug: plan.slug,
      planCode: plan.planCode,
      planName: plan.name,
      planVersionNumber: plan.activeVersionNumber,
      durationMonths: getPlanDuration(plan),
      enrollmentCode: store.allocateNextEnrollmentCode(plan.planCode),
      status: 'ACTIVE',
      activatedAt: now,
      activatedByAdminId: admin.userId,
    });
  }
  createdMemberCodes.push(leaderIdentity.memberCode);

  // 2. Controlled Active Referred Member (linked permanently to Leader)
  const refIdentity = store.allocateNextMemberIdentity();
  const refUserId = generateRecordId('usr_stg');
  store.data.users.push({
    id: refUserId,
    mobile: '9999900002',
    email: 'staging.referred@example.com',
    passwordHash,
    userType: 'MEMBER',
    status: 'ACTIVE',
    createdAt: now,
    updatedAt: now,
  });
  store.data.memberProfiles.push({
    userId: refUserId,
    memberCode: refIdentity.memberCode,
    fullName: 'Staging Member Rajesh',
    townCity: 'Erode',
    referralCode: refIdentity.referralCode,
    bankAccountHolder: null,
    bankName: null,
    accountNumberMasked: null,
    ifscCode: null,
    upiId: null,
    createdAt: now,
    updatedAt: now,
  });
  store.data.enrollments.push({
    id: generateRecordId('enr_stg'),
    memberId: refUserId,
    planId: pongalPlan.id,
    planSlug: pongalPlan.slug,
    planCode: pongalPlan.planCode,
    planName: pongalPlan.name,
    planVersionNumber: pongalPlan.activeVersionNumber,
    durationMonths: getPlanDuration(pongalPlan),
    enrollmentCode: store.allocateNextEnrollmentCode(pongalPlan.planCode),
    status: 'ACTIVE',
    activatedAt: now,
    activatedByAdminId: admin.userId,
  });
  store.data.referralRelationships.push({
    id: generateRecordId('ref_stg'),
    referredMemberId: refUserId,
    referrerMemberId: leaderUserId,
    createdFromRequestId: null,
    lockedAt: now,
  });
  createdMemberCodes.push(refIdentity.memberCode);

  // 3. Controlled Pending Applicant (for Admin Approval QA)
  const pendingIdentity = store.allocateNextMemberIdentity();
  const pendingUserId = generateRecordId('usr_stg');
  store.data.users.push({
    id: pendingUserId,
    mobile: '9999900003',
    email: 'staging.pending@example.com',
    passwordHash,
    userType: 'MEMBER',
    status: 'PENDING',
    createdAt: now,
    updatedAt: now,
  });
  store.data.memberProfiles.push({
    userId: pendingUserId,
    memberCode: pendingIdentity.memberCode,
    fullName: 'Staging Applicant Deepa',
    townCity: 'Salem',
    referralCode: pendingIdentity.referralCode,
    bankAccountHolder: null,
    bankName: null,
    accountNumberMasked: null,
    ifscCode: null,
    upiId: null,
    createdAt: now,
    updatedAt: now,
  });
  store.data.activationRequests.push({
    id: generateRecordId('req_stg'),
    memberId: pendingUserId,
    planId: pongalPlan.id,
    planSlug: pongalPlan.slug,
    planCode: pongalPlan.planCode,
    planName: pongalPlan.name,
    planVersionNumber: pongalPlan.activeVersionNumber,
    durationMonths: getPlanDuration(pongalPlan),
    submittedReferralCode: leaderIdentity.referralCode,
    status: 'PENDING',
    adminNote: null,
    reviewedByAdminId: null,
    reviewedAt: null,
    createdAt: now,
  });
  createdMemberCodes.push(pendingIdentity.memberCode);

  store.recordAuditLog({
    adminUserId: admin.userId,
    action: 'STAGING_CONTROLLED_SEED',
    entityType: 'Environment',
    entityId: options.nodeEnv,
    oldValues: null,
    newValues: { createdMemberCodes },
    reason: 'Seeded controlled non-production QA personas (zero fake financial ledger entries).',
    ipAddress: null,
  });
  store.save();

  return {
    seeded: true,
    createdMemberCodes,
  };
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  const env = loadEnv();
  const filePath = env.LOCAL_PRIVATE_DATA_DIR
    ? resolve(env.LOCAL_PRIVATE_DATA_DIR, `magizh-chit-${env.NODE_ENV}-store.json`)
    : undefined;
  const store = new ChitStore({
    filePath,
    seedDevAdmin: true,
    devAdminEmail: env.BOOTSTRAP_ADMIN_EMAIL,
    devAdminPassword: env.BOOTSTRAP_ADMIN_PASSWORD,
  });
  seedStagingData(store, { nodeEnv: env.NODE_ENV })
    .then((result) => {
      console.log('[MAGIZH SMART CHIT STAGING SEED]', JSON.stringify(result));
      process.exit(0);
    })
    .catch((err) => {
      console.error('[MAGIZH SMART CHIT STAGING SEED ERROR]', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
