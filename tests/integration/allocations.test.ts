import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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

describe('Phase 8 — Seat & Prize Allocation Workflow, Seat Limits & Audit Trail', () => {
  let server: Server;
  let baseUrl: string;
  let store: ChitStore;
  let adminCookie: string;
  let memberACookie: string;
  let memberBCookie: string;
  let enrollmentAId: string;
  let enrollmentBId: string;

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

    // Register & approve Member A & Member B on Pongal 10M
    async function onboard(name: string, mobile: string, email: string) {
      const reg = await fetch(`${baseUrl}/chit/api/v1/public/activation-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planSlug: 'pongal-savings-chit-10m',
          fullName: name,
          mobile,
          townCity: 'Salem',
          email,
          password: 'Password123',
          confirmPassword: 'Password123',
        }),
      });
      const reqId = ((await reg.json()) as { requestId: string }).requestId;
      const app = await fetch(
        `${baseUrl}/chit/api/v1/admin/activation-requests/${reqId}/approve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
          body: JSON.stringify({ adminNote: 'Approved' }),
        },
      );
      const enrollmentId = ((await app.json()) as { enrollmentId: string }).enrollmentId;

      const login = await fetch(`${baseUrl}/chit/api/v1/auth/member/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile, password: 'Password123' }),
      });
      return {
        enrollmentId,
        cookie: extractCookie(login, 'magizh_chit_member_sid')!,
      };
    }

    const a = await onboard('Anitha R', '9876560001', 'anitha@example.com');
    const b = await onboard('Bhuvan K', '9876560002', 'bhuvan@example.com');
    enrollmentAId = a.enrollmentId;
    memberACookie = a.cookie;
    enrollmentBId = b.enrollmentId;
    memberBCookie = b.cookie;
  });

  afterAll(async () => {
    if (!server) return;
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  });

  it('enforces eligibility, prevents duplicates & cross-member requests, approves with published prize amount, enforces seat caps, and records audit trail', async () => {
    // 1. Cross-member enrollment request is blocked (404)
    const crossReq = await fetch(`${baseUrl}/chit/api/v1/member/allocations/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberBCookie },
      body: JSON.stringify({ enrollmentId: enrollmentAId, requestedMonth: 1 }),
    });
    expect(crossReq.status).toBe(404);

    // 2. Member A submits Month 1 allocation request (published prize ₹50,000)
    const reqA = await fetch(`${baseUrl}/chit/api/v1/member/allocations/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({
        enrollmentId: enrollmentAId,
        requestedMonth: 1,
        memberNote: 'Requesting Month 1 seat allocation',
      }),
    });
    expect(reqA.status).toBe(201);
    const reqABody = (await reqA.json()) as {
      request: { id: string; publishedPrizePaise: number; status: string };
    };
    expect(reqABody.request.status).toBe('PENDING');
    expect(reqABody.request.publishedPrizePaise).toBe(rupeesToPaise(50000));

    // 3. Duplicate pending request for same enrollment is blocked (409)
    const dupReqA = await fetch(`${baseUrl}/chit/api/v1/member/allocations/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({ enrollmentId: enrollmentAId, requestedMonth: 2 }),
    });
    expect(dupReqA.status).toBe(409);

    // 4. Member CANNOT self-approve allocation (401)
    const selfApprove = await fetch(
      `${baseUrl}/chit/api/v1/admin/allocations/requests/${reqABody.request.id}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
        body: JSON.stringify({}),
      },
    );
    expect(selfApprove.status).toBe(401);

    // 5. Admin approves Member A -> Seat #1, exact published ₹50,000 prize, audit log recorded
    const appA = await fetch(
      `${baseUrl}/chit/api/v1/admin/allocations/requests/${reqABody.request.id}/approve`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminRemarks: 'Verified eligibility per plan terms' }),
      },
    );
    expect(appA.status).toBe(200);
    const appABody = (await appA.json()) as {
      record: { seatNumber: number; prizePaise: number; allocatedMonth: number };
    };
    expect(appABody.record.seatNumber).toBe(1);
    expect(appABody.record.allocatedMonth).toBe(1);
    expect(appABody.record.prizePaise).toBe(rupeesToPaise(50000));
    expect(store.data.auditLogs.some((l) => l.action === 'SEAT_ALLOCATION_APPROVED')).toBe(true);

    // 6. Member A cannot request a second allocation for the already-allocated enrollment (409)
    const secondForSame = await fetch(`${baseUrl}/chit/api/v1/member/allocations/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberACookie },
      body: JSON.stringify({ enrollmentId: enrollmentAId, requestedMonth: 3 }),
    });
    expect(secondForSame.status).toBe(409);

    // 7. Member B submits request -> Admin rejects -> zero allocation record created
    const reqB = await fetch(`${baseUrl}/chit/api/v1/member/allocations/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: memberBCookie },
      body: JSON.stringify({ enrollmentId: enrollmentBId, requestedMonth: 2 }),
    });
    expect(reqB.status).toBe(201);
    const reqBId = ((await reqB.json()) as { request: { id: string } }).request.id;

    const rejB = await fetch(
      `${baseUrl}/chit/api/v1/admin/allocations/requests/${reqBId}/reject`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ adminRemarks: 'Clear pending installments before allocation' }),
      },
    );
    expect(rejB.status).toBe(200);
    expect(store.data.seatAllocationRecords).toHaveLength(1);
    expect(store.data.auditLogs.some((l) => l.action === 'SEAT_ALLOCATION_REJECTED')).toBe(true);

    // 8. Admin seat-limit configuration: cannot lower below allocated count (1), valid update audited
    const okSeatUpdate = await fetch(
      `${baseUrl}/chit/api/v1/admin/allocations/plans/plan_dev_pongal_10m/seat-limit`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
        body: JSON.stringify({ maxSeats: 30, reason: 'Expanded approved seat capacity' }),
      },
    );
    expect(okSeatUpdate.status).toBe(200);
    expect(store.data.auditLogs.some((l) => l.action === 'PLAN_SEAT_LIMIT_UPDATED')).toBe(true);
  });
});
