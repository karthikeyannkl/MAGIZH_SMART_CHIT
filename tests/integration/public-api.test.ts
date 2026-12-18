import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../../server/src/app.js';
import { loadEnv } from '../../server/src/config/env.js';
import {
  computeScheduleTotals,
  rupeesToPaise,
  type PublicPlanDetail,
  type PublicPlanSummary,
} from '../../shared/src/index.js';

describe('Phase 2 — Public Website APIs (No Login Required)', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      APP_BASE_PATH: '/chit',
      PORT: '4001',
      CLIENT_ORIGIN: 'http://localhost:5173',
      APP_TIMEZONE: 'Asia/Kolkata',
    });
    const { app } = createApp(env, { storeOptions: { persist: false } });
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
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

  it('lists ONLY PUBLISHED plans publicly and never exposes DRAFT plans', async () => {
    const res = await fetch(`${baseUrl}/chit/api/v1/public/plans`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { plans: PublicPlanSummary[]; count: number };

    expect(body.count).toBe(body.plans.length);
    expect(body.plans.length).toBeGreaterThanOrEqual(3);
    expect(body.plans.every((p) => p.status === 'PUBLISHED')).toBe(true);
    expect(body.plans.some((p) => p.slug === 'internal-unpublished-draft-plan')).toBe(false);
  });

  it('returns 404 when requesting a DRAFT or unknown plan slug publicly', async () => {
    const draftRes = await fetch(
      `${baseUrl}/chit/api/v1/public/plans/internal-unpublished-draft-plan`,
    );
    expect(draftRes.status).toBe(404);

    const missingRes = await fetch(`${baseUrl}/chit/api/v1/public/plans/does-not-exist`);
    expect(missingRes.status).toBe(404);
  });

  it('returns complete 12-item plan details and accurate schedule totals for a published plan', async () => {
    const res = await fetch(`${baseUrl}/chit/api/v1/public/plans/pongal-savings-chit-10m`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { plan: PublicPlanDetail };
    const { plan } = body;

    expect(plan.name).toContain('Pongal');
    expect(plan.durationMonths).toBe(10);
    expect(plan.monthlySchedules).toHaveLength(10);
    expect(plan.applicableFees.length).toBeGreaterThan(0);
    expect(plan.allocationAndSelectionRules.length).toBeGreaterThan(0);
    expect(plan.paymentDeadlines.length).toBeGreaterThan(0);
    expect(plan.prizeEligibility.length).toBeGreaterThan(0);
    expect(plan.cancellationAndDefaultRules.length).toBeGreaterThan(0);
    expect(plan.termsAndConditions.length).toBeGreaterThan(0);

    // Recompute totals independently from returned schedule rows
    const recomputed = computeScheduleTotals(plan.monthlySchedules);
    expect(plan.totalContributionPaise).toBe(recomputed.totalContributionPaise);
    expect(plan.minInstallmentPaise).toBe(rupeesToPaise(5000));
    expect(plan.maxInstallmentPaise).toBe(rupeesToPaise(6000));
    expect(plan.totalContributionPaise).toBe(rupeesToPaise(54000));
  });

  it('validates public contact inquiries strictly and returns a reference ID on valid input', async () => {
    const badRes = await fetch(`${baseUrl}/chit/api/v1/public/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'A',
        mobile: '12345',
        email: 'not-an-email',
        subject: 'Hi',
        message: 'Short',
      }),
    });
    expect(badRes.status).toBe(400);
    const badBody = (await badRes.json()) as { error: string; fieldErrors: Record<string, string[]> };
    expect(badBody.error).toBe('VALIDATION_ERROR');
    expect(badBody.fieldErrors.mobile).toBeDefined();
    expect(badBody.fieldErrors.email).toBeDefined();

    const okRes = await fetch(`${baseUrl}/chit/api/v1/public/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Karthik Raman',
        mobile: '9876543210',
        email: 'karthik@example.com',
        subject: 'Pongal 10M Schedule Inquiry',
        message: 'Could you share the next cycle start date for the 10-month plan?',
      }),
    });
    expect(okRes.status).toBe(201);
    const okBody = (await okRes.json()) as { status: string; referenceId: string };
    expect(okBody.status).toBe('received');
    expect(okBody.referenceId).toMatch(/^INQ-[A-F0-9]{8}$/);
  });
});
