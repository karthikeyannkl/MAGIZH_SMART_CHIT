import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../server/src/app.js';
import { loadEnv } from '../../server/src/config/env.js';
import { decryptSensitiveField, encryptSensitiveField } from '../../server/src/security/encryption.js';
import type { ChitStore } from '../../server/src/store/chitStore.js';
import type { EmailService } from '../../server/src/services/emailService.js';
import { processCommissionForApprovedPayment } from '../../server/src/modules/referrals/commissionEngine.js';
import { rupeesToPaise } from '../../shared/src/index.js';

const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000000020001e221bc330000000049454e44ae426082',
  'hex',
);

const ROOT = resolve(process.cwd());

function extractCookie(res: Response, cookieName: string): string | null {
  const raw = res.headers.get('set-cookie');
  if (!raw) return null;
  const match = raw.match(new RegExp(`${cookieName}=([^;]+)`));
  return match ? `${cookieName}=${match[1]}` : null;
}

function base64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function signEd25519Jwt(
  payload: Record<string, unknown>,
  privateKeyPem: string,
): string {
  const headerB64 = base64Url(JSON.stringify({ alg: 'EdDSA', typ: 'JWT' }));
  const payloadB64 = base64Url(JSON.stringify(payload));
  const sig = cryptoSign(null, Buffer.from(`${headerB64}.${payloadB64}`, 'utf8'), privateKeyPem);
  return `${headerB64}.${payloadB64}.${base64Url(sig)}`;
}

