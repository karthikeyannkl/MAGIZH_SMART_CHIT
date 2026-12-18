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

describe('Phase 9 — Reconciled Reports, CSV Export & Member/Admin Notifications', () => {
  let server: Server;
  let baseUrl: string;
  let store: ChitStore;
  let adminCookie: string;
  let leaderCookie: string;
  let referredCookie: string;
  let leaderUserId: string;
  let referredUserId: string;
  let referredEnrollmentId: string;
  let pongalPlanId: string;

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

    pongalPlanId = store.data.plans.find((p) => p.slug === 'pongal-savings-chit-10m')!.id;

    await new Promise<void>((resolve) => {
      server = created.app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    const admRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    adminCookie = extractCookie(admRes, 'magizh_chit_admin_sid')!;

    // Onboard Leader A
    const regA = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Leader Meena',
        mobile: '9876590001',
        townCity: 'Erode',
        email: 'meena.leader@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    const reqA = (await regA.json()) as { requestId: string; memberCode: string };
    await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests/${reqA.requestId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminNote: 'Approved leader' }),
    });
    const loginA = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876590001', password: 'Password123' }),
    });
    leaderCookie = extractCookie(loginA, 'magizh_chit_member_sid')!;
    leaderUserId = store.data.memberProfiles.find((p) => p.memberCode === reqA.memberCode)!.userId;

    // Onboard Referred Member B with referralCode from Leader A
    const regB = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Referred Surya',
        mobile: '9876590002',
        townCity: 'Erode',
        email: 'surya.ref@example.com',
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
        body: JSON.stringify({ adminNote: 'Approved referred member' }),
      },
    );
    referredEnrollmentId = ((await appB.json()) as { enrollmentId: string }).enrollmentId;
    const loginB = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876590002', password: 'Password123' }),
    });
    referredCookie = extractCookie(loginB, 'magizh_chit_member_sid')!;
    referredUserId = store.data.memberProfiles.find((p) => p.memberCode === reqB.memberCode)!.userId;

    // Member B submits Month 1 payment (₹5,000) -> backdate to 10th IST so 2% commission is eligible -> Admin approves
    const fd1 = new FormData();
    fd1.append('enrollmentId', referredEnrollmentId);
    fd1.append('installmentMonth', '1');
    fd1.append('amountRupees', '5000');
    fd1.append('utrNumber', 'UTR900001001');
    fd1.append('idempotencyKey', 'rep-pay-1');
    fd1.append('proof', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'proof1.png');

    const sub1 = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: referredCookie },
      body: fd1,
    });
    const sub1Json = (await sub1.json()) as { submission: { id: string } };
    const storedSub1 = store.data.paymentSubmissions.find((s) => s.id === sub1Json.submission.id)!;
    storedSub1.submittedAt = '2026-12-10T06:00:00.000Z';

    // Approve Month 1 on Dec 10 IST (within Cut-off Day 15 under ratified ADMIN_APPROVAL_DATE_IST rule)
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-12-10T06:00:00.000Z'));
    await fetch(`${baseUrl}/chit/api/v1/admin/payments/${sub1Json.submission.id}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'Verified UTR' }),
    });
    vi.useRealTimers();

    // Member B submits Month 2 payment (₹5,000) left PENDING to confirm Pending/Approved separation
    const fd2 = new FormData();
    fd2.append('enrollmentId', referredEnrollmentId);
    fd2.append('installmentMonth', '2');
    fd2.append('amountRupees', '5000');
    fd2.append('utrNumber', 'UTR900001002');
    fd2.append('idempotencyKey', 'rep-pay-2');
    fd2.append('proof', new Blob([VALID_PNG_BYTES], { type: 'image/png' }), 'proof2.png');
    await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: referredCookie },
      body: fd2,
    });
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('reconciles Member, Payment, Referral, and Commission reports strictly against ledgers and exports audited CSVs', async () => {
    // 1. RBAC: Member cannot call admin reports
    const unauth = await fetch(`${baseUrl}/chit/api/v1/admin/reports/payments`, {
      headers: { Cookie: leaderCookie },
    });
    expect(unauth.status).toBe(401);

    // 2. Invalid report type -> 400
    const badType = await fetch(`${baseUrl}/chit/api/v1/admin/reports/unknown`, {
      headers: { Cookie: adminCookie },
    });
    expect(badType.status).toBe(400);

    // 3. Members report separates approved ledger vs pending submissions
    const memRes = await fetch(
      `${baseUrl}/chit/api/v1/admin/reports/members?planId=${pongalPlanId}`,
      { headers: { Cookie: adminCookie } },
    );
    expect(memRes.status).toBe(200);
    const memJson = (await memRes.json()) as {
      summary: {
        totalMembers: number;
        totalApprovedPaymentsPaise: number;
        totalPendingPaymentsPaise: number;
      };
      rows: Array<{ memberCode: string; totalApprovedPaymentsPaise: number; totalPendingPaymentsPaise: number }>;
    };
    expect(memJson.summary.totalMembers).toBe(2);
    expect(memJson.summary.totalApprovedPaymentsPaise).toBe(rupeesToPaise(5000));
    expect(memJson.summary.totalPendingPaymentsPaise).toBe(rupeesToPaise(5000));

    // 4. Payments report reconciles approved ledger vs pending separately
    const payRes = await fetch(`${baseUrl}/chit/api/v1/admin/reports/payments`, {
      headers: { Cookie: adminCookie },
    });
    expect(payRes.status).toBe(200);
    const payJson = (await payRes.json()) as {
      summary: {
        approvedCount: number;
        pendingCount: number;
        totalApprovedLedgerPaise: number;
        totalPendingSubmissionsPaise: number;
      };
    };
    expect(payJson.summary.approvedCount).toBe(1);
    expect(payJson.summary.pendingCount).toBe(1);
    expect(payJson.summary.totalApprovedLedgerPaise).toBe(rupeesToPaise(5000));
    expect(payJson.summary.totalPendingSubmissionsPaise).toBe(rupeesToPaise(5000));

    // 5. Referrals & Commissions reports reflect exact 2% commission (₹100 on ₹5,000)
    const refRes = await fetch(`${baseUrl}/chit/api/v1/admin/reports/referrals`, {
      headers: { Cookie: adminCookie },
    });
    expect(refRes.status).toBe(200);
    const refJson = (await refRes.json()) as {
      summary: { totalRelationships: number; totalCommissionEarnedPaise: number };
    };
    expect(refJson.summary.totalRelationships).toBe(1);
    expect(refJson.summary.totalCommissionEarnedPaise).toBe(rupeesToPaise(100));

    const commRes = await fetch(`${baseUrl}/chit/api/v1/admin/reports/commissions`, {
      headers: { Cookie: adminCookie },
    });
    expect(commRes.status).toBe(200);
    const commJson = (await commRes.json()) as {
      summary: { totalEntries: number; eligibleEntries: number; totalApprovedCommissionPaise: number };
    };
    expect(commJson.summary.totalEntries).toBe(1);
    expect(commJson.summary.eligibleEntries).toBe(1);
    expect(commJson.summary.totalApprovedCommissionPaise).toBe(rupeesToPaise(100));

    // 6. CSV export returns RFC-4180 CSV with nosniff + audit entry
    const csvRes = await fetch(`${baseUrl}/chit/api/v1/admin/reports/payments?format=csv`, {
      headers: { Cookie: adminCookie },
    });
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers.get('content-type')).toContain('text/csv');
    expect(csvRes.headers.get('content-disposition')).toContain('magizh-chit-payments-report.csv');
    expect(csvRes.headers.get('x-content-type-options')).toBe('nosniff');
    const csvBody = await csvRes.text();
    expect(csvBody).toContain('UTR900001001');
    expect(csvBody).toContain('5000.00');

    const auditExport = store.data.auditLogs.find((a) => a.action === 'REPORT_CSV_EXPORTED');
    expect(auditExport).toBeDefined();
  });

  it('delivers targeted & broadcast admin notifications, enforces member IDOR ownership, and tracks read receipts', async () => {
    // 1. Member cannot access admin notifications
    const blocked = await fetch(`${baseUrl}/chit/api/v1/admin/notifications`, {
      headers: { Cookie: leaderCookie },
    });
    expect(blocked.status).toBe(401);

    // 2. Admin sends a broadcast to ALL_ACTIVE_MEMBERS
    const broadcastRes = await fetch(`${baseUrl}/chit/api/v1/admin/notifications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        audience: 'ALL_ACTIVE_MEMBERS',
        category: 'ANNOUNCEMENT',
        title: '15th Cut-Off Reminder',
        body: 'Submit your monthly chit installment on or before the 15th IST.',
      }),
    });
    expect(broadcastRes.status).toBe(201);
    const broadcastJson = (await broadcastRes.json()) as {
      recipientCount: number;
      notificationIds: string[];
    };
    expect(broadcastJson.recipientCount).toBe(2);

    // 3. Admin sends a single-member targeted notification to Leader A only
    const singleRes = await fetch(`${baseUrl}/chit/api/v1/admin/notifications`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        audience: 'SINGLE_MEMBER',
        targetMemberId: leaderUserId,
        category: 'REFERRAL',
        title: 'Leader Commission Adjusted',
        body: 'Your ₹100 referral commission has been applied to your same-month installment.',
      }),
    });
    expect(singleRes.status).toBe(201);
    const singleJson = (await singleRes.json()) as { notificationIds: string[] };
    const leaderOnlyNotifId = singleJson.notificationIds[0];

    // 4. Member B CANNOT mark Leader A's notification as read (IDOR -> 404)
    const idorAttempt = await fetch(
      `${baseUrl}/chit/api/v1/member/notifications/${leaderOnlyNotifId}/read`,
      {
        method: 'PATCH',
        headers: { Cookie: referredCookie },
      },
    );
    expect(idorAttempt.status).toBe(404);

    // 5. Leader A fetches own notifications, marks one read, then marks all read
    const leaderListRes = await fetch(`${baseUrl}/chit/api/v1/member/notifications`, {
      headers: { Cookie: leaderCookie },
    });
    expect(leaderListRes.status).toBe(200);
    const leaderList = (await leaderListRes.json()) as {
      notifications: Array<{ id: string; title: string; readAt: string | null }>;
      unreadCount: number;
    };
    expect(leaderList.notifications.some((n) => n.id === leaderOnlyNotifId)).toBe(true);
    expect(leaderList.unreadCount).toBeGreaterThanOrEqual(2);

    const markOneRes = await fetch(
      `${baseUrl}/chit/api/v1/member/notifications/${leaderOnlyNotifId}/read`,
      {
        method: 'PATCH',
        headers: { Cookie: leaderCookie },
      },
    );
    expect(markOneRes.status).toBe(200);

    const markAllRes = await fetch(`${baseUrl}/chit/api/v1/member/notifications/read-all`, {
      method: 'POST',
      headers: { Cookie: leaderCookie },
    });
    expect(markAllRes.status).toBe(200);

    const leaderAfter = (await (
      await fetch(`${baseUrl}/chit/api/v1/member/notifications`, {
        headers: { Cookie: leaderCookie },
      })
    ).json()) as { unreadCount: number };
    expect(leaderAfter.unreadCount).toBe(0);

    // 6. Referred Member B still has unread notifications unaffected by Leader A's mark-all
    const refAfter = (await (
      await fetch(`${baseUrl}/chit/api/v1/member/notifications`, {
        headers: { Cookie: referredCookie },
      })
    ).json()) as { unreadCount: number };
    expect(refAfter.unreadCount).toBeGreaterThan(0);

    // 7. Admin notification overview reflects sent & read metrics + audit log
    const adminOverview = (await (
      await fetch(`${baseUrl}/chit/api/v1/admin/notifications`, {
        headers: { Cookie: adminCookie },
      })
    ).json()) as {
      summary: { totalSent: number; readCount: number; unreadCount: number };
    };
    expect(adminOverview.summary.totalSent).toBeGreaterThanOrEqual(3);
    expect(adminOverview.summary.readCount).toBeGreaterThanOrEqual(2);
    expect(adminOverview.summary.unreadCount).toBeGreaterThanOrEqual(1);

    const auditNotif = store.data.auditLogs.find((a) => a.action === 'ADMIN_NOTIFICATION_SENT');
    expect(auditNotif).toBeDefined();
    expect(referredUserId).toBeTruthy();
  });
});
