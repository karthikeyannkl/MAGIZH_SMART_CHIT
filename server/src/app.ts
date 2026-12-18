import { resolve } from 'node:path';
import type { PrismaClient } from '@prisma/client';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { type AppEnv } from './config/env.js';
import { ChitStore, type ChitStoreOptions } from './store/chitStore.js';
import { ProofStorage } from './storage/proofStorage.js';
import { checkDatabaseHealth, getPrismaClient } from './db/prisma.js';
import { bootstrapInitialAdminPrisma } from './db/adminManagement.js';
import { hydrateStoreFromPostgres, PostgresSyncQueue } from './db/prismaPersistence.js';
import { createPublicRouter } from './modules/public/public.routes.js';
import { createAuthRouter, createPublicActivationRouter } from './modules/auth/auth.routes.js';
import { createShoppingIntegrationRouter } from './modules/auth/shoppingIntegration.routes.js';
import { createMemberRouter } from './modules/member/member.routes.js';
import { EmailService } from './services/emailService.js';
import { createAdminActivationsRouter } from './modules/admin/activations.routes.js';
import { createAdminPortalRouter } from './modules/admin/admin.routes.js';
import {
  createAdminPaymentsRouter,
  createMemberPaymentsRouter,
} from './modules/payments/payments.routes.js';
import {
  createAdminReferralsRouter,
  createMemberReferralsRouter,
} from './modules/referrals/referrals.routes.js';
import {
  createAdminAllocationsRouter,
  createMemberAllocationsRouter,
} from './modules/allocations/allocations.routes.js';
import { createAdminReportsRouter } from './modules/reports/reports.routes.js';
import {
  createAdminNotificationsRouter,
  createMemberNotificationsRouter,
} from './modules/notifications/notifications.routes.js';
import {
  assertCommissionPolicyAllowedForEnv,
  DEFAULT_COMMISSION_POLICY,
} from './config/commissionPolicy.js';
import type { CommissionPolicySnapshot } from '@magizh/shared';

export interface CreateAppOptions {
  store?: ChitStore;
  storeOptions?: ChitStoreOptions;
  proofStorage?: ProofStorage;
  emailService?: EmailService;
  commissionPolicy?: CommissionPolicySnapshot;
  prisma?: PrismaClient;
}

