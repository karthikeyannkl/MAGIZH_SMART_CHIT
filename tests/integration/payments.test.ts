import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../../server/src/app.js';
import { loadEnv } from '../../server/src/config/env.js';
import type { ChitStore } from '../../server/src/store/chitStore.js';
import { rupeesToPaise } from '../../shared/src/index.js';

// Minimal valid 1x1 PNG buffer (valid PNG magic bytes 89 50 4E 47 0D 0A 1A 0A)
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

describe('Phase 6 — Manual UPI Payment Proof Upload, Security, Idempotency & Immutable Ledger', () => {
  let server: Server;
  let baseUrl: string;
  let store: ChitStore;
  let adminCookie: string;
  let memberACookie: string;
  let memberBCookie: string;
  let enrollmentAId: string;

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

    // Register & approve Member A
    const regA = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Senthil Nathan',
        mobile: '9876570001',
        townCity: 'Erode',
        email: 'senthil@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    const regABody = (await regA.json()) as { requestId: string };
    const appA = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${regABody.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminNote: 'Approved' }),
      },
    );
    enrollmentAId = ((await appA.json()) as { enrollmentId: string }).enrollmentId;

    const logA = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876570001', password: 'Password123' }),
    });
    memberACookie = extractCookie(logA, 'magizh_chit_member_sid')!;

    // Register & approve Member B (for cross-member proof isolation testing)
    const regB = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: 'pongal-savings-chit-10m',
        fullName: 'Vignesh M',
        mobile: '9876570002',
        townCity: 'Salem',
        email: 'vignesh@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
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
      body: JSON.stringify({ mobile: '9876570002', password: 'Password123' }),
    });
    memberBCookie = extractCookie(logB, 'magizh_chit_member_sid')!;
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  function buildProofForm(params: {
    enrollmentId: string;
    month: number;
    amount: number;
    utr: string;
    idempotencyKey: string;
    bytes: Buffer;
    filename?: string;
  }) {
    const fd = new FormData();
    fd.append('enrollmentId', params.enrollmentId);
    fd.append('installmentMonth', String(params.month));
    fd.append('amountRupees', String(params.amount));
    fd.append('utrNumber', params.utr);
    fd.append('idempotencyKey', params.idempotencyKey);
    fd.append(
      'proof',
      new Blob([new Uint8Array(params.bytes)], { type: 'image/png' }),
      params.filename ?? 'upi-receipt.png',
    );
    return fd;
  }

  it('rejects spoofed files, enforces private proof isolation, guarantees idempotent Admin approval, and keeps rejected payments off the ledger', async () => {
    // 1. Spoofed non-image payload disguised as .png is rejected by magic-byte check
    const spoofedRes = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberACookie },
      body: buildProofForm({
        enrollmentId: enrollmentAId,
        month: 1,
        amount: 5000,
        utr: 'UTRFAKE00001',
        idempotencyKey: 'idem_spoof_001',
        bytes: Buffer.from('not-a-real-png-script-payload'),
      }),
    });
    expect(spoofedRes.status).toBe(400);
    expect(((await spoofedRes.json()) as { error: string }).error).toBe('INVALID_PROOF_FILE');

    // 2. Valid PNG proof submission creates PENDING record (ledger still 0)
    const subRes = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberACookie },
      body: buildProofForm({
        enrollmentId: enrollmentAId,
        month: 1,
        amount: 5000,
        utr: '435198276501',
        idempotencyKey: 'idem_pay_m1_001',
        bytes: VALID_PNG_BYTES,
      }),
    });
    expect(subRes.status).toBe(201);
    const subBody = (await subRes.json()) as { submission: { id: string; status: string } };
    expect(subBody.submission.status).toBe('PENDING');
    expect(store.data.paymentLedger).toHaveLength(0);

    // 3. Replaying same idempotencyKey returns existing submission without duplicating
    const replaySub = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberACookie },
      body: buildProofForm({
        enrollmentId: enrollmentAId,
        month: 1,
        amount: 5000,
        utr: '435198276501',
        idempotencyKey: 'idem_pay_m1_001',
        bytes: VALID_PNG_BYTES,
      }),
    });
    expect(replaySub.status).toBe(200);
    expect(((await replaySub.json()) as { idempotentReplay: boolean }).idempotentReplay).toBe(true);
    expect(store.data.paymentSubmissions).toHaveLength(1);

    // 4. Reusing same UTR with a NEW idempotency key is rejected (409 DUPLICATE_UTR)
    const dupUtr = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberACookie },
      body: buildProofForm({
        enrollmentId: enrollmentAId,
        month: 2,
        amount: 5000,
        utr: '435198276501',
        idempotencyKey: 'idem_pay_m2_dup_utr',
        bytes: VALID_PNG_BYTES,
      }),
    });
    expect(dupUtr.status).toBe(409);

    // 5. Security: Private proof streaming allows Owner & Admin, blocks Member B & unauthenticated
    const ownerProof = await fetch(
      `${baseUrl}/chit/api/v1/member/payments/${subBody.submission.id}/proof`,
      { headers: { Cookie: memberACookie } },
    );
    expect(ownerProof.status).toBe(200);
    expect(ownerProof.headers.get('content-type')).toBe('image/png');
    expect(ownerProof.headers.get('x-content-type-options')).toBe('nosniff');

    const crossMemberProof = await fetch(
      `${baseUrl}/chit/api/v1/member/payments/${subBody.submission.id}/proof`,
      { headers: { Cookie: memberBCookie } },
    );
    expect(crossMemberProof.status).toBe(404);

    const unauthProof = await fetch(
      `${baseUrl}/chit/api/v1/admin/payments/${subBody.submission.id}/proof`,
    );
    expect(unauthProof.status).toBe(401);

    const adminProof = await fetch(
      `${baseUrl}/chit/api/v1/admin/payments/${subBody.submission.id}/proof`,
      { headers: { Cookie: adminCookie } },
    );
    expect(adminProof.status).toBe(200);

    // 6. Security: Member CANNOT self-approve payment
    const memberSelfApprove = await fetch(
      `${baseUrl}/chit/api/v1/admin/payments/${subBody.submission.id}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
        body: JSON.stringify({}),
      },
    );
    expect(memberSelfApprove.status).toBe(401);

    // 7. Admin approves Month 1 -> immutable payment_ledger created & balances update accurately
    const approve1 = await fetch(
      `${baseUrl}/chit/api/v1/admin/payments/${subBody.submission.id}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminRemarks: 'UTR matched with bank credit' }),
      },
    );
    expect(approve1.status).toBe(200);
    expect(store.data.paymentLedger).toHaveLength(1);
    expect(store.data.paymentLedger[0]!.amountPaise).toBe(rupeesToPaise(5000));

    // 8. Duplicate Admin approval replay NEVER creates a second ledger entry
    const approveReplay = await fetch(
      `${baseUrl}/chit/api/v1/admin/payments/${subBody.submission.id}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminRemarks: 'Duplicate click' }),
      },
    );
    expect(approveReplay.status).toBe(200);
    expect(((await approveReplay.json()) as { idempotentReplay: boolean }).idempotentReplay).toBe(
      true,
    );
    expect(store.data.paymentLedger).toHaveLength(1);

    // 9. Verify Member A Dashboard & Plan Detail recalculated exact balances (₹54,000 - ₹5,000 = ₹49,000, now on Month 2)
    const dashAfter = await fetch(`${baseUrl}/chit/api/v1/member/dashboard`, {
      headers: { Cookie: memberACookie },
    });
    const dashBody = (await dashAfter.json()) as {
      dashboard: {
        totalApprovedPaymentsPaise: number;
        totalPendingPaymentsPaise: number;
        totalOutstandingPaise: number;
        nextPaymentDue: { monthNumber: number };
      };
    };
    expect(dashBody.dashboard.totalApprovedPaymentsPaise).toBe(rupeesToPaise(5000));
    expect(dashBody.dashboard.totalPendingPaymentsPaise).toBe(0);
    expect(dashBody.dashboard.totalOutstandingPaise).toBe(rupeesToPaise(49000));
    expect(dashBody.dashboard.nextPaymentDue.monthNumber).toBe(2);

    // 10. Month 2 submission rejected by Admin -> ZERO ledger entries added
    const sub2Res = await fetch(`${baseUrl}/chit/api/v1/member/payments/submissions`, {
      method: 'POST',
      headers: { Cookie: memberACookie },
      body: buildProofForm({
        enrollmentId: enrollmentAId,
        month: 2,
        amount: 5000,
        utr: '435198276502',
        idempotencyKey: 'idem_pay_m2_002',
        bytes: VALID_PNG_BYTES,
      }),
    });
    expect(sub2Res.status).toBe(201);
    const sub2Id = ((await sub2Res.json()) as { submission: { id: string } }).submission.id;

    const rejectRes = await fetch(`${baseUrl}/chit/api/v1/admin/payments/${sub2Id}/reject`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminRemarks: 'UTR not credited in bank statement' }),
    });
    expect(rejectRes.status).toBe(200);
    expect(store.data.paymentLedger).toHaveLength(1); // Still strictly 1!
  });
});
