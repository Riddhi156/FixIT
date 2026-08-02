import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import { requireWorkerId } from "../services/identityService";
import { createKycSession, listKycForWorker } from "../services/kycService";
import { findWorkerById } from "../services/workerService";
import { hypervergeConfigured } from "../config/env";

export const kycRouter = Router();

const sessionSchema = z.object({
  document_type: z
    .enum(["aadhaar", "pan", "driving_licence", "passport", "voter_id"])
    .default("aadhaar"),
});

/**
 * POST /kyc/session — start identity verification for the calling worker.
 *
 * Returns a short-lived SDK token; the worker's app drives document and liveness
 * capture directly against HyperVerge, so identity documents never pass through
 * this API. The decision arrives asynchronously at POST /webhooks/hyperverge.
 *
 * The worker id comes from the token, so nobody can start (or complete)
 * verification on someone else's behalf.
 */
kycRouter.post(
  "/session",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const body = sessionSchema.parse(req.body ?? {});
    const workerId = requireWorkerId(auth(req));

    const session = await createKycSession(workerId, body.document_type);

    res.status(201).json({
      transaction_id: session.transactionId,
      access_token: session.accessToken,
      expires_in_seconds: session.expiresInSeconds,
      workflow_id: session.workflowId,
      callback_url: session.callbackUrl,
      provider_configured: session.configured,
      detail: session.configured
        ? "Hand access_token to the HyperVerge SDK to start capture."
        : "HYPERVERGE_APP_ID / HYPERVERGE_APP_KEY are not set on this server, so no " +
          "SDK token was issued. The session was recorded and the webhook path is live.",
    });
  }),
);

/** GET /kyc/status — the calling worker's verification state and attempt history. */
kycRouter.get(
  "/status",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const workerId = requireWorkerId(auth(req));
    const worker = await findWorkerById(workerId);

    res.json({
      verification_status: worker?.verification_status ?? "pending",
      verified_at: (worker as { verified_at?: string } | null)?.verified_at ?? null,
      provider_configured: hypervergeConfigured,
      // Restates the consequence, so a worker app can explain the gate.
      can_receive_jobs: worker?.verification_status === "verified",
      attempts: await listKycForWorker(workerId),
    });
  }),
);
