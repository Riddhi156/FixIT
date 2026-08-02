import pino from "pino";
import { env, isProd } from "../config/env";

// Structured JSON logs on stdout. In production every line is a single JSON
// object so a collector can index fields; in development pino-pretty is used
// when it happens to be installed, otherwise raw JSON is fine to read.

export const logger = pino({
  level: env.logLevel,
  base: { service: "fixit-api", env: env.nodeEnv },
  // Epoch millis rather than pino's default, which is easier to correlate with
  // Sentry events and DB timestamps.
  timestamp: () => `,"ts":${Date.now()}`,
  redact: {
    paths: [
      "req.headers.authorization",
      "req.headers.cookie",
      "*.password",
      "*.token",
      "*.access_token",
      "*.razorpay_signature",
      "*.appKey",
    ],
    censor: "[redacted]",
  },
  ...(isProd
    ? {}
    : {
        transport: undefined as never,
      }),
});

export type Logger = typeof logger;
