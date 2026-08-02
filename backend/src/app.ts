import express, { type Express } from "express";
import cors from "cors";
import { env } from "./config/env";
import { initSentry, sentryErrorHandler, sentryRequestHandler } from "./observability/sentry";
import { requestLogger } from "./observability/requestLogger";
import { errorHandler, notFound } from "./middleware/errorHandler";
import { healthRouter } from "./routes/health";
import { authRouter } from "./routes/auth";
import { diagnosisRouter } from "./routes/diagnosis";
import { workerRouter } from "./routes/worker";
import { jobsRouter } from "./routes/jobs";
import { bidsRouter } from "./routes/bids";
import { bookingsRouter } from "./routes/bookings";
import { paymentsRouter } from "./routes/payments";
import { webhooksRouter } from "./routes/webhooks";
import { kycRouter } from "./routes/kyc";
import { devicesRouter } from "./routes/devices";
import { adminRouter } from "./routes/admin";
import { fixit2AuthRouter } from "./routes/fixit2/auth";
import { fixit2BookingsRouter } from "./routes/fixit2/bookings";
import { fixit2HomeRouter } from "./routes/fixit2/home";
import { fixit2DiagnosisRouter } from "./routes/fixit2/diagnosis";
import { UPLOADS_DIR } from "./utils/image";

/**
 * Builds the Express app. Separated from index.ts so the integration tests can
 * mount it with supertest without binding a port or starting the queues.
 */
export function createApp(): Express {
  initSentry();

  const app = express();

  // Behind a load balancer / Render / Railway, so req.ip reflects the real
  // client rather than the proxy.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(sentryRequestHandler());

  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    }),
  );

  // ─── Webhooks are mounted BEFORE the JSON body parser ─────────────────────
  // Razorpay and HyperVerge signatures are computed over the exact bytes they
  // sent. express.json() would hand us a re-serialised object whose bytes no
  // longer match, so these routes take the raw buffer instead.
  app.use(
    "/webhooks",
    express.raw({ type: "application/json", limit: "1mb" }),
    webhooksRouter,
  );

  app.use(express.json({ limit: "12mb" })); // base64 photos ride in JSON
  app.use(express.urlencoded({ extended: false, limit: "1mb" }));

  app.use(requestLogger);

  // Health / readiness — really checks Postgres and Redis.
  app.use("/health", healthRouter);

  app.use("/auth", authRouter);
  app.use("/diagnose", diagnosisRouter);
  app.use("/worker", workerRouter);
  app.use("/jobs", jobsRouter);
  app.use("/payments", paymentsRouter);
  app.use("/kyc", kycRouter);
  app.use("/devices", devicesRouter);
  app.use("/admin", adminRouter);

  // Legacy quote-and-choose flow.
  app.use("/bids", bidsRouter);
  app.use("/bookings", bookingsRouter);

  // ─── Web frontend surface ─────────────────────────────────────────────────
  app.use("/api/auth", fixit2AuthRouter);
  app.use("/api", fixit2BookingsRouter);
  app.use("/api", fixit2HomeRouter);
  app.use("/api", fixit2DiagnosisRouter);

  // Uploaded diagnosis photos. Already EXIF-stripped at write time.
  app.use(
    "/uploads",
    express.static(UPLOADS_DIR, {
      maxAge: "7d",
      // Never let a crafted upload be served as executable content.
      setHeaders: (res) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Security-Policy", "default-src 'none'");
      },
    }),
  );

  app.use(notFound);
  app.use(sentryErrorHandler());
  app.use(errorHandler);

  return app;
}
