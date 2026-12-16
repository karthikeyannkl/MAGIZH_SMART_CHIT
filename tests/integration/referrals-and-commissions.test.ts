import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../../server/src/app.js';
import { loadEnv } from '../../server/src/config/env.js';
import type { ChitStore } from '../../server/src/store/chitStore.js';
import { evaluateIstCutoff } from '../../server/src/modules/referrals/commissionEngine.js';
import { rupeesToPaise } from '../../shared/src/index.js';

const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex',
);

function extractCookie(res: Response, cookieName: string): string | null {
  const raw = res.headers.get('set-cookie');
  if (!raw) return null;
  const match = raw.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : null;
}

describe('Phase 7 — Referral Relationships, 2%/3%/5% Sequence, 15th IST Cut-Off & Leader Net-Due Engine', () => {
  let server: Server;
  let baseUrl: string;
  let store: ChitStore;
  let adminCookie: string;
  let leaderACookie: string;
  let memberBCookie: string;
  let memberBEnrollmentId: string;
  let memberBUserId: string;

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

    const admRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    adminCookie = extractCookie(admRes, 'magizh_chit_admin_sid')!;

    // 1. Controlled Leader A on Special 12M (₹6,600/month)
    const regA = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'special-monthly-savings-12m',
        fullName: 'Leader Arun',
        mobile: '9876580001',
        townCity: 'Salem',
        email: 'leader.arun@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    const regABody = (await regA.json()) as { requestId: string; memberCode: string };

    await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests/${regABody.requestId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminNote: 'Leader A approved' }),
    });

    const logA = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876580001', password: 'Password123' }),
    });
    leaderACookie = extractCookie(logA, 'magizh_chit_member_sid')!;

    // 2. Controlled Member B referred by Leader A (MG000001) on Special 12M (₹6,600/month)
    const regB = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'special-monthly-savings-12m',
        fullName: 'Referred Bala',
        mobile: '9876580002',
        townCity: 'Erode',
        email: 'referred.bala@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        referralCode: regABody.memberCode,
      }),
    });
    const regBBody = (await regB.json()) as { requestId: string };

    const appB = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${regBBody.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminNote: 'Member B approved' }),
      },
    );
    memberBEnrollmentId = ((await appB.json()) as { enrollmentId: string }).enrollmentId;
    memberBUserId = store.data.users.find((u) => u.mobile === '9876580002')!.id;

    const logB = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876580002', password: 'Password123' }),
    });
    memberBCookie = extractCookie(logB, 'magizh_chit_member_sid')!;
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  async function submitMemberBPayment(month: number, utr: string, submittedAtIso: string) {
    const fd = new FormData();
    fd.append('enrollmentId', memberBEnrollmentId);
    fd.append('installmentMonth', String(month));
    fd.append('amountRupees', '6600');
    fd.append('utrNumber', utr);
    fd.append('idempotencyKey', `idem_ref_b_m${month}_${utr}`);
    fd.append(
      'proof',
      new Blob([new Uint8Array(VALID_PNG_BYTES)], { type: 'image/png' }),
      `m${month}.png`,
    );

    const res = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberBCookie },
      body: fd,
    });
    expect(res.status).toBe(201);
    const id = ((await res.json()) as { submission: { id: string } }).submission.id;

    // Set controlled timestamp to test exact 15th IST boundary deterministically
    const rec = store.data.paymentSubmissions.find((s) => s.id === id)!;
    rec.submittedAt = submittedAtIso;
    return id;
  }

  it('accurately evaluates the 15th IST cut-off boundary (15th 23:59:59 IST vs 16th 00:00:01 IST)', () => {
    // 18:29:59 UTC on Dec 15 == 23:59:59 IST on Dec 15 -> ELIGIBLE
    const onCutoff = evaluateIstCutoff('2026-12-15T18:29:59.000Z');
    expect(onCutoff.dayOfMonth).toBe(15);
    expect(onCutoff.isWithinCutoff).toBe(true);

    // 18:30:01 UTC on Dec 15 == 00:00:01 IST on Dec 16 -> INELIGIBLE (0%)
    const afterCutoff = evaluateIstCutoff('2026-12-15T18:30:01.000Z');
    expect(afterCutoff.dayOfMonth).toBe(16);
    expect(afterCutoff.isWithinCutoff).toBe(false);
  });

  it('computes 2% -> 3% -> 5%, exact ₹6,600 - ₹132 = ₹6,468 leader deduction, prevents duplicates, enforces 0% after 15th, and zero commission on rejected payments', async () => {
    // 1. Month 1 on 15th 23:59:59 IST -> 2% of ₹6,600 = ₹132; Leader Net Due = ₹6,468
    const m1SubId = await submitMemberBPayment(1, 'UTRREF000001', '2026-12-15T18:29:59.000Z');
    const app1 = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${m1SubId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'Month 1 verified' }),
    });
    expect(app1.status).toBe(200);
    const app1Body = (await app1.json()) as {
      commissionRecord: {
        commissionRateBps: number;
        commissionPaise: number;
        eligiblePaymentSeqNo: number;
        cutoffEligible: boolean;
      };
      leaderAdjustment: {
        originalInstallmentPaise: number;
        commissionDeductionPaise: number;
        netAmountDuePaise: number;
      };
    };

    expect(app1Body.commissionRecord.cutoffEligible).toBe(true);
    expect(app1Body.commissionRecord.eligiblePaymentSeqNo).toBe(1);
    expect(app1Body.commissionRecord.commissionRateBps).toBe(200); // 2%
    expect(app1Body.commissionRecord.commissionPaise).toBe(rupeesToPaise(132));
    expect(app1Body.leaderAdjustment.originalInstallmentPaise).toBe(rupeesToPaise(6600));
    expect(app1Body.leaderAdjustment.commissionDeductionPaise).toBe(rupeesToPaise(132));
    expect(app1Body.leaderAdjustment.netAmountDuePaise).toBe(rupeesToPaise(6468));

    // Verify Leader A's Dashboard displays ₹6,600 - ₹132 = ₹6,468 separately!
    const leaderDashRes = await fetch(`${baseUrl}/chit/api/v1/member/dashboard`, {
      headers: { Cookie: leaderACookie },
    });
    const leaderDashBody = (await leaderDashRes.json()) as {
      dashboard: {
        nextPaymentDue: {
          originalInstallmentPaise: number;
          commissionDeductionPaise: number;
          netAmountDuePaise: number;
        };
      };
    };
    expect(leaderDashBody.dashboard.nextPaymentDue.originalInstallmentPaise).toBe(rupeesToPaise(6600));
    expect(leaderDashBody.dashboard.nextPaymentDue.commissionDeductionPaise).toBe(rupeesToPaise(132));
    expect(leaderDashBody.dashboard.nextPaymentDue.netAmountDuePaise).toBe(rupeesToPaise(6468));

    // 2. Duplicate approval event replay -> ZERO duplicate commission records!
    const replayApp1 = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${m1SubId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'Duplicate replay' }),
    });
    expect(replayApp1.status).toBe(200);
    expect(store.data.commissionLedger).toHaveLength(1);

    // 3. Month 2 on 10th IST -> 3% of ₹6,600 = ₹198
    const m2SubId = await submitMemberBPayment(2, 'UTRREF000002', '2026-12-10T06:00:00.000Z');
    const app2 = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${m2SubId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'Month 2 verified' }),
    });
    const app2Body = (await app2.json()) as {
      commissionRecord: { commissionRateBps: number; commissionPaise: number; eligiblePaymentSeqNo: number };
    };
    expect(app2Body.commissionRecord.eligiblePaymentSeqNo).toBe(2);
    expect(app2Body.commissionRecord.commissionRateBps).toBe(300); // 3%
    expect(app2Body.commissionRecord.commissionPaise).toBe(rupeesToPaise(198));

    // 4. Month 3 on 12th IST -> 5% of ₹6,600 = ₹330
    const m3SubId = await submitMemberBPayment(3, 'UTRREF000003', '2026-12-12T06:00:00.000Z');
    const app3 = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${m3SubId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'Month 3 verified' }),
    });
    const app3Body = (await app3.json()) as {
      commissionRecord: { commissionRateBps: number; commissionPaise: number; eligiblePaymentSeqNo: number };
    };
    expect(app3Body.commissionRecord.eligiblePaymentSeqNo).toBe(3);
    expect(app3Body.commissionRecord.commissionRateBps).toBe(500); // 5%
    expect(app3Body.commissionRecord.commissionPaise).toBe(rupeesToPaise(330));

    // 5. Month 4 AFTER 15th cut-off (16th 00:00:01 IST) -> 0% commission!
    const m4SubId = await submitMemberBPayment(4, 'UTRREF000004', '2026-12-15T18:30:01.000Z');
    const app4 = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${m4SubId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'Month 4 after cut-off' }),
    });
    const app4Body = (await app4.json()) as {
      commissionRecord: { cutoffEligible: boolean; commissionRateBps: number; commissionPaise: number };
    };
    expect(app4Body.commissionRecord.cutoffEligible).toBe(false);
    expect(app4Body.commissionRecord.commissionRateBps).toBe(0);
    expect(app4Body.commissionRecord.commissionPaise).toBe(0);

    // 6. Month 5 REJECTED -> ZERO commission record created!
    const countBeforeReject = store.data.commissionLedger.length;
    const m5SubId = await submitMemberBPayment(5, 'UTRREF000005', '2026-12-05T06:00:00.000Z');
    const rej5 = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${m5SubId}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'Invalid UTR' }),
    });
    expect(rej5.status).toBe(200);
    expect(store.data.commissionLedger).toHaveLength(countBeforeReject);

    // 7. Admin Referral Correction blocks self-referral with 400
    const selfRef = await fetch(
      `${baseUrl}/chit/api/v1/admin/referrals/${memberBUserId}/correct`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({
          newReferrerMemberCode: 'MG000002',
          reason: 'Attempting self-referral test',
        }),
      },
    );
    expect(selfRef.status).toBe(400);
    expect(((await selfRef.json()) as { error: string }).error).toBe('SELF_REFERRAL_FORBIDDEN');
  });
});
