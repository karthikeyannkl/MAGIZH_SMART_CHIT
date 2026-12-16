import 'dotenv/config';
import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    APP_BASE_PATH: z
      .string()
      .default('/chit')
      .refine((v) => v.startsWith('/'), 'APP_BASE_PATH must start with "/"'),
    PORT: z.coerce.number().int().positive().default(4001),
    CLIENT_ORIGIN: z.string().min(1).default('http://localhost:5173'),
    APP_TIMEZONE: z.string().default('Asia/Kolkata'),
    TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
    DATABASE_URL: z
      .string()
      .trim()
      .refine(
        (v) => v.length === 0 || /^postgres(ql)?:\/\//i.test(v),
        'DATABASE_URL must be a valid postgresql:// connection string.',
      )
      .optional(),
    FINANCIAL_MODE: z
      .enum(['STAGING_TEST_ONLY', 'PRODUCTION_RATIFIED'])
      .default('STAGING_TEST_ONLY'),
    COOKIE_SAME_SITE: z.enum(['lax', 'none']).default('lax'),
    MEMBER_COOKIE_NAME: z.string().default('magizh_chit_member_sid'),
    ADMIN_COOKIE_NAME: z.string().default('magizh_chit_admin_sid'),
    MEMBER_SESSION_HOURS: z.coerce.number().int().positive().default(24),
    ADMIN_SESSION_HOURS: z.coerce.number().int().positive().default(4),
    LOCAL_PRIVATE_DATA_DIR: z.string().optional(),
    LOCAL_PRIVATE_UPLOAD_DIR: z.string().optional(),
    BOOTSTRAP_ADMIN_EMAIL: z.string().email().optional(),
    BOOTSTRAP_ADMIN_PASSWORD: z.string().min(12).optional(),
  })
  .superRefine((env, ctx) => {
    const origins = env.CLIENT_ORIGIN.split(',')
      .map((o) => o.trim())
      .filter(Boolean);

    if (origins.includes('*')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CLIENT_ORIGIN'],
        message: 'Wildcard "*" CLIENT_ORIGIN is forbidden when credentials are enabled.',
      });
    }

    if ((env.NODE_ENV === 'staging' || env.NODE_ENV === 'production') && !env.DATABASE_URL) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL is strictly required in staging and production environments.',
      });
    }

    if (env.NODE_ENV === 'production') {
      if (origins.some((o) => /localhost|127\.0\.0\.1/i.test(o))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLIENT_ORIGIN'],
          message: 'Production CLIENT_ORIGIN must use the approved public HTTPS domain, not localhost.',
        });
      }
      if (env.FINANCIAL_MODE !== 'PRODUCTION_RATIFIED') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['FINANCIAL_MODE'],
          message:
            'Production startup blocked: FINANCIAL_MODE must be PRODUCTION_RATIFIED only after Q1-Open..Q6-Open business rules are formally approved.',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(source);
}
