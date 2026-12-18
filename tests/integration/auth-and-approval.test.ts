import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../../server/src/app.js';
import { loadEnv } from '../../server/src/config/env.js';
import type { ChitStore } from '../../server/src/store/chitStore.js';

function extractCookie(res: Response, cookieName: string): string | null {
  const raw = res.headers.get('set-cookie');
  if (!raw) return null;
  const match = raw.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : null;
}

describe('Phase 3 — Registration, Secure Auth, Admin Approval & Security Negative Tests', () => {
  let server: Server;
  let baseUrl: string;
  let store: ChitStore;

  const ADMIN_EMAIL = 'admin@magizhgroups.in';
  const ADMIN_PASSWORD = 'Admin@Magizh2026!';

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      APP_BASE_PATH: '/chit',
      PORT: '4001',
      CLIENT_ORIGIN: 'http://localhost:5173',
      APP_TIMEZONE: 'Asia/Kolkata',
    });

    const created = createApp(env, {
      storeOptions: {
        persist: false,
        seedDevAdmin: true,
        devAdminEmail: ADMIN_EMAIL,
        devAdminPassword: ADMIN_PASSWORD,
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

  it('enforces full Registration → Pending Block → Admin Approval → Member Login → Referral Link → Rejection → Password Reset lifecycle', async () => {
    // 1. Validation rejections (password mismatch + invalid email)
    const badReg = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Arun Kumar',
        mobile: '9876500001',
        townCity: 'Salem',
        email: 'bad-email',
        password: 'Password123',
        confirmPassword: 'Mismatch123',
      }),
    });
    expect(badReg.status).toBe(400);

    // 2. Invalid optional Referral ID is rejected cleanly
    const badRef = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Arun Kumar',
        mobile: '9876500001',
        townCity: 'Salem',
        email: 'arun@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        referralCode: 'MG999999',
      }),
    });
    expect(badRef.status).toBe(400);
    expect(((await badRef.json()) as { error: string }).error).toBe('INVALID_REFERRAL_CODE');

    // 3. Valid registration WITHOUT referral ID (Member A)
    const regA = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Arun Kumar',
        mobile: '9876500001',
        townCity: 'Salem',
        email: 'arun@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    expect(regA.status).toBe(201);
    const regABody = (await regA.json()) as {
      requestId: string;
      memberCode: string;
      accountStatus: string;
    };
    expect(regABody.memberCode).toBe('MG000001');
    expect(regABody.accountStatus).toBe('PENDING');

    // Verify password is NEVER stored in plain text
    const storedUserA = store.data.users.find((u) => u.mobile === '9876500001')!;
    expect(storedUserA.passwordHash).toMatch(/^scrypt\$/);
    expect(storedUserA.passwordHash).not.toContain('Password123');

    // 4. Duplicate mobile registration is rejected with 409
    const dupA = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'special-monthly-savings-12m',
        fullName: 'Arun Duplicate',
        mobile: '9876500001',
        townCity: 'Salem',
        email: 'arun2@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    expect(dupA.status).toBe(409);

    // 5. Security: PENDING member CANNOT log in
    const pendingLogin = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876500001', password: 'Password123' }),
    });
    expect(pendingLogin.status).toBe(403);
    expect(((await pendingLogin.json()) as { error: string }).error).toBe(
      'ACCOUNT_PENDING_APPROVAL',
    );

    // 6. Security: Unauthenticated caller CANNOT access Admin queue
    const unauthAdmin = await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests`);
    expect(unauthAdmin.status).toBe(401);

    // 7. Admin logs in via separate Admin Login route
    const adminLoginRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    expect(adminLoginRes.status).toBe(200);
    const adminCookie = extractCookie(adminLoginRes, 'magizh_chit_admin_sid');
    expect(adminCookie).toBeTruthy();

    // 8. Admin approves Member A
    const approveARes = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${regABody.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie! },
        body: JSON.stringify({ adminNote: 'Verified applicant details' }),
      },
    );
    expect(approveARes.status).toBe(200);
    const approveABody = (await approveARes.json()) as {
      status: string;
      enrollmentCode: string;
    };
    expect(approveABody.status).toBe('APPROVED');
    expect(approveABody.enrollmentCode).toMatch(/^MSC-PNG-10-E\d{5}$/);
    expect(store.data.auditLogs.some((l) => l.action === 'ACTIVATION_REQUEST_APPROVED')).toBe(true);

    // 9. Approved Member A logs in cleanly
    const memberLoginRes = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876500001', password: 'Password123' }),
    });
    expect(memberLoginRes.status).toBe(200);
    const memberCookie = extractCookie(memberLoginRes, 'magizh_chit_member_sid');
    expect(memberCookie).toBeTruthy();

    // 10. Security: Member cookie CANNOT open Admin routes
    const memberHitsAdmin = await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests`, {
      headers: { Cookie: memberCookie! },
    });
    expect(memberHitsAdmin.status).toBe(401);

    // 11. Member B registers WITH Member A's Referral ID (MG000001) & Admin approves
    const regB = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'special-monthly-savings-12m',
        fullName: 'Bala Sundaram',
        mobile: '9876500002',
        townCity: 'Erode',
        email: 'bala@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        referralCode: 'MG000001',
      }),
    });
    expect(regB.status).toBe(201);
    const regBBody = (await regB.json()) as {
      requestId: string;
      memberCode: string;
      resolvedReferrerName: string;
    };
    expect(regBBody.memberCode).toBe('MG000002');
    expect(regBBody.resolvedReferrerName).toBe('Arun Kumar');

    const approveBRes = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${regBBody.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie! },
        body: JSON.stringify({ adminNote: 'Referral verified' }),
      },
    );
    expect(approveBRes.status).toBe(200);
    const approveBBody = (await approveBRes.json()) as { linkedReferrerMemberCode: string };
    expect(approveBBody.linkedReferrerMemberCode).toBe('MG000001');
    expect(store.data.referralRelationships).toHaveLength(1);

    // 12. Member C registers and Admin REJECTS -> Login strictly blocked
    const regC = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Chitra Devi',
        mobile: '9876500003',
        townCity: 'Madurai',
        email: 'chitra@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    expect(regC.status).toBe(201);
    const regCBody = (await regC.json()) as { requestId: string };

    const rejectCRes = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${regCBody.requestId}/reject`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie! },
        body: JSON.stringify({ adminNote: 'Incomplete verification' }),
      },
    );
    expect(rejectCRes.status).toBe(200);

    const rejectedLogin = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876500003', password: 'Password123' }),
    });
    expect(rejectedLogin.status).toBe(403);
    expect(((await rejectedLogin.json()) as { error: string }).error).toBe('ACCOUNT_REJECTED');

    // 13. Forgot Password -> Reset Password revokes existing sessions & enforces new password
    const forgotRes = await fetch(`${baseUrl}/chit/api/v1/auth/member/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: '9876500001' }),
    });
    expect(forgotRes.status).toBe(200);
    const forgotBody = (await forgotRes.json()) as { devResetToken?: string };
    expect(forgotBody.devResetToken).toBeTruthy();

    const resetRes = await fetch(`${baseUrl}/chit/api/v1/auth/member/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: forgotBody.devResetToken,
        newPassword: 'NewPassword456',
        confirmPassword: 'NewPassword456',
      }),
    });
    expect(resetRes.status).toBe(200);

    // Old session cookie is now revoked
    const staleMe = await fetch(`${baseUrl}/chit/api/v1/auth/member/me`, {
      headers: { Cookie: memberCookie! },
    });
    expect(staleMe.status).toBe(401);

    // New password works, and Logout revokes new session
    const newLoginRes = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876500001', password: 'NewPassword456' }),
    });
    expect(newLoginRes.status).toBe(200);
    const newMemberCookie = extractCookie(newLoginRes, 'magizh_chit_member_sid')!;

    const logoutRes = await fetch(`${baseUrl}/chit/api/v1/auth/member/logout`, {
      method: 'POST',
      headers: { Cookie: newMemberCookie },
    });
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await fetch(`${baseUrl}/chit/api/v1/auth/member/me`, {
      headers: { Cookie: newMemberCookie },
    });
    expect(afterLogoutMe.status).toBe(401);
  });
});
