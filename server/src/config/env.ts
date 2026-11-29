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
  // Unused since image links go through the API (GET /media); still accepted so older env files validate.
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
  TESSERACT_BIN: z.string().min(1).default('tesseract'),
  DECK_OCR_FALLBACK: z.enum(['NONE', 'CLAUDE_CLI']).default('NONE'),
  RATE_LIMIT_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  MAX_COURSE_WEEKS: z.coerce.number().int().positive().max(52).default(20),
  // 32 random bytes, base64. Encrypts BYOK API keys at rest; unset disables
  // saving user keys (the system provider below still works).
  AI_KEY_ENCRYPTION_KEY: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().refine((value) => Buffer.from(value, 'base64').length === 32, {
      message: 'must be 32 bytes encoded as base64'
    }).optional()
  ),
  // Default provider for users without their own key. FAKE builds cards from
  // the source text without any network call and is refused in production.
  AI_SYSTEM_PROVIDER: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.enum(['ANTHROPIC', 'OPENAI', 'OPENAI_COMPATIBLE', 'GEMINI', 'DEEPSEEK', 'FAKE']).optional()
  ),
  AI_SYSTEM_MODEL: z.string().default(''),
  AI_SYSTEM_API_KEY: z.string().default(''),
  AI_SYSTEM_BASE_URL: z.string().default(''),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().default(60_000),
  AI_MAX_RESPONSE_BYTES: z.coerce.number().int().positive().default(1024 * 1024),
  // Lets OPENAI_COMPATIBLE point at a LAN host (e.g. a local model server) in
  // development. Never enable in production: it disables the SSRF guard.
  AI_ALLOW_PRIVATE_BASE_URL: z.stringbool().default(false),
  // Claude Agent (server): the API spawns the owner's `claude` CLI for the admin-only tutor.
  CLAUDE_AGENT_ENABLED: z.stringbool().default(false),
  CLAUDE_BIN: z.string().min(1).default('claude'),
  CLAUDE_CLI_MIN_VERSION: z.string().regex(/^\d+\.\d+\.\d+$/).default('2.1.300'),
  CLAUDE_CLI_MODEL: z.enum(['sonnet', 'opus', 'haiku']).default('sonnet'),
  CLAUDE_PROBE_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  CLAUDE_TURN_TIMEOUT_MS: z.coerce.number().int().positive().default(300_000),
  CLAUDE_IDLE_MS: z.coerce.number().int().positive().default(600_000),
  // Codex (server): the API spawns the host's `codex exec` CLI as an alternative tutor runtime.
  CODEX_AGENT_ENABLED: z.stringbool().default(false),
  CODEX_BIN: z.string().min(1).default('codex'),
  CODEX_CLI_MIN_VERSION: z.string().regex(/^\d+\.\d+\.\d+$/).default('0.163.0'),
  // Empty = the CLI's own default model.
  CODEX_MODEL: z.string().default(''),
  TUTOR_CONTEXT_MAX_CHARS: z.coerce.number().int().positive().default(60_000),
  // How long a learner-ended session waits for the tutor's closing assessment.
  TUTOR_END_GRACE_MS: z.coerce.number().int().positive().default(90_000),
  // Guards GET /status. Unset in production hides the page; unset elsewhere leaves it open.
  STATUS_PAGE_TOKEN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.string().min(16).optional()
  )
}).superRefine((env, context) => {
  if (env.NODE_ENV === 'production' && env.AI_SYSTEM_PROVIDER === 'FAKE') {
    context.addIssue({ code: 'custom', path: ['AI_SYSTEM_PROVIDER'], message: 'FAKE is not allowed in production' });
  }
  if (env.NODE_ENV === 'production' && env.AI_ALLOW_PRIVATE_BASE_URL) {
    context.addIssue({ code: 'custom', path: ['AI_ALLOW_PRIVATE_BASE_URL'], message: 'must be false in production' });
  }
  if (env.AI_SYSTEM_PROVIDER && env.AI_SYSTEM_PROVIDER !== 'FAKE' && (!env.AI_SYSTEM_MODEL || !env.AI_SYSTEM_API_KEY)) {
    context.addIssue({ code: 'custom', path: ['AI_SYSTEM_MODEL'], message: 'AI_SYSTEM_MODEL and AI_SYSTEM_API_KEY are required' });
  }
});

export type Environment = z.infer<typeof envSchema>;

export function validateEnvironment(input: Record<string, unknown>): Environment {
  const result = envSchema.safeParse(input);
  if (!result.success) {
    throw new Error(`Invalid environment: ${z.prettifyError(result.error)}`);
  }
  return result.data;
}
