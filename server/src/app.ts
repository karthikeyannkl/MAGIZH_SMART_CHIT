import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { type AppEnv } from './config/env.js';
import { ChitStore, type ChitStoreOptions } from './store/chitStore.js';
import { createPublicRouter } from './modules/public/public.routes.js';
import { createAuthRouter, createPublicActivationRouter } from './modules/auth/auth.routes.js';
import { createMemberRouter } from './modules/member/member.routes.js';
import { createAdminActivationsRouter } from './modules/admin/activations.routes.js';
import { createAdminPortalRouter } from './modules/admin/admin.routes.js';

export interface CreateAppOptions {
  store?: ChitStore;
  storeOptions?: ChitStoreOptions;
}

export function createApp(env: AppEnv, options: CreateAppOptions = {}): {
  app: Express;
  store: ChitStore;
} {
  const store = options.store ?? new ChitStore(options.storeOptions);
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  // Ensure initial dev admin bootstrap completes before serving any route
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

  app.get(`${apiBase}/health`, (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'magizh-smart-chit-api',
      phase: 'phase-5-admin-portal-plan-builder',
      timezone: env.APP_TIMEZONE,
      timestamp: new Date().toISOString(),
    });
  });

  app.use(`${apiBase}/public`, createPublicRouter(store));
  app.use(`${apiBase}/public`, authRateLimiter, createPublicActivationRouter(store));
  app.use(`${apiBase}/auth`, authRateLimiter, createAuthRouter(store, env));
  app.use(`${apiBase}/member`, createMemberRouter(store, env));
  app.use(`${apiBase}/admin`, createAdminActivationsRouter(store, env));
  app.use(`${apiBase}/admin`, createAdminPortalRouter(store, env));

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

  return { app, store };
}
