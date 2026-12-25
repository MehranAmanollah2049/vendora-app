// The only place the server reads configuration (PRD §15.1).
// Every variable is validated at boot; the process exits with a clear list of
// what is missing or invalid instead of failing later at first use.
import { z } from "zod";

const LOG_LEVELS = [
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
] as const;

/** At least 32 random bytes, written as base64 (PRD §6). */
const secret = z
  .string()
  .refine(
    (v) => Buffer.from(v, "base64").length >= 32,
    "Must be at least 32 random bytes, base64-encoded",
  );

const schema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    MONGODB_URI: z
      .string()
      .regex(/^mongodb(\+srv)?:\/\//, "Must be a mongodb:// URI"),
    APP_URL: z.url(),
    // Public server origin: QStash calls the job handlers back here.
    SERVER_URL: z.url().optional(),
    // Exact proxy hop count, never `true` (PRD §6).
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),

    // Auth (PRD §5).
    JWT_SECRET: secret,
    CSRF_SECRET: secret,
    CODE_HMAC_SECRET: secret,
    OAUTH_COOKIE_SECRET: secret,
    // Encrypts authenticator-app secrets at rest (PRD §5).
    TOTP_ENCRYPTION_KEY: secret,
    // Passkeys (PRD §5): the client's domain and origin, where the browser
    // makes them. Default to APP_URL's.
    WEBAUTHN_RP_ID: z.string().min(1).optional(),
    WEBAUTHN_ORIGIN: z.url().optional(),
    GOOGLE_CLIENT_ID: z.string().min(1),
    GOOGLE_CLIENT_SECRET: z.string().min(1),
    TELEGRAM_BOT_TOKEN: z
      .string()
      .regex(/^\d+:./, "Must be the token @BotFather sent, like 123456:AA…"),
    COOKIE_SECURE: z.enum(["true", "false"]).transform((v) => v === "true"),

    // Drivers (PRD §8.3). Each lists only the drivers built so far: the real
    // ones are added by the phase that needs them.
    MAIL_DRIVER: z.enum(["console", "smtp"]),
    // Gmail address and app password, for the smtp driver only.
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
    MAIL_FROM: z.string().optional(),
    STORAGE_DRIVER: z.enum(["local", "vercel-blob"]),
    UPLOAD_DIR: z.string().default("./uploads"),
    // For the vercel-blob driver only; Vercel sets it when the store is linked.
    BLOB_READ_WRITE_TOKEN: z.string().optional(),
    JOB_DRIVER: z.enum(["local", "qstash"]),
    // For the qstash driver only, all from the same region.
    QSTASH_URL: z.url().optional(),
    QSTASH_TOKEN: z.string().optional(),
    QSTASH_CURRENT_SIGNING_KEY: z.string().optional(),
    QSTASH_NEXT_SIGNING_KEY: z.string().optional(),
    REALTIME_DRIVER: z.enum(["noop", "pusher"]),
    // For the pusher driver only.
    PUSHER_APP_ID: z.string().optional(),
    PUSHER_KEY: z.string().optional(),
    PUSHER_SECRET: z.string().optional(),
    PUSHER_CLUSTER: z.string().optional(),
    PAYMENT_DRIVER: z.enum(["fake", "mockgateway"]),
    // For the mockgateway driver only.
    MOCKGATEWAY_SLUG: z.string().optional(),
    MOCKGATEWAY_API_KEY: z.string().optional(),
    MOCKGATEWAY_WEBHOOK_SECRET: z.string().optional(),
    // Translations, voice search and review summaries; without a key there
    // are none.
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_MODEL: z.string().default("gemini-helium"),
    // Translations and review summaries when Gemini fails or has no key.
    GROQ_API_KEY: z.string().optional(),
    GROQ_MODEL: z.string().default("openai/gpt-oss-120b"),

    // Who we are to OpenStreetMap's Nominatim (PRD §4.22); its policy asks for a
    // way to reach us, so without one APP_URL stands in.
    NOMINATIM_USER_AGENT: z.string().optional(),

    LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),

    // Only the seed reads these; it fails with a clear message when unset.
    SEED_ADMIN_EMAIL: z.email().optional(),
    SEED_ADMIN_PASSWORD: z.string().min(1).optional(),

    // Set by Vercel on deployments; reported by GET /health.
    VERCEL_GIT_COMMIT_SHA: z.string().optional(),
    // Set by Vercel; previews use their own database (PRD §16.3).
    VERCEL_ENV: z.enum(["production", "preview", "development"]).optional(),
  })
  .superRefine((env, ctx) => {
    const problem = (key: keyof typeof env, message: string) =>
      ctx.addIssue({ code: "custom", path: [key], message });
    if (env.MAIL_DRIVER === "smtp") {
      for (const key of ["SMTP_USER", "SMTP_PASS", "MAIL_FROM"] as const) {
        if (!env[key]) problem(key, "Required when MAIL_DRIVER=smtp");
      }
    }
    if (env.STORAGE_DRIVER === "vercel-blob" && !env.BLOB_READ_WRITE_TOKEN) {
      problem(
        "BLOB_READ_WRITE_TOKEN",
        "Required when STORAGE_DRIVER=vercel-blob",
      );
    }
    if (env.REALTIME_DRIVER === "pusher") {
      for (const key of [
        "PUSHER_APP_ID",
        "PUSHER_KEY",
        "PUSHER_SECRET",
        "PUSHER_CLUSTER",
      ] as const) {
        if (!env[key]) problem(key, "Required when REALTIME_DRIVER=pusher");
      }
    }
    if (env.JOB_DRIVER === "qstash") {
      for (const key of [
        "SERVER_URL",
        "QSTASH_URL",
        "QSTASH_TOKEN",
        "QSTASH_CURRENT_SIGNING_KEY",
        "QSTASH_NEXT_SIGNING_KEY",
      ] as const) {
        if (!env[key]) problem(key, "Required when JOB_DRIVER=qstash");
      }
    }
    if (env.PAYMENT_DRIVER === "mockgateway") {
      for (const key of [
        "MOCKGATEWAY_SLUG",
        "MOCKGATEWAY_API_KEY",
        "MOCKGATEWAY_WEBHOOK_SECRET",
      ] as const) {
        if (!env[key]) problem(key, "Required when PAYMENT_DRIVER=mockgateway");
      }
    }
    if (env.NODE_ENV === "production") {
      // The console driver prints sign-in codes: never into production logs.
      if (env.MAIL_DRIVER === "console") {
        problem("MAIL_DRIVER", "Must be smtp in production");
      }
      if (!env.COOKIE_SECURE) {
        problem("COOKIE_SECURE", "Must be true in production");
      }
    }
  });

