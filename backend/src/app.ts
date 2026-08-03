import express, { type Express } from "express";
import cors from "cors";
import { env } from "./config/env";
import { initSentry, sentryErrorHandler, sentryRequestHandler } from "./observability/sentry";
import { requestLogger } from "./observability/requestLogger";
import { errorHandler, notFound } from "./middleware/errorHandler";
import { healthRouter } from "./routes/health";
import { authRouter } from "./routes/auth";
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
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Builds the Express app. Separated from index.ts so the integration tests can
 * mount it with supertest without binding a port or starting the queues.
 */
export function createApp(): Express {
  initSentry();

  const app = express();

  // Behind a load balancer / Render / Railway / Netlify Functions, so req.ip reflects the real
  // client rather than the proxy.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  // Normalize Netlify function path prefix when running in serverless environment
  app.use((req, _res, next) => {
    if (req.url.startsWith("/.netlify/functions/api") || req.url.startsWith("/.netlify/functions/server")) {
      let stripped = req.url.replace(/^\/\.netlify\/functions\/(api|server)/, "") || "/";
      // Restore /api prefix if Netlify routing rules stripped it out during serverless forwarding
      if (!stripped.startsWith("/api") && !stripped.startsWith("/uploads") && !stripped.startsWith("/webhooks") && !stripped.startsWith("/health") && !stripped.startsWith("/bids") && !stripped.startsWith("/worker") && !stripped.startsWith("/jobs") && !stripped.startsWith("/payments") && !stripped.startsWith("/kyc") && !stripped.startsWith("/devices") && !stripped.startsWith("/admin")) {
        stripped = "/api" + (stripped.startsWith("/") ? "" : "/") + stripped;
      }
      req.url = stripped;
    }
    next();
  });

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
  app.use("/api/health", healthRouter);

  // ─── Web frontend surface (High priority for SPA operations) ──────────────
  app.use("/api/auth", fixit2AuthRouter);
  app.use("/api", fixit2BookingsRouter);
  app.use("/api", fixit2HomeRouter);
  app.use("/api", fixit2DiagnosisRouter);
  app.use("/", fixit2DiagnosisRouter); // Direct root alias for /diagnose and /ai-chat endpoints

  app.use("/auth", authRouter);
  app.use("/worker", workerRouter);
  app.use("/jobs", jobsRouter);
  app.use("/payments", paymentsRouter);
  app.use("/kyc", kycRouter);
  app.use("/devices", devicesRouter);
  app.use("/admin", adminRouter);

  // Legacy quote-and-choose flow.
  app.use("/bids", bidsRouter);
  app.use("/bookings", bookingsRouter);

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

  // ─── Single-Port Full-Stack Serving (Combined Deployment) ────────────────
  // Automatically detect and statically serve the compiled React SPA frontend.
  const clientPaths = [
    path.resolve(process.cwd(), "public"),
    path.resolve(process.cwd(), "../frontend/dist"),
    path.resolve(__dirname, "../public"),
    path.resolve(__dirname, "../../frontend/dist"),
    path.resolve(__dirname, "public"),
  ];
  const clientDist = clientPaths.find((p) => existsSync(path.join(p, "index.html")));
  if (clientDist) {
    console.log(`[app] statically serving frontend UI from: ${clientDist}`);
    app.use(express.static(clientDist));
    // Fallback routing for React Router SPA navigation (e.g. /client/dashboard, /technician, etc.)
    app.get("*", (req, res, next) => {
      // Exclude API, webhooks, health probes, uploads, and explicit JSON request headers
      if (
        req.path.startsWith("/api") ||
        req.path.startsWith("/health") ||
        req.path.startsWith("/webhooks") ||
        req.path.startsWith("/uploads") ||
        req.headers.accept?.includes("application/json")
      ) {
        return next();
      }
      res.sendFile(path.join(clientDist, "index.html"));
    });
  }

  app.use(notFound);
  app.use(sentryErrorHandler());
  app.use(errorHandler);

  return app;
}
