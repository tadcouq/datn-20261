import { z } from 'zod';

const durationPattern = /^\d+[smhd]$/;

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(3000),
  API_PREFIX: z.string().min(1).default('v1'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().regex(durationPattern).default('15m'),
  JWT_REFRESH_TTL: z.string().regex(durationPattern).default('30d'),
  CORS_ORIGINS: z.string().default(''),
  ADMIN_EMAILS: z.string().default(''),
  S3_ENDPOINT: z.string().url(),
  S3_PUBLIC_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_BUCKET: z.string().min(3),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(8),
  S3_FORCE_PATH_STYLE: z.stringbool().default(true),
  SIGNED_URL_TTL_SECONDS: z.coerce.number().int().positive().default(300),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  MAX_DECK_UPLOAD_BYTES: z.coerce.number().int().positive().default(50 * 1024 * 1024),
  MAX_DECK_PAGES: z.coerce.number().int().positive().default(200),
  MATCH_MIN_OCR_CHARACTERS: z.coerce.number().int().positive().default(15),
  JOB_MAX_ATTEMPTS: z.coerce.number().int().positive().max(10).default(3),
  JOB_BACKOFF_MS: z.coerce.number().int().positive().default(5_000),
  DECK_WORKER_CONCURRENCY: z.coerce.number().int().positive().max(4).default(1),
  DECK_TOOL_TIMEOUT_MS: z.coerce.number().int().positive().default(120_000),
  LIBREOFFICE_BIN: z.string().min(1).default('soffice'),
  PDFINFO_BIN: z.string().min(1).default('pdfinfo'),
  PDFTOPPM_BIN: z.string().min(1).default('pdftoppm'),
  PDFTOTEXT_BIN: z.string().min(1).default('pdftotext'),
  MAX_GROUP_MEMBERS: z.coerce.number().int().positive().default(20),
  INVITE_TTL_HOURS: z.coerce.number().int().positive().default(72),
  RATE_LIMIT_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  MAX_COURSE_WEEKS: z.coerce.number().int().positive().max(52).default(20),
  // Guards GET /status. Unset in production hides the page; unset elsewhere leaves it open.
  STATUS_PAGE_TOKEN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(16).optional()
  )
});

export type Environment = z.infer<typeof envSchema>;

export function validateEnvironment(input: Record<string, unknown>): Environment {
  const result = envSchema.safeParse(input);
  if (!result.success) {
    throw new Error(`Invalid environment: ${z.prettifyError(result.error)}`);
  }
  return result.data;
}