export type Env = z.infer<typeof schema>;

export class EnvError extends Error {
  constructor(readonly problems: string[]) {
    super(
      `Invalid server environment (see server/.env.example):\n${problems
        .map((p) => `  - ${p}`)
        .join("\n")}`,
    );
    this.name = "EnvError";
  }
}

/** Validates raw values; throws an EnvError listing every problem. */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  // Empty strings count as "not set", so `KEY=` in .env reads as missing.
  const cleaned = Object.fromEntries(
    Object.entries(raw).filter(([, v]) => v !== undefined && v !== ""),
  );
  const result = schema.safeParse(cleaned);
  if (!result.success) {
    throw new EnvError(
      result.error.issues.map(
        (issue) => `${issue.path.join(".") || "(env)"}: ${issue.message}`,
      ),
    );
  }
  return result.data;
}

function loadDotEnv() {
  // Local development reads server/.env; real environment variables win.
  // Deployments have no .env file and set variables in the platform.
  // Tests set their own environment and never read the real secrets.
  if (process.env.NODE_ENV === "test") return;
  try {
    process.loadEnvFile(".env");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

let cached: Env | undefined;

/** The validated environment, loaded once per process. */
export function getEnv(): Env {
  if (!cached) {
    loadDotEnv();
    cached = parseEnv(process.env);
  }
  return cached;
}