export function createApp(env: AppEnv, options: CreateAppOptions = {}): {
  app: Express;
  store: ChitStore;
  proofStorage: ProofStorage;
  emailService: EmailService;
  prisma?: PrismaClient;
  flushPersistence: () => Promise<void>;
} {
  // Enforce ratified financial mode in Production
  assertCommissionPolicyAllowedForEnv(env);

  const shouldUsePostgres = Boolean(
    options.prisma || (env.DATABASE_URL && env.NODE_ENV !== 'test'),
  );
  const prisma = options.prisma ?? (shouldUsePostgres ? getPrismaClient(env.DATABASE_URL) : undefined);
  const syncQueue = prisma ? new PostgresSyncQueue(prisma) : undefined;
  const emailService = options.emailService ?? new EmailService(env);

  const defaultStoreFilePath = env.LOCAL_PRIVATE_DATA_DIR
    ? resolve(env.LOCAL_PRIVATE_DATA_DIR, `magizh-chit-${env.NODE_ENV}-store.json`)
    : undefined;

  const explicitBootstrapConfigured = Boolean(
    env.BOOTSTRAP_ADMIN_EMAIL && env.BOOTSTRAP_ADMIN_PASSWORD,
  );
  const allowStarterCatalog =
    env.NODE_ENV === 'production' ? false : (options.storeOptions?.seedStarterPlans ?? true);

  const store =
    options.store ??
    new ChitStore({
      // When PostgreSQL is active (always true in Staging/Production), NEVER write local JSON files.
      persist: prisma ? false : (options.storeOptions?.persist ?? true),
      filePath: defaultStoreFilePath,
      seedStarterPlans: allowStarterCatalog,
      seedDevAdmin: prisma ? false : (options.storeOptions?.seedDevAdmin ?? explicitBootstrapConfigured),
      devAdminEmail: options.storeOptions?.devAdminEmail ?? env.BOOTSTRAP_ADMIN_EMAIL,
      devAdminPassword: options.storeOptions?.devAdminPassword ?? env.BOOTSTRAP_ADMIN_PASSWORD,
      onSave: syncQueue ? (s) => void syncQueue.enqueue(s) : options.storeOptions?.onSave,
      onCommit: syncQueue ? (s) => syncQueue.commit(s) : options.storeOptions?.onCommit,
      ...(options.storeOptions && !prisma ? options.storeOptions : {}),
    });

  if (prisma) {
    const pgInit = (async () => {
      await bootstrapInitialAdminPrisma(prisma, env);
      await hydrateStoreFromPostgres(prisma, store, {
        seedStarterPlansWhenEmpty: env.NODE_ENV !== 'production',
        fieldEncryptionKey: env.FIELD_ENCRYPTION_KEY,
      });
    })();
    store.setReadyPromise(pgInit);
  }

  const proofStorage =
    options.proofStorage ??
    new ProofStorage({
      persist: options.storeOptions?.persist ?? true,
      driver: env.PROOF_STORAGE_DRIVER,
      baseDir: env.LOCAL_PRIVATE_UPLOAD_DIR ? resolve(env.LOCAL_PRIVATE_UPLOAD_DIR) : undefined,
    });
  const app = express();

  if (env.TRUST_PROXY > 0) {
    app.set('trust proxy', env.TRUST_PROXY);
  }

  const allowedOrigins = new Set(
    env.CLIENT_ORIGIN.split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean),
  );

  app.disable('x-powered-by');
  app.use(
    helmet({
      frameguard: { action: 'deny' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.has(origin.replace(/\/$/, ''))) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  // CSRF Origin defense-in-depth for state-changing requests (paired with SameSite=Lax HttpOnly cookies)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }
    const originHeader = req.get('origin');
    if (originHeader) {
      const normalized = originHeader.trim().replace(/\/$/, '');
      const hostOrigin = req.get('host') ? `${req.protocol}://${req.get('host')}` : '';
      if (!allowedOrigins.has(normalized) && normalized !== hostOrigin) {
        res.status(403).json({
          error: 'CSRF_ORIGIN_DENIED',
          message: 'Cross-origin state-changing requests are not permitted.',
        });
        return;
      }
    }
    next();
  });

  const noStorePrivateData = (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    next();
  };

  app.use(async (_req: Request, _res: Response, next: NextFunction) => {
    try {
      await store.ready();
      next();
    } catch (err) {
      next(err);
    }
  });

  const apiBase = `${env.APP_BASE_PATH.replace(/\/$/, '')}/api/v1`;

  const authRateLimiter =
    env.NODE_ENV === 'test'
      ? (_req: Request, _res: Response, next: NextFunction) => next()
      : rateLimit({
          windowMs: 15 * 60 * 1000,
          max: 40,
          standardHeaders: true,
          legacyHeaders: false,
          message: {
            error: 'RATE_LIMITED',
            message: 'Too many requests. Please wait a few minutes and try again.',
          },
        });

  app.get(`${apiBase}/health`, async (_req: Request, res: Response) => {
    const dbConnected = prisma ? await checkDatabaseHealth(prisma) : null;
    const storageHealthy = proofStorage.checkHealth();
    const isHealthy = (!prisma || dbConnected === true) && storageHealthy;
    const statusCode = isHealthy ? 200 : 503;
    res.status(statusCode).json({
      status: statusCode === 200 ? 'ok' : 'degraded',
      service: 'magizh-smart-chit-api',
      environment: env.NODE_ENV,
      financialMode: env.FINANCIAL_MODE,
      database: prisma ? (dbConnected ? 'connected' : 'disconnected') : 'in-memory-test',
      storage: {
        driver: proofStorage.getDriver(),
        healthy: storageHealthy,
      },
      email: emailService.isSmtpConfigured() ? 'smtp-configured' : 'disabled',
      shoppingSsoEnabled: env.SHOPPING_SSO_ENABLED,
      release: 'production-aic-cloud',
      timezone: env.APP_TIMEZONE,
      timestamp: new Date().toISOString(),
    });
  });

  app.get(`${apiBase}/ready`, async (_req: Request, res: Response) => {
    const dbConnected = prisma ? await checkDatabaseHealth(prisma) : true;
    const storageHealthy = proofStorage.checkHealth();
    const ready = dbConnected && storageHealthy;
    res.status(ready ? 200 : 503).json({
      ready,
      database: prisma ? (dbConnected ? 'connected' : 'disconnected') : 'in-memory-test',
      storage: storageHealthy ? 'writable' : 'unavailable',
      timestamp: new Date().toISOString(),
    });
  });

  const commissionPolicy = options.commissionPolicy ?? DEFAULT_COMMISSION_POLICY;

  app.use(`${apiBase}/public`, createPublicRouter(store));
  app.use(`${apiBase}/public`, authRateLimiter, createPublicActivationRouter(store, emailService));
  app.use(`${apiBase}/auth`, noStorePrivateData, authRateLimiter, createAuthRouter(store, env, emailService));
  app.use(`${apiBase}/auth`, noStorePrivateData, authRateLimiter, createShoppingIntegrationRouter(store, env));
  app.use(`${apiBase}/member`, noStorePrivateData, createMemberRouter(store, env));
  app.use(`${apiBase}/member`, noStorePrivateData, createMemberPaymentsRouter(store, proofStorage, env, emailService));
  app.use(`${apiBase}/member`, noStorePrivateData, createMemberReferralsRouter(store, env));
  app.use(`${apiBase}/member`, noStorePrivateData, createMemberAllocationsRouter(store, env));
  app.use(`${apiBase}/member`, noStorePrivateData, createMemberNotificationsRouter(store, env));
  app.use(`${apiBase}/admin`, noStorePrivateData, createAdminActivationsRouter(store, env, emailService));
  app.use(`${apiBase}/admin`, noStorePrivateData, createAdminPortalRouter(store, env));
  app.use(
    `${apiBase}/admin`,
    noStorePrivateData,
    createAdminPaymentsRouter(store, proofStorage, env, commissionPolicy, prisma, emailService),
  );
  app.use(`${apiBase}/admin`, noStorePrivateData, createAdminReferralsRouter(store, env, commissionPolicy));
  app.use(`${apiBase}/admin`, noStorePrivateData, createAdminAllocationsRouter(store, env));
  app.use(`${apiBase}/admin`, noStorePrivateData, createAdminReportsRouter(store, env));
  app.use(`${apiBase}/admin`, noStorePrivateData, createAdminNotificationsRouter(store, env));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'The requested MAGIZH SMART CHIT endpoint does not exist.',
    });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const isProd = env.NODE_ENV === 'production';
    res.status(500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: isProd ? 'An unexpected error occurred.' : err.message,
    });
  });

  return {
    app,
    store,
    proofStorage,
    emailService,
    prisma,
    flushPersistence: async () => {
      if (syncQueue) await syncQueue.flush();
    },
  };
}
