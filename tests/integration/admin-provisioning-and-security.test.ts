import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import type { PrismaClient } from '@prisma/client';
import { createApp } from '../../server/src/app.js';
import { loadEnv } from '../../server/src/config/env.js';
import type { ChitStore } from '../../server/src/store/chitStore.js';
import {
  bootstrapInitialAdminPrisma,
  resetAdminPasswordInStore,
  resetAdminPasswordPrisma,
} from '../../server/src/db/adminManagement.js';
import { persistPaymentApprovalAcid } from '../../server/src/db/prismaPersistence.js';
import { rupeesToPaise } from '../../shared/src/index.js';

function extractCookie(res: Response, cookieName: string): string | null {
  const raw = res.headers.get('set-cookie');
  if (!raw) return null;
  const match = raw.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : null;
}

describe('Staging Security — Admin Provisioning, Password Change, Session Revocation, Offline Reset & Prisma ACID', () => {
  let server: Server;
  let baseUrl: string;
  let store: ChitStore;

  const INITIAL_EMAIL = 'superadmin.staging@example.com';
  const INITIAL_PASSWORD = 'InitialStagingPass2026!';
  const ROTATED_PASSWORD = 'RotatedStagingPass2026!';
  const CLI_RESET_PASSWORD = 'CliResetStagingPass2026!';

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      APP_BASE_PATH: '/chit',
      PORT: '4001',
      CLIENT_ORIGIN: 'https://magizh-smart-chit-1.onrender.com',
      APP_TIMEZONE: 'Asia/Kolkata',
      FINANCIAL_MODE: 'STAGING_TEST_ONLY',
      BOOTSTRAP_ADMIN_EMAIL: INITIAL_EMAIL,
      BOOTSTRAP_ADMIN_PASSWORD: INITIAL_PASSWORD,
    });
    const created = createApp(env, {
      storeOptions: {
        persist: false,
      },
    });
    store = created.store;
    await store.ready();

    await new Promise<void>((resolve) => {
      server = created.app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('provisions initial SUPER_ADMIN only from BOOTSTRAP_ADMIN_* env vars, records audit log, and rejects legacy fallback credentials', async () => {
    expect(store.data.adminUsers).toHaveLength(1);
    expect(
      store.data.auditLogs.some((a) => a.action === 'INITIAL_SUPER_ADMIN_PROVISIONED'),
    ).toBe(true);

    // Ensure password is stored strictly as salted scrypt hash, never plaintext
    const adminUser = store.data.users.find((u) => u.userType === 'ADMIN')!;
    expect(adminUser.passwordHash).toContain('scrypt$');
    expect(adminUser.passwordHash).not.toContain(INITIAL_PASSWORD);

    // Legacy hardcoded fallback credentials must fail
    const fallbackLogin = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@magizhgroups.in',
        password: 'Admin@Magizh2026!',
      }),
    });
    expect(fallbackLogin.status).toBe(401);
  });

  it('verifies Admin login cookie flags, password rotation with other-session revocation, revoke-all-sessions, offline CLI reset, and logout audit trail', async () => {
    // 1. Open two concurrent Admin sessions (Session A & Session B)
    const loginA = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: INITIAL_EMAIL, password: INITIAL_PASSWORD }),
    });
    expect(loginA.status).toBe(200);
    const setCookieHeader = loginA.headers.get('set-cookie') ?? '';
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');
    const cookieA = extractCookie(loginA, 'magizh_chit_admin_sid')!;

    const loginB = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: INITIAL_EMAIL, password: INITIAL_PASSWORD }),
    });
    expect(loginB.status).toBe(200);
    const cookieB = extractCookie(loginB, 'magizh_chit_admin_sid')!;

    // 2. Weak password (<12 chars) rejected by change-password
    const weakRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        currentPassword: INITIAL_PASSWORD,
        newPassword: 'Short123',
        confirmPassword: 'Short123',
      }),
    });
    expect(weakRes.status).toBe(400);

    // 3. Valid password change via Session A rotates password & revokes Session B
    const changeRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/change-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieA },
      body: JSON.stringify({
        currentPassword: INITIAL_PASSWORD,
        newPassword: ROTATED_PASSWORD,
        confirmPassword: ROTATED_PASSWORD,
      }),
    });
    expect(changeRes.status).toBe(200);
    const changeJson = (await changeRes.json()) as { revokedOtherSessions: number };
    expect(changeJson.revokedOtherSessions).toBe(1);

    // Session A stays active; Session B is revoked immediately (401)
    const meA = await fetch(`${baseUrl}/chit/api/v1/auth/admin/me`, {
      headers: { Cookie: cookieA },
    });
    expect(meA.status).toBe(200);

    const meB = await fetch(`${baseUrl}/chit/api/v1/auth/admin/me`, {
      headers: { Cookie: cookieB },
    });
    expect(meB.status).toBe(401);

    // Old password rejected, rotated password works
    const oldLogin = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: INITIAL_EMAIL, password: INITIAL_PASSWORD }),
    });
    expect(oldLogin.status).toBe(401);

    // 4. Revoke all sessions immediately invalidates Session A
    const revokeAll = await fetch(`${baseUrl}/chit/api/v1/auth/admin/revoke-all-sessions`, {
      method: 'POST',
      headers: { Cookie: cookieA },
    });
    expect(revokeAll.status).toBe(200);

    const meAAfterRevoke = await fetch(`${baseUrl}/chit/api/v1/auth/admin/me`, {
      headers: { Cookie: cookieA },
    });
    expect(meAAfterRevoke.status).toBe(401);

    // 5. Login with rotated password, then execute offline CLI reset -> revokes session & accepts CLI password
    const loginRotated = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: INITIAL_EMAIL, password: ROTATED_PASSWORD }),
    });
    expect(loginRotated.status).toBe(200);
    const cookieC = extractCookie(loginRotated, 'magizh_chit_admin_sid')!;

    const cliReset = await resetAdminPasswordInStore(store, {
      email: INITIAL_EMAIL,
      newPassword: CLI_RESET_PASSWORD,
      reason: 'Staging security rotation drill',
    });
    expect(cliReset.revokedSessionsCount).toBe(1);

    const meCAfterReset = await fetch(`${baseUrl}/chit/api/v1/auth/admin/me`, {
      headers: { Cookie: cookieC },
    });
    expect(meCAfterReset.status).toBe(401);

    // 6. Login with CLI reset password and logout cleanly
    const loginCli = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: INITIAL_EMAIL, password: CLI_RESET_PASSWORD }),
    });
    expect(loginCli.status).toBe(200);
    const cookieD = extractCookie(loginCli, 'magizh_chit_admin_sid')!;

    const logoutRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/logout`, {
      method: 'POST',
      headers: { Cookie: cookieD },
    });
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await fetch(`${baseUrl}/chit/api/v1/auth/admin/me`, {
      headers: { Cookie: cookieD },
    });
    expect(meAfterLogout.status).toBe(401);

    // 7. Verify immutable Admin Audit History captured every security event
    const actions = store.data.auditLogs.map((a) => a.action);
    expect(actions).toContain('INITIAL_SUPER_ADMIN_PROVISIONED');
    expect(actions).toContain('ADMIN_LOGIN_SUCCESS');
    expect(actions).toContain('ADMIN_PASSWORD_CHANGED');
    expect(actions).toContain('ADMIN_SESSIONS_REVOKED');
    expect(actions).toContain('ADMIN_PASSWORD_RESET_CLI');
    expect(actions).toContain('ADMIN_LOGOUT');
  });

  it('executes Prisma PostgreSQL transactions for bootstrap, CLI reset, and Serializable ACID payment approval', async () => {
    const txMock = {
      adminUser: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({}),
        update: vi.fn().mockResolvedValue({}),
      },
      role: {
        upsert: vi.fn().mockResolvedValue({ id: 'role_super_admin' }),
      },
      user: {
        create: vi.fn().mockResolvedValue({}),
        findFirst: vi.fn().mockResolvedValue({
          id: 'usr_adm_1',
          email: INITIAL_EMAIL,
          adminUser: { userId: 'usr_adm_1' },
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      session: {
        updateMany: vi.fn().mockResolvedValue({ count: 2 }),
      },
      adminAuditLog: {
        create: vi.fn().mockResolvedValue({ id: 'aud_pg_1' }),
      },
      paymentSubmission: {
        update: vi.fn().mockResolvedValue({}),
      },
      paymentLedger: {
        create: vi.fn().mockResolvedValue({}),
      },
      referralCommissionLedger: {
        create: vi.fn().mockResolvedValue({}),
      },
      leaderInstallmentAdjustment: {
        upsert: vi.fn().mockResolvedValue({}),
      },
      notification: {
        create: vi.fn().mockResolvedValue({}),
      },
    };

    const transactionCalls: Array<{ options?: unknown }> = [];
    const prismaMock = {
      $transaction: vi.fn(async (fn: (tx: typeof txMock) => Promise<unknown>, opts?: unknown) => {
        transactionCalls.push({ options: opts });
        return fn(txMock);
      }),
    } as unknown as PrismaClient;

    // 1. Prisma bootstrap creates initial SUPER_ADMIN once
    const bootRes = await bootstrapInitialAdminPrisma(prismaMock, {
      BOOTSTRAP_ADMIN_EMAIL: INITIAL_EMAIL,
      BOOTSTRAP_ADMIN_PASSWORD: INITIAL_PASSWORD,
    });
    expect(bootRes.provisioned).toBe(true);
    expect(txMock.user.create).toHaveBeenCalledTimes(1);
    expect(txMock.adminUser.create).toHaveBeenCalledTimes(1);
    expect(txMock.adminAuditLog.create).toHaveBeenCalledTimes(1);

    // 2. Prisma CLI reset revokes sessions & logs audit
    const pgReset = await resetAdminPasswordPrisma(prismaMock, {
      email: INITIAL_EMAIL,
      newPassword: CLI_RESET_PASSWORD,
      reason: 'Prisma CLI test',
    });
    expect(pgReset.revokedSessionsCount).toBe(2);
    expect(txMock.session.updateMany).toHaveBeenCalledTimes(1);

    // 3. Prisma ACID payment approval uses Serializable isolation & BigInt paise
    const now = new Date().toISOString();
    await persistPaymentApprovalAcid(prismaMock, {
      submission: {
        id: 'sub_1',
        enrollmentId: 'enr_1',
        memberId: 'usr_m1',
        planName: 'Pongal 10M',
        installmentMonth: 1,
        submittedAmountPaise: rupeesToPaise(5000),
        utrNumber: 'UTRPG123456',
        proofStorageKey: 'proof_1.png',
        proofMimeType: 'image/png',
        submittedAt: now,
        status: 'APPROVED',
        approvedAmountPaise: rupeesToPaise(5000),
        adminRemarks: 'Verified',
        reviewedByAdminId: 'usr_adm_1',
        reviewedAt: now,
        idempotencyKey: 'idem_sub_1',
      },
      ledgerEntry: {
        id: 'led_1',
        paymentSubmissionId: 'sub_1',
        enrollmentId: 'enr_1',
        memberId: 'usr_m1',
        planId: 'plan_1',
        installmentMonth: 1,
        amountPaise: rupeesToPaise(5000),
        idempotencyKey: 'idem_led_1',
        approvedByAdminId: 'usr_adm_1',
        approvedAt: now,
      },
      commissionRecord: null,
      leaderAdjustment: null,
      auditLog: {
        id: 'aud_pay_1',
        adminUserId: 'usr_adm_1',
        action: 'PAYMENT_APPROVED',
        entityType: 'PaymentSubmission',
        entityId: 'sub_1',
        oldValues: { status: 'PENDING' },
        newValues: { status: 'APPROVED' },
        reason: 'Verified',
        ipAddress: '127.0.0.1',
        createdAt: now,
      },
      notification: {
        id: 'ntf_1',
        userId: 'usr_m1',
        category: 'PAYMENT',
        title: 'Payment Verified',
        body: 'Credited.',
        readAt: null,
        createdAt: now,
      },
    });

    expect(txMock.paymentLedger.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amountPaise: BigInt(500000),
        }),
      }),
    );
    expect(transactionCalls[2]?.options).toEqual({ isolationLevel: 'Serializable' });
  });
});
