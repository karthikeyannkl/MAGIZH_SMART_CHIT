import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../../server/src/app.js';
import { loadEnv } from '../../server/src/config/env.js';
import type { ChitStore } from '../../server/src/store/chitStore.js';
import { rupeesToPaise } from '../../shared/src/index.js';

function extractCookie(res: Response, cookieName: string): string | null {
  const raw = res.headers.get('set-cookie');
  if (!raw) return null;
  const match = raw.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : null;
}

const VALID_PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

describe('Phase 10 — Security Audit, CSRF/Header Hardening, IDOR Isolation & Financial Invariants', () => {
  let server: Server;
  let baseUrl: string;
  let store: ChitStore;
  let adminCookie: string;
  let memberACookie: string;
  let memberBCookie: string;
  let memberAUserId: string;
  let memberBUserId: string;
  let memberAEnrollmentId: string;
  let memberBEnrollmentId: string;
  let memberASubmissionId: string;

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

    const admLogin = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    adminCookie = extractCookie(admLogin, 'magizh_chit_admin_sid')!;

    // Onboard Member A (Leader)
    const regA = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Security Leader A',
        mobile: '9876580001',
        townCity: 'Coimbatore',
        email: 'sec.a@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    const reqA = (await regA.json()) as { requestId: string; memberCode: string };
    const appA = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${reqA.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminNote: 'QA approved' }),
      },
    );
    memberAEnrollmentId = ((await appA.json()) as { enrollmentId: string }).enrollmentId;
    memberAUserId = store.data.memberProfiles.find((p) => p.memberCode === reqA.memberCode)!.userId;

    const loginA = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876580001', password: 'Password123' }),
    });
    memberACookie = extractCookie(loginA, 'magizh_chit_member_sid')!;

    // Onboard Member B (Referred by A)
    const regB = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Security Referred B',
        mobile: '9876580002',
        townCity: 'Coimbatore',
        email: 'sec.b@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        referralCode: reqA.memberCode,
      }),
    });
    const reqB = (await regB.json()) as { requestId: string; memberCode: string };
    const appB = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${reqB.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminNote: 'QA approved' }),
      },
    );
    memberBEnrollmentId = ((await appB.json()) as { enrollmentId: string }).enrollmentId;
    memberBUserId = store.data.memberProfiles.find((p) => p.memberCode === reqB.memberCode)!.userId;

    const loginB = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876580002', password: 'Password123' }),
    });
    memberBCookie = extractCookie(loginB, 'magizh_chit_member_sid')!;

    // Member A submits a payment proof for IDOR testing
    const fdA = new FormData();
    fdA.append('enrollmentId', memberAEnrollmentId);
    fdA.append('installmentMonth', '1');
    fdA.append('amountRupees', '5000');
    fdA.append('utrNumber', 'SECUTR0001001');
    fdA.append('idempotencyKey', 'sec-sub-a-1');
    fdA.append('proof', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'a-proof.png');
    const subARes = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberACookie },
      body: fdA,
    });
    memberASubmissionId = ((await subARes.json()) as { submission: { id: string } }).submission.id;
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('enforces authentication and strict RBAC across every protected Member and Admin API endpoint', async () => {
    const memberPaths = [
      '/member/dashboard',
      '/member/plans',
      '/member/payment-history',
      '/member/allocations',
      '/member/referrals/dashboard',
      '/member/referrals/commissions',
      '/member/bank-details',
      '/member/support-tickets',
      '/member/notifications',
    ];

    for (const p of memberPaths) {
      const res = await fetch(`${baseUrl}/chit/api/v1${p}`);
      expect(res.status, `Unauthenticated ${p} must be 401`).toBe(401);
    }

    const adminPaths = [
      '/admin/dashboard',
      '/admin/plans',
      '/admin/members',
      '/admin/activation-requests',
      '/admin/payments/submissions',
      '/admin/allocations/overview',
      '/admin/referrals',
      '/admin/commissions',
      '/admin/reports/payments',
      '/admin/reports/members',
      '/admin/reports/referrals',
      '/admin/reports/commissions',
      '/admin/notifications',
      '/admin/audit-logs',
      '/admin/settings',
    ];

    for (const p of adminPaths) {
      const noAuth = await fetch(`${baseUrl}/chit/api/v1${p}`);
      expect(noAuth.status, `Unauthenticated ${p} must be 401`).toBe(401);

      const asMember = await fetch(`${baseUrl}/chit/api/v1${p}`, {
        headers: { Cookie: memberACookie },
      });
      expect(asMember.status, `Member calling ${p} must be 401`).toBe(401);
    }

    // Member cannot self-approve a payment
    const selfApprove = await fetch(
      `${baseUrl}/chit/api/v1/admin/payments/${memberASubmissionId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
        body: JSON.stringify({}),
      },
    );
    expect(selfApprove.status).toBe(401);
  });

  it('enforces CSRF Origin protection, strict no-store cache headers, Helmet hardening, and zero public PII leakage', async () => {
    // Cross-origin state-changing request is rejected even with valid Admin cookie
    const csrfAttempt = await fetch(`${baseUrl}/chit/api/v1/admin/notifications`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: adminCookie,
        Origin: 'https://evil-phishing.example',
      },
      body: JSON.stringify({
        audience: 'ALL_ACTIVE_MEMBERS',
        category: 'ANNOUNCEMENT',
        title: 'Spoofed',
        body: 'Should never pass CSRF origin check.',
      }),
    });
    expect(csrfAttempt.status).toBe(403);
    const csrfJson = (await csrfAttempt.json()) as { error: string };
    expect(csrfJson.error).toBe('CSRF_ORIGIN_DENIED');

    // Allowed origin passes cleanly
    const memberDash = await fetch(`${baseUrl}/chit/api/v1/member/dashboard`, {
      headers: { Cookie: memberACookie },
    });
    expect(memberDash.status).toBe(200);
    expect(memberDash.headers.get('cache-control')).toContain('no-store');
    expect(memberDash.headers.get('x-content-type-options')).toBe('nosniff');
    expect(memberDash.headers.get('x-frame-options')).toBe('DENY');
    expect(memberDash.headers.get('x-powered-by')).toBeNull();

    // Public plan API does not leak member PII or DRAFT plans
    const pubPlans = await fetch(`${baseUrl}/chit/api/v1/public/plans`);
    const pubBody = await pubPlans.text();
    expect(pubBody).not.toContain('9876580001');
    expect(pubBody).not.toContain('sec.a@example.com');
    expect(pubBody).not.toContain('DRAFT');
  });

  it('prevents cross-member IDOR across enrollments, payment proofs, allocations, and notifications', async () => {
    // 1. Enrollment detail IDOR
    const crossEnroll = await fetch(
      `${baseUrl}/chit/api/v1/member/plans/${memberAEnrollmentId}`,
      { headers: { Cookie: memberBCookie } },
    );
    expect(crossEnroll.status).toBe(404);

    // 2. Payment proof IDOR
    const crossProof = await fetch(
      `${baseUrl}/chit/api/v1/member/payments/${memberASubmissionId}/proof`,
      { headers: { Cookie: memberBCookie } },
    );
    expect(crossProof.status).toBe(404);

    // 3. Payment submission against another member's enrollment
    const fdCross = new FormData();
    fdCross.append('enrollmentId', memberAEnrollmentId);
    fdCross.append('installmentMonth', '2');
    fdCross.append('amountRupees', '5000');
    fdCross.append('utrNumber', 'CROSSUTR0001');
    fdCross.append('idempotencyKey', 'cross-pay-1');
    fdCross.append('proof', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'x.png');
    const crossPay = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberBCookie },
      body: fdCross,
    });
    expect(crossPay.status).toBe(404);

    // 4. Seat allocation request against another member's enrollment
    const crossAlloc = await fetch(`${baseUrl}/chit/api/v1/member/allocations/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberBCookie },
      body: JSON.stringify({ enrollmentId: memberAEnrollmentId, requestedMonth: 2 }),
    });
    expect(crossAlloc.status).toBe(404);

    // 5. Notification read IDOR
    const notifA = store.data.notifications.find((n) => n.userId === memberAUserId)!;
    const crossNotif = await fetch(
      `${baseUrl}/chit/api/v1/member/notifications/${notifA.id}/read`,
      {
        method: 'PATCH',
        headers: { Cookie: memberBCookie },
      },
    );
    expect(crossNotif.status).toBe(404);
  });

  it('verifies exact 15th IST cut-off second boundary, idempotency, rejected-payment zero commission, suspension revocation, and exact paise reconciliation', async () => {
    // 1. Admin approves Month 1 payment at 2026-12-15 23:59:59 IST (18:29:59 UTC) -> ELIGIBLE (2% of ₹5,000 = ₹100)
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-15T18:29:59.000Z'));
    const fd1 = new FormData();
    fd1.append('enrollmentId', memberBEnrollmentId);
    fd1.append('installmentMonth', '1');
    fd1.append('amountRupees', '5000');
    fd1.append('utrNumber', 'BOUNDARY15OK1');
    fd1.append('idempotencyKey', 'boundary-1');
    fd1.append('proof', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'b1.png');
    const s1Res = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberBCookie },
      body: fd1,
    });
    const s1Id = ((await s1Res.json()) as { submission: { id: string } }).submission.id;

    const appr1 = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${s1Id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'Last second of 15th IST' }),
    });
    expect(appr1.status).toBe(200);

    // Replay approval -> idempotent, zero duplicate ledger or commission rows
    const ledgerCountAfter1 = store.data.paymentLedger.length;
    const commCountAfter1 = store.data.commissionLedger.length;
    const replay = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${s1Id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({}),
    });
    expect(replay.status).toBe(200);
    expect(store.data.paymentLedger.length).toBe(ledgerCountAfter1);
    expect(store.data.commissionLedger.length).toBe(commCountAfter1);

    const c1 = store.data.commissionLedger.find((c) => c.paymentSubmissionId === s1Id)!;
    expect(c1.cutoffEligible).toBe(true);
    expect(c1.commissionRateBps).toBe(200);
    expect(c1.commissionPaise).toBe(rupeesToPaise(100));

    // 2. Member B submits Month 2 on 14th IST, Admin approves at 2026-12-16 00:00:00 IST (18:30:00 UTC) -> POST-CUTOFF (0%)
    vi.setSystemTime(new Date('2026-12-14T06:00:00.000Z'));
    const fd2 = new FormData();
    fd2.append('enrollmentId', memberBEnrollmentId);
    fd2.append('installmentMonth', '2');
    fd2.append('amountRupees', '5000');
    fd2.append('utrNumber', 'BOUNDARY16LATE');
    fd2.append('idempotencyKey', 'boundary-2');
    fd2.append('proof', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'b2.png');
    const s2Res = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberBCookie },
      body: fd2,
    });
    const s2Id = ((await s2Res.json()) as { submission: { id: string } }).submission.id;

    vi.setSystemTime(new Date('2026-12-15T18:30:00.000Z'));
    await fetch(`${baseUrl}/chit/api/v1/admin/payments/${s2Id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'First second of 16th IST' }),
    });
    vi.useRealTimers();
    const c2 = store.data.commissionLedger.find((c) => c.paymentSubmissionId === s2Id)!;
    expect(c2.cutoffEligible).toBe(false);
    expect(c2.commissionRateBps).toBe(0);
    expect(c2.commissionPaise).toBe(0);

    // 3. Rejecting Member A's pending payment creates ZERO payment ledger & ZERO commission
    const ledgerBeforeReject = store.data.paymentLedger.length;
    const commBeforeReject = store.data.commissionLedger.length;
    const rejRes = await fetch(
      `${baseUrl}/chit/api/v1/admin/payments/${memberASubmissionId}/reject`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminRemarks: 'Blurry screenshot' }),
      },
    );
    expect(rejRes.status).toBe(200);
    expect(store.data.paymentLedger.length).toBe(ledgerBeforeReject);
    expect(store.data.commissionLedger.length).toBe(commBeforeReject);

    // 4. Exact paise ledger reconciliation across raw ledger vs Admin reports
    const rawLedgerSum = store.data.paymentLedger.reduce((sum, l) => sum + l.amountPaise, 0);
    const payReport = (await (
      await fetch(`${baseUrl}/chit/api/v1/admin/reports/payments`, {
        headers: { Cookie: adminCookie },
      })
    ).json()) as { summary: { totalApprovedLedgerPaise: number } };
    const memReport = (await (
      await fetch(`${baseUrl}/chit/api/v1/admin/reports/members`, {
        headers: { Cookie: adminCookie },
      })
    ).json()) as { summary: { totalApprovedPaymentsPaise: number } };

    expect(payReport.summary.totalApprovedLedgerPaise).toBe(rawLedgerSum);
    expect(memReport.summary.totalApprovedPaymentsPaise).toBe(rawLedgerSum);

    // 5. Suspending Member B immediately revokes all active sessions (401) and blocks fresh login (403)
    const suspendRes = await fetch(
      `${baseUrl}/chit/api/v1/admin/members/${memberBUserId}/status`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ status: 'SUSPENDED', reason: 'QA suspension test' }),
      },
    );
    expect(suspendRes.status).toBe(200);

    const blockedAfterSuspend = await fetch(`${baseUrl}/chit/api/v1/member/dashboard`, {
      headers: { Cookie: memberBCookie },
    });
    expect(blockedAfterSuspend.status).toBe(401);

    const loginWhileSuspended = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876580002', password: 'Password123' }),
    });
    expect(loginWhileSuspended.status).toBe(403);
  });
});