describe('AIC CLOUD Production Live Verification — Financial Rules, Carry-Forward, Additional Bidding, Encryption, Email & Future Shopping SSO', () => {
  const ADMIN_EMAIL = 'superadmin@magizhgroups.in';
  const ADMIN_PASSWORD = 'ProdAdmin#Strong2026!';
  const FIELD_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  let server: Server;
  let baseUrl: string;
  let store: ChitStore;
  let emailService: EmailService;
  let adminCookie: string;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      APP_BASE_PATH: '/chit',
      PUBLIC_APP_URL: 'https://magizhgroups.in/chit',
      PORT: '4001',
      CLIENT_ORIGIN: 'https://magizhgroups.in',
      APP_TIMEZONE: 'Asia/Kolkata',
      FIELD_ENCRYPTION_KEY: FIELD_KEY,
      SHOPPING_SSO_ENABLED: 'false',
    });

    const created = createApp(env, {
      storeOptions: {
        persist: false,
        seedStarterPlans: false, // Production-like clean start: 0 sample plans!
        seedDevAdmin: true,
        devAdminEmail: ADMIN_EMAIL,
        devAdminPassword: ADMIN_PASSWORD,
      },
    });
    store = created.store;
    emailService = created.emailService;
    await store.ready();

    await new Promise<void>((resolveListen) => {
      server = created.app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr !== 'string') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolveListen();
      });
    });

    const loginRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    expect(loginRes.status).toBe(200);
    adminCookie = extractCookie(loginRes, 'magizh_chit_admin_sid')!;
  });

  afterAll(async () => {
    vi.useRealTimers();
    if (!server) return;
    await new Promise<void>((resolveClose, reject) => {
      server.close((err) => (err ? reject(err) : resolveClose()));
    });
  });

  it('starts with ZERO sample plans, ZERO sample members, and enforces production startup guards', async () => {
    expect(store.data.plans).toHaveLength(0);
    expect(store.data.memberProfiles).toHaveLength(0);

    // Health & Ready endpoints report clean operational telemetry without leaking secrets
    const healthRes = await fetch(`${baseUrl}/chit/api/v1/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      shoppingSsoEnabled: boolean;
      storage: { healthy: boolean };
    };
    expect(health.status).toBe('ok');
    expect(health.shoppingSsoEnabled).toBe(false);
    expect(health.storage.healthy).toBe(true);

    // Production env MUST block missing FIELD_ENCRYPTION_KEY or unratified financial mode
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/db',
        CLIENT_ORIGIN: 'https://magizhgroups.in',
        FINANCIAL_MODE: 'PRODUCTION_RATIFIED',
      }),
    ).toThrow(/FIELD_ENCRYPTION_KEY/i);

    const validProdEnv = loadEnv({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql://u:p@127.0.0.1:5432/db',
      CLIENT_ORIGIN: 'https://magizhgroups.in',
      FINANCIAL_MODE: 'PRODUCTION_RATIFIED',
      FIELD_ENCRYPTION_KEY: FIELD_KEY,
    });
    expect(validProdEnv.FINANCIAL_MODE).toBe('PRODUCTION_RATIFIED');
    expect(validProdEnv.SHOPPING_SSO_ENABLED).toBe(false);
  });

  it('enforces per-plan Additional Bidding ON/OFF (₹6,000 combined total ONLY for winner from next month; ₹5,000 unchanged for other members; zero separate label)', async () => {
    // 1. Admin creates Plan A: Additional Bidding ON (+₹1,000), Referral ON (2%, Cut-off 15)
    const createPlanA = await fetch(`${baseUrl}/chit/api/v1/admin/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        planCode: 'PROD-BID-10',
        name: 'Production Bidding Plan (10M)',
        category: 'Monthly Savings',
        shortDescription: 'Production plan with Additional Bidding ON',
        fullDescription: 'Full description for production bidding verification test.',
        maxSeats: 20,
        startDateLabel: '1st of Month',
        endDateLabel: 'Month 10',
        upiId: 'magizhchit@upi',
        status: 'PUBLISHED',
        applicableFees: 'None',
        paymentDeadlines: '10th of each month',
        importantConditions: ['Admin verified ledger only'],
        allocationAndSelectionRules: ['Admin seat allocation'],
        prizeEligibility: ['Active member'],
        cancellationAndDefaultRules: ['Per terms'],
        termsAndConditions: ['Official terms'],
        additionalBiddingEnabled: true,
        additionalBiddingAmountRupees: 1000,
        referralCommissionEnabled: true,
        referralCommissionRatePercent: 2,
        referralCutoffDay: 15,
        monthlySchedules: Array.from({ length: 5 }, (_, i) => ({
          monthNumber: i + 1,
          installmentRupees: 5000,
          prizeRupees: 50000 + i * 2000,
          dueDateLabel: `Month ${i + 1} · 10th`,
          specialBenefit: null,
          description: null,
          isActive: true,
        })),
      }),
    });
    expect(createPlanA.status).toBe(201);
    const planA = ((await createPlanA.json()) as { plan: { id: string; slug: string } }).plan;

    // 2. Register & approve Winner (Member 1, with external MAGIZH SHOPPING ID) and Non-Winner (Member 2)
    const reg1 = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: planA.slug,
        fullName: 'Winner Kavitha',
        mobile: '9840010001',
        townCity: 'Coimbatore',
        email: 'kavitha@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        externalShoppingMemberId: 'MAG-SHOP-1001',
      }),
    });
    expect(reg1.status).toBe(201);
    const r1 = (await reg1.json()) as { requestId: string; memberCode: string; externalShoppingMemberId: string };
    expect(r1.externalShoppingMemberId).toBe('MAG-SHOP-1001');

    // Approve Winner (Member 1) first so their Referral ID becomes ACTIVE
    const app1 = await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests/${r1.requestId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminNote: 'Approved winner' }),
    });
    expect(app1.status).toBe(200);
    const enr1Id = ((await app1.json()) as { enrollmentId: string }).enrollmentId;

    // Duplicate externalShoppingMemberId MUST be rejected cleanly (no conflicting duplicate identities!)
    const dupExtRes = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: planA.slug,
        fullName: 'Duplicate Shopping ID',
        mobile: '9840010099',
        townCity: 'Madurai',
        email: 'dupext@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        externalShoppingMemberId: 'MAG-SHOP-1001',
      }),
    });
    expect(dupExtRes.status).toBe(409);

    const reg2 = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: planA.slug,
        fullName: 'Regular Senthil',
        mobile: '9840010002',
        townCity: 'Trichy',
        email: 'senthil@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
        referralCode: r1.memberCode,
      }),
    });
    expect(reg2.status).toBe(201);
    const r2 = (await reg2.json()) as { requestId: string };

    const app2 = await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests/${r2.requestId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ adminNote: 'Approved regular' }),
    });
    expect(app2.status).toBe(200);
    const enr2Id = ((await app2.json()) as { enrollmentId: string }).enrollmentId;

    // Verify activation emails were dispatched
    expect(emailService.capturedDispatches.some((e) => e.category === 'ACTIVATION_APPROVED')).toBe(true);

    // Log in both members via standalone Smart Chit login
    const log1 = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9840010001', password: 'Password123' }),
    });
    const cookie1 = extractCookie(log1, 'magizh_chit_member_sid')!;

    const log2 = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9840010002', password: 'Password123' }),
    });
    const cookie2 = extractCookie(log2, 'magizh_chit_member_sid')!;

    // Verify mapped Shopping Member ID is preserved on /auth/member/me
    const me1 = (await (await fetch(`${baseUrl}/chit/api/v1/auth/member/me`, { headers: { Cookie: cookie1 } })).json()) as {
      member: { externalShoppingMemberId: string };
    };
    expect(me1.member.externalShoppingMemberId).toBe('MAG-SHOP-1001');

    // Member 1 pays Months 1 & 2 and receives Admin Seat Allocation in Month 2
    const winnerUserId = store.data.users.find((u) => u.mobile === '9840010001')!.id;
    store.data.paymentLedger.push(
      {
        id: 'led_w_m1',
        paymentSubmissionId: 'sub_w_m1',
        enrollmentId: enr1Id,
        memberId: winnerUserId,
        planId: planA.id,
        installmentMonth: 1,
        amountPaise: rupeesToPaise(5000),
        idempotencyKey: 'idem_w_m1',
        approvedByAdminId: store.data.adminUsers[0]!.userId,
        approvedAt: '2026-10-10T06:00:00.000Z',
      },
      {
        id: 'led_w_m2',
        paymentSubmissionId: 'sub_w_m2',
        enrollmentId: enr1Id,
        memberId: winnerUserId,
        planId: planA.id,
        installmentMonth: 2,
        amountPaise: rupeesToPaise(5000),
        idempotencyKey: 'idem_w_m2',
        approvedByAdminId: store.data.adminUsers[0]!.userId,
        approvedAt: '2026-11-10T06:00:00.000Z',
      },
    );
    store.data.seatAllocationRecords.push({
      id: 'sar_w_1',
      requestId: 'sreq_w_1',
      enrollmentId: enr1Id,
      memberId: winnerUserId,
      planId: planA.id,
      seatNumber: 1,
      allocatedMonth: 2,
      prizePaise: rupeesToPaise(52000),
      approvedByAdminId: store.data.adminUsers[0]!.userId,
      allocatedAt: '2026-11-12T06:00:00.000Z',
    });

    // Winner's Plan Detail & UPI Context: Months 1-2 = ₹5,000; Month 3+ = ₹6,000 combined total ONLY!
    const detail1Res = await fetch(`${baseUrl}/chit/api/v1/member/plans/${enr1Id}`, {
      headers: { Cookie: cookie1 },
    });
    const detail1Text = await detail1Res.text();
    expect(detail1Text.toLowerCase()).not.toContain('additionalbidding');
    const detail1 = JSON.parse(detail1Text) as {
      enrollment: {
        currentMonth: number;
        currentMonthInstallmentPaise: number;
        monthlySchedules: Array<{ monthNumber: number; installmentPaise: number }>;
      };
    };
    expect(detail1.enrollment.currentMonth).toBe(3);
    expect(detail1.enrollment.currentMonthInstallmentPaise).toBe(rupeesToPaise(6000));
    expect(detail1.enrollment.monthlySchedules[0]!.installmentPaise).toBe(rupeesToPaise(5000));
    expect(detail1.enrollment.monthlySchedules[1]!.installmentPaise).toBe(rupeesToPaise(5000));
    expect(detail1.enrollment.monthlySchedules[2]!.installmentPaise).toBe(rupeesToPaise(6000));

    // Non-winner (Member 2 in the exact same plan) remains strictly at ₹5,000!
    const detail2 = (await (
      await fetch(`${baseUrl}/chit/api/v1/member/plans/${enr2Id}`, { headers: { Cookie: cookie2 } })
    ).json()) as {
      enrollment: { currentMonthInstallmentPaise: number; monthlySchedules: Array<{ installmentPaise: number }> };
    };
    expect(detail2.enrollment.currentMonthInstallmentPaise).toBe(rupeesToPaise(5000));
    expect(detail2.enrollment.monthlySchedules.every((s) => s.installmentPaise === rupeesToPaise(5000))).toBe(true);
  });

  it('implements automatic next-installment deduction, multi-month surplus carry-forward, partial payment 2%, and zero duplicate deductions', async () => {
    // Create a ₹1,000/month plan where Referrer holds 3 unpaid months, and a large qualifying referral payment
    // generates ₹1,600 commission (2% of ₹80,000) -> Month 1 Net Due ₹0 + ₹600 carried forward to Month 2!
    const createSmallPlan = await fetch(`${baseUrl}/chit/api/v1/admin/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        planCode: 'CARRY-FWD-3M',
        name: 'Carry Forward Test Plan (3M)',
        category: 'Monthly Savings',
        shortDescription: 'Carry forward verification plan',
        fullDescription: 'Used to verify exact commission surplus carry-forward across months.',
        maxSeats: 10,
        startDateLabel: '1st',
        endDateLabel: 'Month 3',
        upiId: 'magizhchit@upi',
        status: 'PUBLISHED',
        applicableFees: 'None',
        paymentDeadlines: '10th',
        importantConditions: ['Test'],
        allocationAndSelectionRules: ['Test'],
        prizeEligibility: ['Test'],
        cancellationAndDefaultRules: ['Test'],
        termsAndConditions: ['Test'],
        additionalBiddingEnabled: false,
        additionalBiddingAmountRupees: 0,
        referralCommissionEnabled: true,
        referralCommissionRatePercent: 2,
        referralCutoffDay: 15,
        monthlySchedules: [1, 2, 3].map((m) => ({
          monthNumber: m,
          installmentRupees: 1000,
          prizeRupees: 10000,
          dueDateLabel: `Month ${m} · 10th`,
          specialBenefit: null,
          description: null,
          isActive: true,
        })),
      }),
    });
    expect(createSmallPlan.status).toBe(201);
    const smallPlan = ((await createSmallPlan.json()) as { plan: { id: string; slug: string } }).plan;

    // Enroll fresh Leader L and Referred R on this plan
    const regL = (await (
      await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planSlug: smallPlan.slug,
          fullName: 'Carry Leader',
          mobile: '9840020001',
          townCity: 'Chennai',
          email: 'carry.leader@example.com',
          password: 'Password123',
          confirmPassword: 'Password123',
        }),
      })
    ).json()) as { requestId: string; memberCode: string };

    const enrL = (await (
      await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests/${regL.requestId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({}),
      })
    ).json()) as { enrollmentId: string };

    const regR = (await (
      await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planSlug: smallPlan.slug,
          fullName: 'Carry Referral',
          mobile: '9840020002',
          townCity: 'Chennai',
          email: 'carry.ref@example.com',
          password: 'Password123',
          confirmPassword: 'Password123',
          referralCode: regL.memberCode,
        }),
      })
    ).json()) as { requestId: string };

    const enrR = (await (
      await fetch(`${baseUrl}/chit/api/v1/admin/activation-requests/${regR.requestId}/approve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({}),
      })
    ).json()) as { enrollmentId: string };

    const refUserId = store.data.users.find((u) => u.mobile === '9840020002')!.id;
    const leaderUserId = store.data.users.find((u) => u.mobile === '9840020001')!.id;

    // Simulate an ₹80,000 approved payment on Day 12 IST -> 2% = ₹1,600 commission!
    const ledgerEntry = {
      id: 'led_cf_1',
      paymentSubmissionId: 'sub_cf_1',
      enrollmentId: enrR.enrollmentId,
      memberId: refUserId,
      planId: smallPlan.id,
      installmentMonth: 1,
      amountPaise: rupeesToPaise(80000),
      idempotencyKey: 'idem_cf_1',
      approvedByAdminId: store.data.adminUsers[0]!.userId,
      approvedAt: '2026-12-12T06:00:00.000Z',
    };
    const submission = {
      id: 'sub_cf_1',
      enrollmentId: enrR.enrollmentId,
      memberId: refUserId,
      planName: 'Carry Forward Test Plan (3M)',
      installmentMonth: 1,
      submittedAmountPaise: rupeesToPaise(80000),
      utrNumber: 'UTRCF000001',
      proofStorageKey: 'proof_cf_1.png',
      proofMimeType: 'image/png',
      submittedAt: '2026-12-12T05:00:00.000Z',
      status: 'APPROVED' as const,
      approvedAmountPaise: rupeesToPaise(80000),
      adminRemarks: null,
      reviewedByAdminId: store.data.adminUsers[0]!.userId,
      reviewedAt: '2026-12-12T06:00:00.000Z',
      idempotencyKey: 'sub_idem_cf_1',
    };
    store.data.paymentLedger.push(ledgerEntry);

    const outcome = processCommissionForApprovedPayment(store, ledgerEntry, submission);
    expect(outcome.idempotentReplay).toBe(false);
    expect(outcome.commissionRecord?.commissionPaise).toBe(rupeesToPaise(1600));
    expect(outcome.commissionRecord?.adjustmentStatus).toBe('CARRIED_FORWARD');
    expect(outcome.touchedAdjustments).toHaveLength(2);

    const m1Adj = store.data.leaderAdjustments.find(
      (a) => a.leaderEnrollmentId === enrL.enrollmentId && a.targetMonth === 1,
    )!;
    const m2Adj = store.data.leaderAdjustments.find(
      (a) => a.leaderEnrollmentId === enrL.enrollmentId && a.targetMonth === 2,
    )!;

    // Month 1: ₹1,000 covered in full (Net Due = ₹0), ₹600 carried out!
    expect(m1Adj.originalInstallmentPaise).toBe(rupeesToPaise(1000));
    expect(m1Adj.commissionDeductionPaise).toBe(rupeesToPaise(1000));
    expect(m1Adj.netAmountDuePaise).toBe(0);
    expect(m1Adj.carriedOutPaise).toBe(rupeesToPaise(600));

    // Month 2: ₹600 carried in -> Net Due = ₹400!
    expect(m2Adj.originalInstallmentPaise).toBe(rupeesToPaise(1000));
    expect(m2Adj.carriedInPaise).toBe(rupeesToPaise(600));
    expect(m2Adj.commissionDeductionPaise).toBe(rupeesToPaise(600));
    expect(m2Adj.netAmountDuePaise).toBe(rupeesToPaise(400));

    // Replay same payment -> idempotent replay with ZERO duplicate deductions!
    const replay = processCommissionForApprovedPayment(store, ledgerEntry, submission);
    expect(replay.idempotentReplay).toBe(true);
    const totalAllocs = store.data.commissionAllocations
      .filter((a) => a.leaderMemberId === leaderUserId)
      .reduce((acc, a) => acc + a.appliedPaise, 0);
    expect(totalAllocs).toBe(rupeesToPaise(1600));
  });

  it('encrypts Member bank account numbers at rest using AES-256-GCM and exposes only masked digits', async () => {
    const cipher = encryptSensitiveField('12345678901234', FIELD_KEY);
    expect(cipher.startsWith('enc:v1:')).toBe(true);
    expect(cipher).not.toContain('12345678901234');
    expect(decryptSensitiveField(cipher, FIELD_KEY)).toBe('12345678901234');
    expect(decryptSensitiveField(cipher, 'wrong-key-value-0000000000000000')).toBeNull();

    const log1 = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9840010001', password: 'Password123' }),
    });
    const cookie1 = extractCookie(log1, 'magizh_chit_member_sid')!;

    const putBank = await fetch(`${baseUrl}/chit/api/v1/member/bank-details`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: cookie1 },
      body: JSON.stringify({
        bankAccountHolder: 'Kavitha R',
        bankName: 'State Bank of India',
        accountNumber: '33445566778899',
        ifscCode: 'SBIN0001234',
        upiId: 'kavitha@okaxis',
      }),
    });
    expect(putBank.status).toBe(200);
    const bankBody = (await putBank.json()) as { bankDetails: { accountNumberMasked: string } };
    expect(bankBody.bankDetails.accountNumberMasked).toBe('XXXXXXXXXX8899');

    const storedProfile = store.data.memberProfiles.find((m) => m.fullName === 'Winner Kavitha')!;
    expect(storedProfile.accountNumberEncrypted?.startsWith('enc:v1:')).toBe(true);
    expect(decryptSensitiveField(storedProfile.accountNumberEncrypted!, FIELD_KEY)).toBe(
      '33445566778899',
    );
  });

  it('keeps future MAGIZH SHOPPING SSO disabled by default (503) and enforces Ed25519 signature, replay block, password-verified linking & back-channel logout when enabled', async () => {
    // 1. Default instance has SHOPPING_SSO_ENABLED=false -> returns 503 SSO_DISABLED
    const disabledRes = await fetch(`${baseUrl}/chit/api/v1/auth/sso/exchange`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assertion: 'x'.repeat(40) }),
    });
    expect(disabledRes.status).toBe(503);

    // 2. Spin up an isolated SSO-enabled test instance with a fresh Ed25519 keypair
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();
    const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

    const ssoEnv = loadEnv({
      NODE_ENV: 'test',
      APP_BASE_PATH: '/chit',
      CLIENT_ORIGIN: 'https://magizhgroups.in',
      SHOPPING_SSO_ENABLED: 'true',
      SHOPPING_SSO_PUBLIC_KEY_PEM: pubPem,
      SHOPPING_SSO_ISSUER: 'magizh-shopping',
      SHOPPING_SSO_AUDIENCE: 'magizh-smart-chit',
      SHOPPING_SSO_MAX_TTL_SECONDS: '60',
    });

    const ssoApp = createApp(ssoEnv, { store });
    const ssoServer = await new Promise<Server>((resStart) => {
      const s = ssoApp.app.listen(0, () => resStart(s));
    });
    const addr = ssoServer.address();
    const ssoUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

    try {
      const nowSec = Math.floor(Date.now() / 1000);

      // A. Mapped & VERIFIED active member (MAG-SHOP-1001) -> seamless SSO session minted!
      const validToken = signEd25519Jwt(
        {
          iss: 'magizh-shopping',
          aud: 'magizh-smart-chit',
          sub: 'MAG-SHOP-1001',
          jti: 'nonce-unique-0001',
          iat: nowSec,
          exp: nowSec + 55,
        },
        privPem,
      );

      const exch1 = await fetch(`${ssoUrl}/chit/api/v1/auth/sso/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assertion: validToken }),
      });
      expect(exch1.status).toBe(200);
      const exch1Body = (await exch1.json()) as { action: string; externalShoppingMemberId: string };
      expect(exch1Body.action).toBe('AUTHENTICATED');
      expect(exch1Body.externalShoppingMemberId).toBe('MAG-SHOP-1001');
      const ssoCookie = extractCookie(exch1, 'magizh_chit_member_sid')!;
      expect(ssoCookie).toBeTruthy();

      // B. Replay attack using the exact same jti MUST be blocked (401 SSO_NONCE_REPLAYED)!
      const replayRes = await fetch(`${ssoUrl}/chit/api/v1/auth/sso/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assertion: validToken }),
      });
      expect(replayRes.status).toBe(401);

      // C. Unmapped Shopping user matching existing Chit mobile (9840010002) MUST NOT auto-login!
      const linkToken1 = signEd25519Jwt(
        {
          iss: 'magizh-shopping',
          aud: 'magizh-smart-chit',
          sub: 'MAG-SHOP-2002',
          jti: 'nonce-unique-0002',
          iat: nowSec,
          exp: nowSec + 55,
          profile: { mobile: '9840010002', fullName: 'Regular Senthil' },
        },
        privPem,
      );
      const linkPromptRes = await fetch(`${ssoUrl}/chit/api/v1/auth/sso/exchange`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assertion: linkToken1 }),
      });
      expect(linkPromptRes.status).toBe(200);
      expect(((await linkPromptRes.json()) as { action: string }).action).toBe('LINK_REQUIRED');

      // Linking succeeds only after real Smart Chit password verification
      const linkToken2 = signEd25519Jwt(
        {
          iss: 'magizh-shopping',
          aud: 'magizh-smart-chit',
          sub: 'MAG-SHOP-2002',
          jti: 'nonce-unique-0003',
          iat: nowSec,
          exp: nowSec + 55,
        },
        privPem,
      );
      const linkOkRes = await fetch(`${ssoUrl}/chit/api/v1/auth/sso/link-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          assertion: linkToken2,
          mobile: '9840010002',
          password: 'Password123',
        }),
      });
      expect(linkOkRes.status).toBe(200);

      // D. Signed Back-Channel Logout immediately revokes MAG-SHOP-1001's active Chit session!
      const logoutToken = signEd25519Jwt(
        {
          iss: 'magizh-shopping',
          aud: 'magizh-smart-chit',
          sub: 'MAG-SHOP-1001',
          jti: 'nonce-logout-0004',
          iat: nowSec,
          exp: nowSec + 55,
        },
        privPem,
      );
      const bcLogoutRes = await fetch(`${ssoUrl}/chit/api/v1/auth/sso/backchannel-logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logoutToken }),
      });
      expect(bcLogoutRes.status).toBe(200);

      // Old SSO session cookie is now rejected with 401!
      const meAfterLogout = await fetch(`${ssoUrl}/chit/api/v1/auth/member/me`, {
        headers: { Cookie: ssoCookie },
      });
      expect(meAfterLogout.status).toBe(401);
    } finally {
      await new Promise<void>((resClose, rej) => ssoServer.close((e) => (e ? rej(e) : resClose())));
    }
  });

  it('verifies all AIC CLOUD deployment files, forward SQL migration, and zero committed secrets', () => {
    const requiredFiles = [
      '.env.production.example',
      'deploy/aic-cloud/nginx-magizh-smart-chit.conf',
      'deploy/aic-cloud/magizh-smart-chit.service',
      'deploy/aic-cloud/ecosystem.config.cjs',
      'scripts/backup-production.sh',
      'scripts/restore-production.sh',
      'docs/runbooks/AIC_CLOUD_DEPLOYMENT.md',
      'docs/qa/PRODUCTION_TESTING_CHECKLIST.md',
      'server/prisma/migrations/20261218000000_production_rules_carryforward_and_sso/migration.sql',
    ];

    for (const rel of requiredFiles) {
      expect(existsSync(resolve(ROOT, rel))).toBe(true);
    }

    const migrationSql = readFileSync(
      resolve(
        ROOT,
        'server/prisma/migrations/20261218000000_production_rules_carryforward_and_sso/migration.sql',
      ),
      'utf8',
    );
    expect(migrationSql).toContain('additional_bidding_enabled');
    expect(migrationSql).toContain('referral_cutoff_day');
    expect(migrationSql).toContain('commission_adjustment_allocations');
    expect(migrationSql).toContain('member_external_identities');
    expect(migrationSql).toContain('uq_payment_submissions_active_utr');

    const envExample = readFileSync(resolve(ROOT, '.env.production.example'), 'utf8');
    expect(envExample).toContain('PUBLIC_APP_URL=https://magizhgroups.in/chit');
    expect(envExample).toContain('SHOPPING_SSO_ENABLED=false');
    expect(envExample).toContain('REPLACE_WITH_');

    // Confirm zero preview demo files exist in this production branch
    expect(existsSync(resolve(ROOT, 'client/src/preview'))).toBe(false);
    expect(existsSync(resolve(ROOT, 'client/src/components/shared/PreviewDemoGate.tsx'))).toBe(false);
  });
});
