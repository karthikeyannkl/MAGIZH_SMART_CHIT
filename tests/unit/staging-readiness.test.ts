import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../server/src/config/env.js';
import { ChitStore } from '../../server/src/store/chitStore.js';
import { seedStagingData } from '../../server/src/scripts/seedStaging.js';
import { assertCommissionPolicyAllowedForEnv } from '../../server/src/config/commissionPolicy.js';

describe('Phase 11 & Staging Hardening — Env Guards, DATABASE_URL, Ratification Gate & Seed Safety', () => {
  it('enforces DATABASE_URL in staging/production, blocks wildcard/localhost prod origins, and blocks unratified production financial mode', () => {
    const stagingEnv = loadEnv({
      NODE_ENV: 'staging',
      APP_BASE_PATH: '/chit',
      PORT: '4001',
      TRUST_PROXY: '1',
      CLIENT_ORIGIN: 'https://magizh-smart-chit-1.onrender.com',
      DATABASE_URL: 'postgresql://magizh_chit_staging:secret@db.internal:5432/magizh_chit_staging',
      FINANCIAL_MODE: 'STAGING_TEST_ONLY',
      APP_TIMEZONE: 'Asia/Kolkata',
    });
    expect(stagingEnv.NODE_ENV).toBe('staging');
    expect(stagingEnv.TRUST_PROXY).toBe(1);
    expect(stagingEnv.DATABASE_URL).toContain('postgresql://');
    expect(() => assertCommissionPolicyAllowedForEnv(stagingEnv)).not.toThrow();

    // Missing DATABASE_URL in staging -> rejected
    expect(() =>
      loadEnv({
        NODE_ENV: 'staging',
        CLIENT_ORIGIN: 'https://staging.magizhgroups.in',
      }),
    ).toThrow(/DATABASE_URL is strictly required/);

    // Wildcard CORS origin -> rejected
    expect(() =>
      loadEnv({
        NODE_ENV: 'staging',
        CLIENT_ORIGIN: '*',
        DATABASE_URL: 'postgresql://u:p@db:5432/magizh_chit_staging',
      }),
    ).toThrow(/Wildcard/);

    // Localhost origin in production -> rejected
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        CLIENT_ORIGIN: 'http://localhost:5173',
        DATABASE_URL: 'postgresql://u:p@db:5432/magizh_chit_prod',
        FINANCIAL_MODE: 'PRODUCTION_RATIFIED',
      }),
    ).toThrow(/Production CLIENT_ORIGIN/);

    // Unratified financial mode in production -> rejected
    expect(() =>
      loadEnv({
        NODE_ENV: 'production',
        CLIENT_ORIGIN: 'https://magizhgroups.in',
        DATABASE_URL: 'postgresql://u:p@db:5432/magizh_chit_prod',
        FINANCIAL_MODE: 'STAGING_TEST_ONLY',
      }),
    ).toThrow(/PRODUCTION_RATIFIED/);
  });

  it('refuses to run staging seed in production and seeds cleanly + idempotently in staging with zero fake ledger entries', async () => {
    const prodStore = new ChitStore({ persist: false, seedDevAdmin: false });
    await expect(seedStagingData(prodStore, { nodeEnv: 'production' })).rejects.toThrow(
      /STAGING_SEED_FORBIDDEN_IN_PRODUCTION/,
    );

    const stagingStore = new ChitStore({
      persist: false,
      seedDevAdmin: true,
      devAdminEmail: 'staging-admin@example.com',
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

  it('never creates hardcoded fallback admin credentials when explicit bootstrap env vars are absent', async () => {
    const store = new ChitStore({ persist: false, seedDevAdmin: true });
    await store.ready();
    expect(store.data.adminUsers).toHaveLength(0);
    expect(store.data.users).toHaveLength(0);
  });
});
