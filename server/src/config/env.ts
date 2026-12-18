import 'dotenv/config';
import { z } from 'zod';

const optionalNonEmpty = z
  .string()
  .trim()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined));

const booleanFlag = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((v) => {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') return ['true', '1', 'yes', 'on'].includes(v.trim().toLowerCase());
    return false;
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    APP_BASE_PATH: z
      .string()
      .default('/chit')
      .refine((v) => v.startsWith('/'), 'APP_BASE_PATH must start with "/"'),
    PUBLIC_APP_URL: z.string().trim().default('https://magizhgroups.in/chit'),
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
    LOCAL_PRIVATE_DATA_DIR: optionalNonEmpty,
    LOCAL_PRIVATE_UPLOAD_DIR: optionalNonEmpty,
    PROOF_STORAGE_DRIVER: z.enum(['local_private', 's3']).default('local_private'),
    S3_ENDPOINT: optionalNonEmpty,
    S3_REGION: optionalNonEmpty,
    S3_BUCKET: optionalNonEmpty,
    S3_ACCESS_KEY_ID: optionalNonEmpty,
    S3_SECRET_ACCESS_KEY: optionalNonEmpty,
    FIELD_ENCRYPTION_KEY: optionalNonEmpty,
    BOOTSTRAP_ADMIN_EMAIL: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .refine((v) => !v || z.string().email().safeParse(v).success, {
        message: 'BOOTSTRAP_ADMIN_EMAIL must be a valid email address.',
      }),
    BOOTSTRAP_ADMIN_PASSWORD: z
      .string()
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined))
      .refine((v) => !v || v.length >= 12, {
        message: 'BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters long.',
      }),
    // Transactional SMTP Email (AIC CLOUD mail.aiccloud.in or any SMTP provider)
    EMAIL_ENABLED: booleanFlag,
    SMTP_HOST: optionalNonEmpty,
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: booleanFlag,
    SMTP_USER: optionalNonEmpty,
    SMTP_PASS: optionalNonEmpty,
    EMAIL_FROM: optionalNonEmpty,
    ADMIN_ALERT_EMAIL: optionalNonEmpty,
    // Future MAGIZH SHOPPING SSO Integration (STRICTLY DISABLED BY DEFAULT)
    SHOPPING_SSO_ENABLED: booleanFlag,
    SHOPPING_SSO_PUBLIC_KEY_PEM: optionalNonEmpty,
    SHOPPING_SSO_ISSUER: z.string().trim().default('magizh-shopping'),
    SHOPPING_SSO_AUDIENCE: z.string().trim().default('magizh-smart-chit'),
    SHOPPING_SSO_MAX_TTL_SECONDS: z.coerce.number().int().min(10).max(300).default(60),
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

    if (env.EMAIL_ENABLED && (!env.SMTP_HOST || !env.EMAIL_FROM)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SMTP_HOST'],
        message: 'SMTP_HOST and EMAIL_FROM are required when EMAIL_ENABLED=true.',
      });
    }

    if (env.SHOPPING_SSO_ENABLED && !env.SHOPPING_SSO_PUBLIC_KEY_PEM) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SHOPPING_SSO_PUBLIC_KEY_PEM'],
        message: 'SHOPPING_SSO_PUBLIC_KEY_PEM (Ed25519/RS256 PEM) is required when SHOPPING_SSO_ENABLED=true.',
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
            'Production startup blocked: FINANCIAL_MODE must be PRODUCTION_RATIFIED.',
        });
      }
      if (!env.FIELD_ENCRYPTION_KEY || env.FIELD_ENCRYPTION_KEY.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['FIELD_ENCRYPTION_KEY'],
          message:
            'Production startup blocked: FIELD_ENCRYPTION_KEY (at least 32 chars / 64 hex chars) is required for AES-256-GCM bank detail encryption.',
        });
      }
    }
  });

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(source);
}
