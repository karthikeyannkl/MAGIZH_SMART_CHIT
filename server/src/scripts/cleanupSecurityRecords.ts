import { loadEnv } from '../config/env.js';
import { disconnectPrisma, getPrismaClient } from '../db/prisma.js';
import { cleanupExpiredSecurityRecords } from '../db/prismaPersistence.js';

/**
 * Cron-ready security maintenance CLI (AIC CLOUD Production).
 * Purges expired sessions, expired/used password reset tokens, and expired SSO nonces.
 */
async function main(): Promise<void> {
  const env = loadEnv();
  if (!env.DATABASE_URL) {
    throw new Error('DATABASE_URL is required to run security cleanup.');
  }
  const prisma = getPrismaClient(env.DATABASE_URL);
  const result = await cleanupExpiredSecurityRecords(prisma);
  console.log(
    `[MAGIZH-CLEANUP] Removed ${result.deletedSessions} expired sessions, ${result.deletedResetTokens} reset tokens, ${result.deletedSsoNonces} SSO nonces.`,
  );
  await disconnectPrisma();
}

main().catch(async (err) => {
  console.error('[MAGIZH-CLEANUP] Fatal error:', err instanceof Error ? err.message : err);
  await disconnectPrisma();
  process.exit(1);
});
