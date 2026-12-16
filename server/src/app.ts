import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { type AppEnv } from './config/env.js';
import { createPublicRouter } from './modules/public/public.routes.js';

export function createApp(env: AppEnv): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  const apiBase = `${env.APP_BASE_PATH.replace(/\/$/, '')}/api/v1`;

  app.get(`${apiBase}/health`, (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'magizh-smart-chit-api',
      phase: 'phase-2-public-website',
      timezone: env.APP_TIMEZONE,
      timestamp: new Date().toISOString(),
    });
  });

  app.use(`${apiBase}/public`, createPublicRouter());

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

  return app;
}
