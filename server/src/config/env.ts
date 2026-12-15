// The only place the server reads configuration (PRD §15.1).
// Every variable is validated at boot; the process exits with a clear list of
// what is missing or invalid instead of failing later at first use.
// Variables the server doesn't read yet (auth, OAuth, Pusher, QStash, Gemini,
// MockGateway, seed) join this schema in the task that first uses them.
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

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, "Must be a mongodb:// URI"),
  APP_URL: z.url(),
  // Exact proxy hop count, never `true` (PRD §6).
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(1),

  // Drivers (PRD §8.3). Each lists only the drivers built so far: the real
  // ones are added by the phase that needs them.
  MAIL_DRIVER: z.enum(["console"]),
  STORAGE_DRIVER: z.enum(["local"]),
  UPLOAD_DIR: z.string().default("./uploads"),
  JOB_DRIVER: z.enum(["local"]),
  REALTIME_DRIVER: z.enum(["noop"]),
  PAYMENT_DRIVER: z.enum(["fake"]),
  TRANSLATE_DRIVER: z.enum(["fake"]),

  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),

  // Only the seed reads these; it fails with a clear message when unset.
  SEED_ADMIN_EMAIL: z.email().optional(),
  SEED_ADMIN_PASSWORD: z.string().min(1).optional(),

  // Set by Vercel on deployments; reported by GET /health.
  VERCEL_GIT_COMMIT_SHA: z.string().optional(),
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
