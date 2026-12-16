import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../server/src/config/env.js';
import { ChitStore } from '../../server/src/store/chitStore.js';
import { seedStagingData } from '../../server/src/scripts/seedStaging.js';
import { createApp } from '../../server/src/app.js';

describe('Phase 11 — Staging Readiness, Env Hardening & Production Seed Guard', () => {
  it('validates staging/production env guards and blocks wildcard or localhost production origins', () => {
    const stagingEnv = loadEnv({
      NODE_ENV: 'staging',
      APP_BASE_PATH: '/chit',
      PORT: '4001',
      TRUST_PROXY: '1',
      CLIENT_ORIGIN: 'https://staging.magizhgroups.in',
      APP_TIMEZONE: 'Asia/Kolkata',
    });
    expect(stagingEnv.NODE_ENV).toBe('staging');
    expect(stagingEnv.TRUST_PROXY).toBe(1);

    expect(() =>
      loadEnv({
        NODE_ENV: 'staging',
        CLIENT_ORIGIN: '*',
      }),
    ).toThrow(/Wildcard/);

    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        CLIENT_ORIGIN: 'http://localhost:5173',
      }),
    ).toThrow(/Production CLIENT_ORIGIN/);
  });

  it('refuses to run staging seed in production and seeds cleanly + idempotently in staging with zero fake ledger entries', async () => {
    const prodStore = new ChitStore({ persist: false, seedDevAdmin: false });
    await expect(seedStagingData(prodStore, { nodeEnv: 'production' })).rejects.toThrow(
      /STAGING_SEED_FORBIDDEN_IN_PRODUCTION/,
    );

    const stagingStore = new ChitStore({
      persist: false,
      seedDevAdmin: true,
      devAdminEmail: 'staging-admin@magizhgroups.in',
      devAdminPassword: 'StagingAdminPass2026!',
    });

    const first = await seedStagingData(stagingStore, { nodeEnv: 'staging' });
    expect(first.seeded).toBe(true);
    expect(first.createdMemberCodes).toHaveLength(3);
    expect(stagingStore.data.paymentLedger).toHaveLength(0);
    expect(stagingStore.data.commissionLedger).toHaveLength(0);
    expect(
      stagingStore.data.auditLogs.some((a) => a.action === 'STAGING_CONTROLLED_SEED'),
    ).toBe(true);

    // Idempotent second run does not duplicate test accounts
    const second = await seedStagingData(stagingStore, { nodeEnv: 'staging' });
    expect(second.seeded).toBe(false);
    expect(stagingStore.data.memberProfiles).toHaveLength(3);
  });

  it('never auto-seeds hardcoded dev admin credentials in production when bootstrap env vars are absent', async () => {
    const prodEnv = loadEnv({
      NODE_ENV: 'production',
      APP_BASE_PATH: '/chit',
      PORT: '4001',
      TRUST_PROXY: '1',
      CLIENT_ORIGIN: 'https://magizhgroups.in',
      APP_TIMEZONE: 'Asia/Kolkata',
    });
    const { store } = createApp(prodEnv, { storeOptions: { persist: false } });
    await store.ready();
    expect(store.data.adminUsers).toHaveLength(0);
  });
});
