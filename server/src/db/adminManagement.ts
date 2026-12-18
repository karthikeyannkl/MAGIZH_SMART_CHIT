import type { PrismaClient } from '@prisma/client';
import { adminStrongPasswordSchema } from '@magizh/shared';
import type { AppEnv } from '../config/env.js';
import type { ChitStore } from '../store/chitStore.js';
import { hashPassword } from '../security/password.js';
import { generateRecordId } from '../security/tokens.js';

export const SUPER_ADMIN_PERMISSIONS: string[] = [
  'plans.read',
  'plans.write',
  'activations.review',
  'members.read',
  'members.write',
  'payments.verify',
  'referrals.manage',
  'commissions.manage',
  'allocations.manage',
  'reports.read',
  'audit.read',
  'settings.write',
];

export interface AdminProvisionResult {
  provisioned: boolean;
  reason?: 'ADMIN_ALREADY_EXISTS' | 'BOOTSTRAP_ENV_NOT_CONFIGURED';
  adminUserId?: string;
}

export interface AdminResetResult {
  adminUserId: string;
  revokedSessionsCount: number;
  auditLogId: string;
}

/**
 * Provisions the initial SUPER_ADMIN in PostgreSQL ONLY when:
 * 1. Zero admin accounts currently exist (`admin_users` count === 0).
 * 2. Both BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD are explicitly supplied.
 * Never overwrites existing admins and never logs passwords or hashes.
 */
export async function bootstrapInitialAdminPrisma(
  prisma: PrismaClient,
  env: Pick<AppEnv, 'BOOTSTRAP_ADMIN_EMAIL' | 'BOOTSTRAP_ADMIN_PASSWORD'>,
): Promise<AdminProvisionResult> {
  if (!env.BOOTSTRAP_ADMIN_EMAIL || !env.BOOTSTRAP_ADMIN_PASSWORD) {
    return { provisioned: false, reason: 'BOOTSTRAP_ENV_NOT_CONFIGURED' };
  }

  const parsedPassword = adminStrongPasswordSchema.safeParse(env.BOOTSTRAP_ADMIN_PASSWORD);
  if (!parsedPassword.success) {
    throw new Error(
      `INVALID_BOOTSTRAP_ADMIN_PASSWORD: ${parsedPassword.error.issues[0]?.message ?? 'Password does not meet complexity policy.'}`,
    );
  }

  const email = env.BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await hashPassword(parsedPassword.data);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const existingCount = await tx.adminUser.count();
    if (existingCount > 0) {
      return { provisioned: false, reason: 'ADMIN_ALREADY_EXISTS' as const };
    }

    const role = await tx.role.upsert({
      where: { name: 'SUPER_ADMIN' },
      update: { permissions: SUPER_ADMIN_PERMISSIONS },
      create: {
        name: 'SUPER_ADMIN',
        permissions: SUPER_ADMIN_PERMISSIONS,
      },
    });

    const userId = generateRecordId('usr_adm');
    await tx.user.create({
      data: {
        id: userId,
        mobile: `90000${String(Date.now()).slice(-5)}`,
        email,
        passwordHash,
        userType: 'ADMIN',
        status: 'ACTIVE',
      },
    });

    await tx.adminUser.create({
      data: {
        userId,
        fullName: 'MAGIZH Super Administrator',
        roleId: role.id,
        passwordUpdatedAt: now,
      },
    });

    await tx.adminAuditLog.create({
      data: {
        id: generateRecordId('aud'),
        adminUserId: userId,
        action: 'INITIAL_SUPER_ADMIN_PROVISIONED',
        entityType: 'AdminUser',
        entityId: userId,
        newValuesJson: { roleName: 'SUPER_ADMIN', status: 'ACTIVE' },
        reason: 'Initial SUPER_ADMIN provisioned securely from bootstrap environment variables.',
      },
    });

    return { provisioned: true, adminUserId: userId };
  });
}

/**
 * Offline PostgreSQL Admin password reset:
 * Re-hashes with scrypt, revokes ALL active Admin sessions, and writes an immutable audit entry.
 */
