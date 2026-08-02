// Loaded before any test module. Points the app at the test database and gives
// it a known JWT secret so tests/tokens.ts can mint verifiable tokens.
//
// Set before importing anything from src/, because config/env.ts reads
// process.env at import time.

process.env.NODE_ENV = "test";
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  "postgresql://fixit:fixit@localhost:5432/fixit_test";
process.env.SUPABASE_JWT_SECRET =
  process.env.SUPABASE_JWT_SECRET ?? "test-supabase-jwt-secret-0123456789abcdef";
// No SUPABASE_URL: tokens are HS256-signed and the issuer check is skipped.
delete process.env.SUPABASE_URL;

process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6379";
process.env.API_PUBLIC_URL = "http://localhost:5000";
process.env.LOG_LEVEL = process.env.TEST_LOG_LEVEL ?? "silent";

// Short windows so escalation and escrow can be observed without the suite
// sitting for 15 minutes / 24 hours.
process.env.DISPATCH_ACCEPTANCE_WINDOW_MINUTES = "0.05"; // 3s
process.env.DISPATCH_MAX_ATTEMPTS = "3";
process.env.ESCROW_HOLD_HOURS = "0.001"; // 3.6s
process.env.PRICE_LOCK_MARGIN_PCT = "10";
process.env.MATCH_RADIUS_KM = "15";
process.env.DIAGNOSIS_RATE_LIMIT_PER_MINUTE = "10";

// Third-party integrations stay unconfigured; tests assert the documented
// unconfigured behaviour rather than reaching out to real services.
process.env.RAZORPAY_KEY_ID = "";
process.env.RAZORPAY_KEY_SECRET = "";
process.env.RAZORPAY_WEBHOOK_SECRET = "test-razorpay-webhook-secret";
process.env.HYPERVERGE_WEBHOOK_SECRET = "test-hyperverge-webhook-secret";
process.env.SENTRY_DSN = "";
