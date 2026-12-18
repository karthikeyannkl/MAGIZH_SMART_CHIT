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

function makeMonths(count: number, installmentRupees: number, startPrizeRupees: number) {
  return Array.from({ length: count }, (_, idx) => ({
    monthNumber: idx + 1,
    installmentRupees,
    prizeRupees: startPrizeRupees + idx * 2000,
    dueDateLabel: `Month ${idx + 1} · 10th`,
    specialBenefit: idx === count - 1 ? 'Cycle completion' : null,
    description: null,
    isActive: true,
  }));
}

describe('Phase 5 — Admin Portal, Dynamic Plan Schedule Builder & Plan Versioning Protection', () => {
  let server: Server;
  let baseUrl: string;
  let adminCookie: string;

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

    const admRes = await fetch(`${baseUrl}/chit/api/v1/auth/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    adminCookie = extractCookie(admRes, 'magizh_chit_admin_sid')!;
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('creates 10-month draft, expands to 15 months with custom amounts, publishes live, and protects enrolled members via Plan Versioning', async () => {
    // 1. Create 10-month DRAFT plan
    const draftPayload = {
      name: 'Diwali Prosperity Chit',
      planCode: 'MSC-DIW-15',
      category: 'Festival & Seasonal',
      shortDescription: 'Structured Diwali savings plan configured by Admin.',
      fullDescription: 'Full schedule configured dynamically via the MAGIZH Admin Schedule Builder.',
      maxSeats: 20,
      startDateLabel: 'Nov 2026',
      endDateLabel: 'Jan 2028',
      upiId: 'magizhchit@upi',
      status: 'DRAFT' as const,
      applicableFees: 'No separate joining fee.',
      paymentDeadlines: '10th of each cycle month.',
      termsAndConditions: ['Version-locked obligations for enrolled members.'],
      monthlySchedules: makeMonths(10, 5000, 50000),
    };

    const createRes = await fetch(`${baseUrl}/chit/api/v1/admin/plans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify(draftPayload),
    });
    expect(createRes.status).toBe(201);
    const createdBody = (await createRes.json()) as {
      plan: { id: string; slug: string; activeVersion: { monthCount: number; totalContributionPaise: number } };
    };
    expect(createdBody.plan.activeVersion.monthCount).toBe(10);
    expect(createdBody.plan.activeVersion.totalContributionPaise).toBe(rupeesToPaise(50000));

    // Draft plan MUST NOT be visible publicly
    const pubDraftCheck = await fetch(
      `${baseUrl}/chit/api/v1/public/plans/${createdBody.plan.slug}`,
    );
    expect(pubDraftCheck.status).toBe(404);

    // 2. Add 5 more months (15 total), customize month 15 to ₹6,000, and PUBLISH
    const expandedMonths = makeMonths(15, 5000, 50000);
    expandedMonths[14]!.installmentRupees = 6000;
    expandedMonths[14]!.prizeRupees = 85000;

    const publishRes = await fetch(`${baseUrl}/chit/api/v1/admin/plans/${createdBody.plan.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        ...draftPayload,
        status: 'PUBLISHED',
        monthlySchedules: expandedMonths,
      }),
    });
    expect(publishRes.status).toBe(200);

    // Public API immediately exposes the 15-month published plan with exact total (14*5000 + 6000 = ₹76,000)
    const pubLiveRes = await fetch(`${baseUrl}/chit/api/v1/public/plans/${createdBody.plan.slug}`);
    expect(pubLiveRes.status).toBe(200);
    const pubLiveBody = (await pubLiveRes.json()) as {
      plan: { durationMonths: number; totalContributionPaise: number; versionNumber: number };
    };
    expect(pubLiveBody.plan.durationMonths).toBe(15);
    expect(pubLiveBody.plan.totalContributionPaise).toBe(rupeesToPaise(76000));
    expect(pubLiveBody.plan.versionNumber).toBe(1);

    // 3. Member registers & gets approved into Version 1 (₹76,000 total)
    const regRes = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planSlug: createdBody.plan.slug,
        fullName: 'Priya Dharshini',
        mobile: '9876590001',
        townCity: 'Trichy',
        email: 'priya@example.com',
        password: 'Password123',
        confirmPassword: 'Password123',
      }),
    });
    const regBody = (await regRes.json()) as { requestId: string };
    const appRes = await fetch(
      `${baseUrl}/chit/api/v1/admin/activation-requests/${regBody.requestId}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminNote: 'Enrolled on v1' }),
      },
    );
    const appBody = (await appRes.json()) as { enrollmentId: string };

    const memLoginRes = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: '9876590001', password: 'Password123' }),
    });
    const memberCookie = extractCookie(memLoginRes, 'magizh_chit_member_sid')!;

    // 4. Editing published/enrolled plan WITHOUT changeReason is blocked (400)
    const noReasonRes = await fetch(`${baseUrl}/chit/api/v1/admin/plans/${createdBody.plan.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        ...draftPayload,
        status: 'PUBLISHED',
        monthlySchedules: makeMonths(15, 7000, 70000),
      }),
    });
    expect(noReasonRes.status).toBe(400);

    // 5. Editing WITH changeReason creates v2 (₹1,05,000) while Member's enrollment stays locked to v1 (₹76,000)!
    const v2Res = await fetch(`${baseUrl}/chit/api/v1/admin/plans/${createdBody.plan.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        ...draftPayload,
        status: 'PUBLISHED',
        changeReason: 'Revised installment structure for new cycle sign-ups',
        monthlySchedules: makeMonths(15, 7000, 70000),
      }),
    });
    expect(v2Res.status).toBe(200);
    const v2Body = (await v2Res.json()) as { createdNewVersion: boolean; plan: { activeVersionNumber: number } };
    expect(v2Body.createdNewVersion).toBe(true);
    expect(v2Body.plan.activeVersionNumber).toBe(2);

    // Public now shows v2 (₹1,05,000)
    const pubV2 = await fetch(`${baseUrl}/chit/api/v1/public/plans/${createdBody.plan.slug}`);
    const pubV2Body = (await pubV2.json()) as {
      plan: { versionNumber: number; totalContributionPaise: number };
    };
    expect(pubV2Body.plan.versionNumber).toBe(2);
    expect(pubV2Body.plan.totalContributionPaise).toBe(rupeesToPaise(105000));

    // Existing Member's locked enrollment STILL shows v1 (₹76,000) — NEVER silently altered!
    const memEnrRes = await fetch(`${baseUrl}/chit/api/v1/member/plans/${appBody.enrollmentId}`, {
      headers: { Cookie: memberCookie },
    });
    expect(memEnrRes.status).toBe(200);
    const memEnrBody = (await memEnrRes.json()) as {
      enrollment: { planVersionNumber: number; totalScheduledPaise: number };
    };
    expect(memEnrBody.enrollment.planVersionNumber).toBe(1);
    expect(memEnrBody.enrollment.totalScheduledPaise).toBe(rupeesToPaise(76000));

    // Audit history captured PLAN_CREATED & PLAN_VERSION_CREATED
    const auditRes = await fetch(`${baseUrl}/chit/api/v1/admin/audit-logs`, {
      headers: { Cookie: adminCookie },
    });
    expect(auditRes.status).toBe(200);
    const auditBody = (await auditRes.json()) as { logs: Array<{ action: string }> };
    expect(auditBody.logs.some((l) => l.action === 'PLAN_CREATED')).toBe(true);
    expect(auditBody.logs.some((l) => l.action === 'PLAN_VERSION_CREATED')).toBe(true);

    // Live Admin Dashboard reflects actual member & plan counts
    const dashRes = await fetch(`${baseUrl}/chit/api/v1/admin/dashboard`, {
      headers: { Cookie: adminCookie },
    });
    expect(dashRes.status).toBe(200);
    const dashBody = (await dashRes.json()) as {
      metrics: { activeMembers: number; totalPublishedPlans: number; activePlansWithEnrollments: number };
    };
    expect(dashBody.metrics.activeMembers).toBe(1);
    expect(dashBody.metrics.totalPublishedPlans).toBe(4);
    expect(dashBody.metrics.activePlansWithEnrollments).toBe(1);
  });
});
