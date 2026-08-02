import * as Sentry from "@sentry/node";
import type { ErrorRequestHandler, RequestHandler } from "express";
import { env, isProd } from "../config/env";
import { ApiError } from "../middleware/errorHandler";
import { logger } from "./logger";

// Sentry is optional: with no SENTRY_DSN every export here is a no-op, so local
// development and CI never need a Sentry account.

let enabled = false;

export function initSentry(): void {
  if (enabled || !env.sentryDsn) return;

  Sentry.init({
    dsn: env.sentryDsn,
    environment: env.nodeEnv,
    tracesSampleRate: env.sentryTracesSampleRate,
    // Don't ship PII by default; the auth id we attach below is enough to
    // identify a report without sending emails or phone numbers.
    sendDefaultPii: false,
    beforeSend(event) {
      // Strip anything that could carry a token or a signature.
      if (event.request?.headers) {
        delete event.request.headers.authorization;
        delete event.request.headers.cookie;
        delete event.request.headers["x-razorpay-signature"];
      }
      if (event.request?.data) delete event.request.data;
      return event;
    },
  });

  enabled = true;
  logger.info({ environment: env.nodeEnv }, "Sentry error tracking enabled");
}

export function sentryEnabled(): boolean {
  return enabled;
}

/** Tags each request's scope with the caller, once auth has resolved. */
export function sentryRequestHandler(): RequestHandler {
  return (req, _res, next) => {
    if (!enabled) return next();
    Sentry.withScope((scope) => {
      scope.setContext("request", {
        method: req.method,
        path: req.path,
      });
      next();
    });
  };
}

/**
 * Reports unexpected failures. Deliberately skips ApiError — those are
 * intentional 4xx responses (bad input, wrong role, invalid transition) and
 * would drown real bugs in noise. 5xx ApiErrors still go through.
 */
export function sentryErrorHandler(): ErrorRequestHandler {
  return (err, req, _res, next) => {
    if (!enabled) return next(err);

    const isExpected4xx =
      err instanceof ApiError && err.status >= 400 && err.status < 500;

    if (!isExpected4xx) {
      Sentry.withScope((scope) => {
        if (req.auth) {
          scope.setUser({ id: req.auth.authId });
          scope.setTag("role", req.auth.role);
        }
        scope.setTag("route", `${req.method} ${req.route?.path ?? req.path}`);
        Sentry.captureException(err);
      });
    }
    next(err);
  };
}

/** Report a background-task failure, which has no request scope. */
export function captureBackgroundError(
  err: unknown,
  context: Record<string, unknown>,
): void {
  logger.error({ err, ...context }, "background task failed");
  if (!enabled) return;
  Sentry.withScope((scope) => {
    scope.setTag("source", "queue");
    scope.setContext("task", context);
    Sentry.captureException(err);
  });
}

export async function flushSentry(timeoutMs = 2_000): Promise<void> {
  if (enabled) await Sentry.flush(timeoutMs).catch(() => {});
}

export { isProd };
