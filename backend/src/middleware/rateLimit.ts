import type { RequestHandler } from "express";
import {
  RateLimiterMemory,
  RateLimiterRedis,
  type RateLimiterAbstract,
} from "rate-limiter-flexible";
import { env } from "../config/env";
import { getRedis } from "../lib/redis";
import { logger } from "../observability/logger";
import { ApiError } from "./errorHandler";

// ─── Per-user rate limiting ─────────────────────────────────────────────────
//
// Redis-backed so the budget is shared across every API instance — a per-process
// counter would let N replicas serve N times the intended limit.
//
// `insuranceLimiter` is an in-process fallback: if Redis goes down the endpoint
// keeps working but stays limited, rather than either failing closed (outage) or
// open (unmetered spend on the model provider).

function makeLimiter(keyPrefix: string, points: number, duration: number): RateLimiterAbstract {
  const insuranceLimiter = new RateLimiterMemory({ points, duration });
  // In Netlify / AWS Lambda or serverless environments with default localhost Redis, use in-memory rate limiting directly
  if (
    process.env.NETLIFY === "true" ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    (env.nodeEnv === "production" && (env.redisUrl.includes("127.0.0.1") || env.redisUrl.includes("localhost")))
  ) {
    return insuranceLimiter;
  }
  try {
    return new RateLimiterRedis({
      storeClient: getRedis(),
      keyPrefix,
      points,
      duration,
      insuranceLimiter,
    });
  } catch (err) {
    logger.warn(
      { err: (err as Error).message },
      "rate limiter falling back to in-process store",
    );
    return insuranceLimiter;
  }
}

let diagnosisLimiter: RateLimiterAbstract | null = null;

/**
 * Limits the diagnosis + AI-chat endpoints per authenticated user, or per IP
 * when the FixIt-2 compatibility route is used without a token.
 */
export const diagnosisRateLimit: RequestHandler = async (req, res, next) => {
  const authId = req.auth?.authId ?? req.ip ?? "anonymous";

  diagnosisLimiter ??= makeLimiter(
    "rl:diagnose",
    env.diagnosisRateLimitPerMinute,
    60,
  );

  try {
    const result = await diagnosisLimiter.consume(authId, 1);
    res.setHeader("RateLimit-Limit", env.diagnosisRateLimitPerMinute);
    res.setHeader("RateLimit-Remaining", result.remainingPoints);
    res.setHeader("RateLimit-Reset", Math.ceil(result.msBeforeNext / 1000));
    next();
  } catch (rejection) {
    // rate-limiter-flexible rejects with the limiter result, not an Error.
    const msBeforeNext =
      typeof rejection === "object" &&
      rejection !== null &&
      "msBeforeNext" in rejection
        ? Number((rejection as { msBeforeNext: number }).msBeforeNext)
        : 60_000;

    const retryAfter = Math.ceil(msBeforeNext / 1000);
    logger.warn({ evt: "ratelimit.blocked", auth_id: authId, retry_after_s: retryAfter }, "diagnosis rate limit hit");

    res.setHeader("Retry-After", retryAfter);
    res.setHeader("RateLimit-Limit", env.diagnosisRateLimitPerMinute);
    res.setHeader("RateLimit-Remaining", 0);
    res.status(429).json({
      error: `Rate limit exceeded: ${env.diagnosisRateLimitPerMinute} diagnosis requests per minute. Retry in ${retryAfter}s.`,
      retry_after_seconds: retryAfter,
    });
  }
};

/** Coarser limit for worker location pings (every 5-15s per active job). */
let locationLimiter: RateLimiterAbstract | null = null;

export const locationRateLimit: RequestHandler = async (req, res, next) => {
  const authId = req.auth?.authId;
  if (!authId) {
    return next(
      new ApiError(500, "locationRateLimit must be mounted after requireAuth()"),
    );
  }
  // 30/min ≈ one ping every 2s: generous for a 5-15s cadence, tight enough to
  // stop a runaway client hammering the endpoint.
  locationLimiter ??= makeLimiter("rl:location", 30, 60);

  try {
    await locationLimiter.consume(authId, 1);
    next();
  } catch {
    res.setHeader("Retry-After", 2);
    res.status(429).json({
      error: "Location updates are limited to 30 per minute.",
      retry_after_seconds: 2,
    });
  }
};
