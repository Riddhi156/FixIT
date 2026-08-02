import { randomUUID } from "node:crypto";
import type { RequestHandler } from "express";
import { logger } from "./logger";

// One structured line per request, emitted on finish so it can carry the status
// and duration. Health checks are logged at debug to keep the noise down.

export const requestLogger: RequestHandler = (req, res, next) => {
  const started = process.hrtime.bigint();
  // Honour an upstream correlation id if the load balancer set one.
  const requestId =
    (req.headers["x-request-id"] as string | undefined) ?? randomUUID();
  res.setHeader("X-Request-Id", requestId);

  res.on("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1e6;
    const line = {
      evt: "http",
      request_id: requestId,
      method: req.method,
      path: req.route?.path ? req.baseUrl + req.route.path : req.path,
      status: res.statusCode,
      duration_ms: Math.round(durationMs * 100) / 100,
      // Present only on authenticated routes; useful for abuse investigation.
      auth_id: req.auth?.authId ?? null,
      role: req.auth?.role ?? null,
    };

    if (req.path.startsWith("/health")) {
      logger.debug(line);
    } else if (res.statusCode >= 500) {
      logger.error(line);
    } else if (res.statusCode >= 400) {
      logger.warn(line);
    } else {
      logger.info(line);
    }
  });

  next();
};
