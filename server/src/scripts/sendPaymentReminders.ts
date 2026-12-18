import { loadEnv } from '../config/env.js';
import { disconnectPrisma, getPrismaClient } from '../db/prisma.js';
import { hydrateStoreFromPostgres } from '../db/prismaPersistence.js';
import { ChitStore } from '../store/chitStore.js';
import { buildEffectiveSchedulesForEnrollment } from '../modules/public/publicPlanCatalog.js';
import {
  getEnrollmentAllocatedMonth,
  getLeaderAdjustmentForEnrollmentMonth,
} from '../modules/referrals/commissionEngine.js';
import { EmailService } from '../services/emailService.js';

/**
 * Cron-ready Monthly Payment Reminder CLI (AIC CLOUD Production).
 * Sends email reminders to ACTIVE members for their next unpaid monthly installment.
 * STRICT MEMBER DISPLAY RULE: Displays ONLY the combined effective installment total
 * (e.g., ₹6,000 when Additional Bidding applies), never showing Additional Bidding separately.
 */
async function main(): Promise<void> {
  const env = loadEnv();
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to send production payment reminders.');
  }

  const prisma = getPrismaClient(env.DATABASE_URL);
  const store = new ChitStore({ persist: false, seedStarterPlans: false });
  await hydrateStoreFromPostgres(prisma, store, {
    seedStarterPlansWhenEmpty: false,
    fieldEncryptionKey: env.FIELD_ENCRYPTION_KEY,
  });

  const emailService = new EmailService(env);
  let sentCount = 0;

  for (const enrollment of store.data.enrollments.filter((e) => e.status === 'ACTIVE')) {
    const user = store.data.users.find((u) => u.id === enrollment.memberId && u.status === 'ACTIVE');
    const profile = store.data.memberProfiles.find((m) => m.userId === enrollment.memberId);
    if (!user || !profile) continue;

    const effectiveSchedules = buildEffectiveSchedulesForEnrollment({
      plans: store.data.plans,
      planId: enrollment.planId,
      planVersionNumber: enrollment.planVersionNumber,
      memberAllocatedMonth: getEnrollmentAllocatedMonth(store, enrollment.id),
    });
    const paidMonths = new Set(
      store.data.paymentLedger
        .filter((l) => l.enrollmentId === enrollment.id)
        .map((l) => l.installmentMonth),
    );
    const nextRow = effectiveSchedules.find((s) => s.isActive && !paidMonths.has(s.monthNumber));
    if (!nextRow) continue;

    const adj = getLeaderAdjustmentForEnrollmentMonth(store, enrollment.id, nextRow.monthNumber);
    const deductionPaise = adj?.commissionDeductionPaise ?? 0;
    const netAmountDuePaise = Math.max(0, nextRow.installmentPaise - deductionPaise);

    await emailService.sendMonthlyPaymentReminderEmail({
      to: user.email,
      fullName: profile.fullName,
      planName: enrollment.planName,
      monthNumber: nextRow.monthNumber,
      dueDateLabel: nextRow.dueDateLabel,
      combinedInstallmentPaise: nextRow.installmentPaise,
      commissionDeductionPaise: deductionPaise,
      netAmountDuePaise,
    });
    sentCount += 1;
  }

  console.log(`[MAGIZH-REMINDERS] Dispatched ${sentCount} monthly payment reminder(s).`);
  await disconnectPrisma();
}

main().catch(async (err) => {
  console.error('[MAGIZH-REMINDERS] Fatal error:', err instanceof Error ? err.message : err);
  await disconnectPrisma();
  process.exit(1);
});