export async function resetAdminPasswordPrisma(
  prisma: PrismaClient,
  params: { email: string; newPassword: string; reason?: string },
): Promise<AdminResetResult> {
  const parsedPassword = adminStrongPasswordSchema.safeParse(params.newPassword);
  if (!parsedPassword.success) {
    throw new Error(
      `WEAK_ADMIN_PASSWORD: ${parsedPassword.error.issues[0]?.message ?? 'Password does not meet administrator complexity policy.'}`,
    );
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  const passwordHash = await hashPassword(parsedPassword.data);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findFirst({
      where: { email: normalizedEmail, userType: 'ADMIN' },
      include: { adminUser: true },
    });

    if (!user || !user.adminUser) {
      throw new Error('ADMIN_ACCOUNT_NOT_FOUND');
    }

    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, updatedAt: now },
    });

    await tx.adminUser.update({
      where: { userId: user.id },
      data: { passwordUpdatedAt: now },
    });

    const revoked = await tx.session.updateMany({
      where: { userId: user.id, portalScope: 'ADMIN', revokedAt: null },
      data: { revokedAt: now },
    });

    const audit = await tx.adminAuditLog.create({
      data: {
        id: generateRecordId('aud'),
        adminUserId: user.id,
        action: 'ADMIN_PASSWORD_RESET_CLI',
        entityType: 'AdminUser',
        entityId: user.id,
        newValuesJson: { revokedSessionsCount: revoked.count },
        reason: params.reason?.trim() || 'Offline operator CLI password reset.',
      },
    });

    return {
      adminUserId: user.id,
      revokedSessionsCount: revoked.count,
      auditLogId: audit.id,
    };
  });
}

/**
 * Offline PostgreSQL Admin session revocation: revokes all active sessions + writes audit log.
 */
export async function revokeAllAdminSessionsPrisma(
  prisma: PrismaClient,
  params: { email: string; reason?: string },
): Promise<AdminResetResult> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findFirst({
      where: { email: normalizedEmail, userType: 'ADMIN' },
      include: { adminUser: true },
    });

    if (!user || !user.adminUser) {
      throw new Error('ADMIN_ACCOUNT_NOT_FOUND');
    }

    const revoked = await tx.session.updateMany({
      where: { userId: user.id, portalScope: 'ADMIN', revokedAt: null },
      data: { revokedAt: now },
    });

    const audit = await tx.adminAuditLog.create({
      data: {
        id: generateRecordId('aud'),
        adminUserId: user.id,
        action: 'ADMIN_SESSIONS_REVOKED_CLI',
        entityType: 'AdminUser',
        entityId: user.id,
        newValuesJson: { revokedSessionsCount: revoked.count },
        reason: params.reason?.trim() || 'Offline operator CLI session revocation.',
      },
    });

    return {
      adminUserId: user.id,
      revokedSessionsCount: revoked.count,
      auditLogId: audit.id,
    };
  });
}

/**
 * Companion in-memory/store implementations (used in isolated unit/integration tests
 * and synchronized cleanly when PostgreSQL is attached).
 */
export async function resetAdminPasswordInStore(
  store: ChitStore,
  params: { email: string; newPassword: string; reason?: string },
): Promise<AdminResetResult> {
  const parsedPassword = adminStrongPasswordSchema.safeParse(params.newPassword);
  if (!parsedPassword.success) {
    throw new Error(
      `WEAK_ADMIN_PASSWORD: ${parsedPassword.error.issues[0]?.message ?? 'Password does not meet administrator complexity policy.'}`,
    );
  }

  const normalizedEmail = params.email.trim().toLowerCase();
  const user = store.data.users.find(
    (u) => u.email.toLowerCase() === normalizedEmail && u.userType === 'ADMIN',
  );
  const admin = user ? store.data.adminUsers.find((a) => a.userId === user.id) : undefined;
  if (!user || !admin) {
    throw new Error('ADMIN_ACCOUNT_NOT_FOUND');
  }

  const isoNow = new Date().toISOString();
  user.passwordHash = await hashPassword(parsedPassword.data);
  user.updatedAt = isoNow;

  let revokedSessionsCount = 0;
  for (const s of store.data.sessions) {
    if (s.userId === user.id && s.portalScope === 'ADMIN' && s.revokedAt === null) {
      s.revokedAt = isoNow;
      revokedSessionsCount++;
    }
  }

  const audit = store.recordAuditLog({
    adminUserId: user.id,
    action: 'ADMIN_PASSWORD_RESET_CLI',
    entityType: 'AdminUser',
    entityId: user.id,
    oldValues: null,
    newValues: { revokedSessionsCount },
    reason: params.reason?.trim() || 'Offline operator CLI password reset.',
    ipAddress: null,
  });
  store.save();

  return {
    adminUserId: user.id,
    revokedSessionsCount,
    auditLogId: audit.id,
  };
}
