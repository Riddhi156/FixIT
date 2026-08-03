import dotenv from "dotenv";
import path from "node:path";

const rawDatabaseUrlBeforeDotenv = process.env.DATABASE_URL;
export const isRender = process.env.RENDER === "true";

// Load fallback .env files from current working directory or bundle directory if present
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, ".env") });
dotenv.config({ path: path.resolve(__dirname, "../.env") });

export const dbUrlFromHostEnv = Boolean(
  rawDatabaseUrlBeforeDotenv && rawDatabaseUrlBeforeDotenv.trim() !== "",
);

function required(name: string, fallback = ""): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    if (fallback) {
      console.warn(`[env] Missing env var ${name}; utilizing fallback value.`);
      return fallback;
    }
    console.warn(`[env] Missing required env var ${name}.`);
    return "";
  }
  return value;
}

function str(name: string, fallback = ""): string {
  const val = process.env[name]?.trim() || fallback;
  return val.replace(/^["']|["']$/g, "");
}

function num(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Env var ${name} must be a number, got "${raw}"`);
  }
  return parsed;
}

function bool(name: string, fallback: boolean): boolean {
  const raw = process.env[name]?.trim().toLowerCase();
  if (raw === undefined || raw === "") return fallback;
  return raw === "1" || raw === "true" || raw === "yes";
}

const supabaseUrl = str("SUPABASE_URL").replace(/\/+$/, "");

export const env = {
  nodeEnv: process.env.NODE_ENV ?? (isRender ? "production" : "development"),
  port: num("API_PORT", 5001),
  databaseUrl: required("DATABASE_URL", "postgres://postgres:postgres@127.0.0.1:5432/fixit_dev"),
  corsOrigins: (process.env.CORS_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),

  // Public base URL the API is reachable at — used to build image_url links
  // and the KYC / payment webhook callback URLs handed to third parties.
  publicUrl: str("API_PUBLIC_URL", "http://localhost:5001"),

  // ─── Supabase Auth (Phase 1) ─────────────────────────────────────────────
  // Tokens are verified against the project's asymmetric JWKS when
  // SUPABASE_URL is set, and against the legacy shared HS256 secret when only
  // SUPABASE_JWT_SECRET is set. At least one is required in production.
  supabaseUrl,
  supabaseJwksUrl: supabaseUrl
    ? `${supabaseUrl}/auth/v1/.well-known/jwks.json`
    : "",
  supabaseJwtIssuer: supabaseUrl ? `${supabaseUrl}/auth/v1` : "",
  supabaseJwtSecret: str("SUPABASE_JWT_SECRET"),
  // Service-role key: needed only to write the app role into a user's
  // app_metadata so it rides along in future tokens. Optional — the profiles
  // table is always the authoritative fallback.
  supabaseServiceRoleKey: str("SUPABASE_SERVICE_ROLE_KEY"),
  supabaseAnonKey: str("SUPABASE_ANON_KEY"),

  // ─── Redis / background queues (Phase 5) ─────────────────────────────────
  redisUrl: str("REDIS_URL", "redis://127.0.0.1:6379"),

  // ─── Matching + dispatch (Phase 3) ───────────────────────────────────────
  // How long the top-ranked worker has to accept before we escalate.
  dispatchAcceptanceWindowMinutes: num("DISPATCH_ACCEPTANCE_WINDOW_MINUTES", 15),
  // How many candidates deep the escalation chain will go before giving up.
  dispatchMaxAttempts: num("DISPATCH_MAX_ATTEMPTS", 5),
  matchRadiusKm: num("MATCH_RADIUS_KM", 15),

  // ─── Payments / escrow (Phase 4) ─────────────────────────────────────────
  razorpayKeyId: str("RAZORPAY_KEY_ID"),
  razorpayKeySecret: str("RAZORPAY_KEY_SECRET"),
  // Separate from the API secret: set in the Razorpay dashboard when you
  // create the webhook, and used to verify X-Razorpay-Signature.
  razorpayWebhookSecret: str("RAZORPAY_WEBHOOK_SECRET"),
  escrowHoldHours: num("ESCROW_HOLD_HOURS", 24),
  // Price-Lock: how far over the quoted maximum a final amount may go before
  // it is auto-flagged as a dispute instead of being accepted.
  priceLockMarginPct: num("PRICE_LOCK_MARGIN_PCT", 10),

  // ─── Push notifications (Phase 6) ────────────────────────────────────────
  // Either inline JSON or a path to the service-account file.
  firebaseServiceAccountJson: str("FIREBASE_SERVICE_ACCOUNT_JSON"),
  firebaseServiceAccountPath: str("FIREBASE_SERVICE_ACCOUNT_PATH"),
  firebaseProjectId: str("FIREBASE_PROJECT_ID"),

  // ─── KYC (Phase 7) ───────────────────────────────────────────────────────
  hypervergeAppId: str("HYPERVERGE_APP_ID"),
  hypervergeAppKey: str("HYPERVERGE_APP_KEY"),
  hypervergeBaseUrl: str("HYPERVERGE_BASE_URL", "https://ind.idv.hyperverge.co"),
  // Shared secret used to authenticate HyperVerge's async result callback.
  hypervergeWebhookSecret: str("HYPERVERGE_WEBHOOK_SECRET"),

  // ─── Security (Phase 8) ──────────────────────────────────────────────────
  diagnosisRateLimitPerMinute: num("DIAGNOSIS_RATE_LIMIT_PER_MINUTE", 10),
  maxUploadBytes: num("MAX_UPLOAD_BYTES", 8 * 1024 * 1024),

  // ─── Observability (Phase 9) ─────────────────────────────────────────────
  sentryDsn: str("SENTRY_DSN"),
  sentryTracesSampleRate: num("SENTRY_TRACES_SAMPLE_RATE", 0.1),
  logLevel: str("LOG_LEVEL", "info"),

  // ─── AI diagnosis engines ────────────────────────────────────────────────
  ollamaBaseUrl: str("OLLAMA_BASE_URL", "http://localhost:11434"),
  ollamaModel: str("OLLAMA_MODEL", "llava:7b"),
  anthropicApiKey: str("ANTHROPIC_API_KEY"),
  anthropicModel: str("ANTHROPIC_MODEL", "claude-opus-4-8"),
  omniRouterApiKey: str("OMNIROUTER_API_KEY"),
  omniRouterBaseUrl: str(
    "OMNIROUTER_BASE_URL",
    "https://openrouter.ai/api/v1/chat/completions",
  ),
  omniRouterDiagnosisModel: str(
    "OMNIROUTER_DIAGNOSIS_MODEL",
    "openai/gpt-4o-mini",
  ),
  groqApiKey: str("GROQ_API_KEY"),
  googleApiKey: str("GOOGLE_API_KEY"),
  groqDiagnosisModel: str("GROQ_DIAGNOSIS_MODEL", "llama-3.3-70b-versatile"),
};

export const isProd = env.nodeEnv === "production" || isRender;

function parseDbHostAndPort(dbUrl: string): { host: string; port: string } {
  try {
    const parsed = new URL(dbUrl);
    return {
      host: parsed.hostname || "unknown",
      port: parsed.port || "5432",
    };
  } catch {
    return { host: "unparseable-url", port: "unknown" };
  }
}

const parsedDb = parseDbHostAndPort(env.databaseUrl);
export const dbHost = parsedDb.host;
export const dbPort = parsedDb.port;

/** True when a Supabase token can actually be verified. */
export const supabaseAuthConfigured =
  Boolean(env.supabaseJwksUrl) || Boolean(env.supabaseJwtSecret);

/** Real Razorpay calls are only possible with both API credentials. */
export const razorpayConfigured =
  Boolean(env.razorpayKeyId) &&
  Boolean(env.razorpayKeySecret) &&
  !env.razorpayKeyId.includes("xxxxx");

export const firebaseConfigured =
  Boolean(env.firebaseServiceAccountJson) ||
  Boolean(env.firebaseServiceAccountPath);

export const hypervergeConfigured =
  Boolean(env.hypervergeAppId) && Boolean(env.hypervergeAppKey);

// In serverless / Netlify production environments, log warning instead of crashing on startup so non-authenticated routes can run.
if (isProd && !supabaseAuthConfigured) {
  console.warn(
    "[env] Supabase Auth is not configured: set SUPABASE_URL (preferred) or SUPABASE_JWT_SECRET. Some authenticated endpoints may fail until configured.",
  );
}
