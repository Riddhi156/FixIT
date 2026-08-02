import { Router } from "express";
import {
  env,
  firebaseConfigured,
  hypervergeConfigured,
  razorpayConfigured,
  supabaseAuthConfigured,
} from "../config/env";
import { checkPostgres } from "../db/pool";
import { checkRedis } from "../lib/redis";
import { sentryEnabled } from "../observability/sentry";
import { queueHealth } from "../queues";

export const healthRouter = Router();

// ─── Health checks that actually check something ────────────────────────────
//
// The previous handler returned {status:"ok"} unconditionally, so an API with a
// dead database reported itself healthy and stayed in the load balancer pool.
//
//   GET /health        — liveness: is the process up? (cheap, no I/O)
//   GET /health/ready  — readiness: are Postgres and Redis actually usable?
//                        Returns 503 when a hard dependency is down, which is
//                        what a load balancer or Kubernetes probe needs.

healthRouter.get("/", (_req, res) => {
  res.json({
    status: "ok",
    service: "fixit-api",
    env: env.nodeEnv,
    uptime_s: Math.round(process.uptime()),
  });
});

healthRouter.get("/ready", async (_req, res) => {
  const [postgres, redis] = await Promise.all([checkPostgres(), checkRedis()]);
  const queues = await queueHealth();

  // Postgres is non-negotiable. Redis degrades the service (rate limiting falls
  // back to per-process, background jobs stop draining) but requests still
  // succeed, so it is reported as degraded rather than down.
  const ready = postgres.ok;
  const degraded = ready && (!redis.ok || !queues.ok);

  res.status(ready ? 200 : 503).json({
    status: !ready ? "unavailable" : degraded ? "degraded" : "ok",
    checks: {
      postgres,
      redis,
      queues,
    },
    integrations: {
      supabase_auth: supabaseAuthConfigured,
      razorpay: razorpayConfigured,
      firebase_push: firebaseConfigured,
      hyperverge_kyc: hypervergeConfigured,
      sentry: sentryEnabled(),
    },
    env: env.nodeEnv,
  });
});
