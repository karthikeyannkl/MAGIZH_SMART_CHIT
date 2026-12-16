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

    if (env.NODE_ENV === 'production') {
      if (origins.some((o) => /localhost|127\.0\.0\.1/i.test(o))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['CLIENT_ORIGIN'],
          message: 'Production CLIENT_ORIGIN must use the approved public HTTPS domain, not localhost.',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(source);
}
