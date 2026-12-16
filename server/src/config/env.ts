import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
  APP_BASE_PATH: z.string().default('/chit'),
  PORT: z.coerce.number().int().positive().default(4001),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  APP_TIMEZONE: z.string().default('Asia/Kolkata'),
  MEMBER_COOKIE_NAME: z.string().default('magizh_chit_member_sid'),
  ADMIN_COOKIE_NAME: z.string().default('magizh_chit_admin_sid'),
  MEMBER_SESSION_HOURS: z.coerce.number().int().positive().default(24),
  ADMIN_SESSION_HOURS: z.coerce.number().int().positive().default(4),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  return envSchema.parse(source);
}
