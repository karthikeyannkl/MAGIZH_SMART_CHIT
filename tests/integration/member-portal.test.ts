import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../../server/src/app.js';
import { loadEnv } from '../../server/src/config/env.js';
import { rupeesToPaise } from '../../shared/src/index.js';

function extractCookie(res: Response, cookieName: string): string | null {
  const raw = res.headers.get('set-cookie');
  if (!raw) return null;
  const match = raw.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : null;
}

describe('Phase 4 — Member Portal, Multi-Plan Membership & Cross-Member IDOR Isolation', () => {
  let server: Server;
  let baseUrl: string;
  let adminCookie: string;
  let memberACookie: string;
  let memberBCookie: string;
  let memberAFirstEnrollmentId: string;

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
    await created.store.ready();

    await new Promise<void>((resolve) => {
      server = created.app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });

    // Admin login
    const admRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    adminCookie = extractCookie(admRes, 'magizh_chit_admin_sid')!;

    // Register & approve Member A (Pongal 10M)
    const regA = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Meena Lakshmi',
        mobile: '9876510001',
        townCity: 'Coimbatore',
        email: 'meena@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    const regABody = (await regA.json()) as { requestId: string; memberCode: string };

    const appA = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${regABody.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminNote: 'Approved' }),
      },
    );
    const appABody = (await appA.json()) as { enrollmentId: string };
    memberAFirstEnrollmentId = appABody.enrollmentId;

    // Member A login
    const logA = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876510001', password: 'Password123' }),
    });
    memberACookie = extractCookie(logA, 'magizh_chit_member_sid')!;

    // Register & approve Member B referred by Member A (MG000001)
    const regB = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'special-monthly-savings-12m',
        fullName: 'Deepak Raj',
        mobile: '9876510002',
        townCity: 'Salem',
        email: 'deepak@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        referralCode: regABody.memberCode,
      }),
    });
    const regBBody = (await regB.json()) as { requestId: string };

    await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests/${regBBody.requestId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminNote: 'Approved B' }),
    });

    const logB = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876510002', password: 'Password123' }),
    });
    memberBCookie = extractCookie(logB, 'magizh_chit_member_sid')!;
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('supports Multi-Plan Membership under one Member Account without altering existing active plans', async () => {
    // Request second plan under Member A's existing account
    const req2 = await fetch(`${baseUrl}/chit/api/v1/member/plans/request-activation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({ planSlug: 'special-monthly-savings-12m' }),
    });
    expect(req2.status).toBe(201);
    const req2Body = (await req2.json()) as { requestId: string };

    // Duplicate pending request for same plan is blocked with 409
    const dupReq = await fetch(`${baseUrl}/chit/api/v1/member/plans/request-activation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({ planSlug: 'special-monthly-savings-12m' }),
    });
    expect(dupReq.status).toBe(409);

    // Dashboard shows 1 active plan, 1 pending request, separated approved/pending payments
    const dashBefore = await fetch(`${baseUrl}/chit/api/v1/member/dashboard`, {
      headers: { Cookie: memberACookie },
    });
    expect(dashBefore.status).toBe(200);
    const dashBeforeBody = (await dashBefore.json()) as {
      dashboard: {
        activePlanCount: number;
        pendingActivationCount: number;
        totalApprovedPaymentsPaise: number;
        totalPendingPaymentsPaise: number;
        totalOutstandingPaise: number;
      };
    };
    expect(dashBeforeBody.dashboard.activePlanCount).toBe(1);
    expect(dashBeforeBody.dashboard.pendingActivationCount).toBe(1);
    expect(dashBeforeBody.dashboard.totalApprovedPaymentsPaise).toBe(0);
    expect(dashBeforeBody.dashboard.totalPendingPaymentsPaise).toBe(0);
    expect(dashBeforeBody.dashboard.totalOutstandingPaise).toBe(rupeesToPaise(54000));

    // Admin approves second plan -> Member A now has 2 independent active enrollments
    const approve2 = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${req2Body.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminNote: 'Second plan approved' }),
      },
    );
    expect(approve2.status).toBe(200);

    const plansRes = await fetch(`${baseUrl}/chit/api/v1/member/plans`, {
      headers: { Cookie: memberACookie },
    });
    const plansBody = (await plansRes.json()) as { enrollments: Array<{ id: string; planSlug: string }> };
    expect(plansBody.enrollments).toHaveLength(2);
    expect(plansBody.enrollments.some((e) => e.id === memberAFirstEnrollmentId)).toBe(true);
    expect(plansBody.enrollments.some((e) => e.planSlug === 'special-monthly-savings-12m')).toBe(true);
  });

  it('strictly blocks cross-member IDOR access to another member’s plan enrollment', async () => {
    // Member A can access own enrollment
    const ownRes = await fetch(`${baseUrl}/chit/api/v1/member/plans/${memberAFirstEnrollmentId}`, {
      headers: { Cookie: memberACookie },
    });
    expect(ownRes.status).toBe(200);

    // Member B attempting to access Member A's enrollment receives 404 (strictly isolated)
    const idorRes = await fetch(`${baseUrl}/chit/api/v1/member/plans/${memberAFirstEnrollmentId}`, {
      headers: { Cookie: memberBCookie },
    });
    expect(idorRes.status).toBe(404);
  });

  it('handles Bank Details masking, Profile updates, Support Tickets, and live Referral Dashboard', async () => {
    // Bank details: invalid IFSC rejected
    const badBank = await fetch(`${baseUrl}/chit/api/v1/member/bank-details`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({
        bankAccountHolder: 'Meena Lakshmi',
        bankName: 'SBI',
        accountNumber: '123456789012',
        ifscCode: 'INVALID',
      }),
    });
    expect(badBank.status).toBe(400);

    // Valid bank details saved & masked
    const okBank = await fetch(`${baseUrl}/chit/api/v1/member/bank-details`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({
        bankAccountHolder: 'Meena Lakshmi',
        bankName: 'State Bank of India',
        accountNumber: '123456789012',
        ifscCode: 'SBIN0001234',
        upiId: 'meena@oksbi',
      }),
    });
    expect(okBank.status).toBe(200);
    const bankBody = (await okBank.json()) as { bankDetails: { accountNumberMasked: string } };
    expect(bankBody.bankDetails.accountNumberMasked).toBe('XXXXXXXX9012');

    // Profile update
    const profRes = await fetch(`${baseUrl}/chit/api/v1/member/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({ fullName: 'Meena Lakshmi S', townCity: 'Tiruppur' }),
    });
    expect(profRes.status).toBe(200);

    // Support ticket creation & isolation (Member B sees 0 tickets)
    const tktRes = await fetch(`${baseUrl}/chit/api/v1/member/support-tickets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({
        category: 'PLAN_QUERY',
        subject: 'Confirm Month 1 due date',
        message: 'Please confirm the due date for my Pongal Savings Chit plan.',
      }),
    });
    expect(tktRes.status).toBe(201);
    const tktBody = (await tktRes.json()) as { ticket: { ticketCode: string } };
    expect(tktBody.ticket.ticketCode).toBe('SUP-00001');

    const memberBTickets = await fetch(`${baseUrl}/chit/api/v1/member/support-tickets`, {
      headers: { Cookie: memberBCookie },
    });
    const memberBTicketsBody = (await memberBTickets.json()) as { tickets: unknown[] };
    expect(memberBTicketsBody.tickets).toHaveLength(0);

    // Referral Dashboard: Member A sees Member B as 1 active direct referral
    const refRes = await fetch(`${baseUrl}/chit/api/v1/member/referrals/dashboard`, {
      headers: { Cookie: memberACookie },
    });
    expect(refRes.status).toBe(200);
    const refBody = (await refRes.json()) as {
      referrals: { totalDirectReferrals: number; activeReferrals: number; referralCode: string };
    };
    expect(refBody.referrals.referralCode).toBe('MG000001');
    expect(refBody.referrals.totalDirectReferrals).toBe(1);
    expect(refBody.referrals.activeReferrals).toBe(1);
  });
});
