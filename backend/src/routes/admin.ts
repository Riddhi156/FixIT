import { Router } from "express";
import { z } from "zod";
import { asyncHandler, requireAuth } from "../middleware/auth";
import { ApiError } from "../middleware/errorHandler";
import { query } from "../db/pool";
import {
  explainEligibility,
  rankCandidates,
  WEIGHTS,
} from "../services/matchingEngine";
import { dispatchJob, listDispatches } from "../services/dispatchService";
import { getJobById, transitionMap } from "../services/jobService";
import { releaseEscrow, resolveDispute } from "../services/escrowService";
import { setVerificationManually } from "../services/kycService";
import { enqueueFairnessRecalc } from "../queues";
import { env } from "../config/env";

export const adminRouter = Router();

// Every route here is admin-only. `role` lives in the profiles table (and in
// Supabase app_metadata), so an admin cannot be self-assigned through the API.
adminRouter.use(requireAuth("admin"));

/**
 * GET /admin/jobs/:id/candidates — preview the ranking for a job.
 *
 * Calls exactly the same rankCandidates() the automatic dispatcher uses, so what
 * you see here is what the engine will do. There is no second scoring path to
 * drift out of sync.
 */
adminRouter.get(
  "/jobs/:id/candidates",
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const job = await getJobById(id);
    if (!job) throw new ApiError(404, "Job not found");

    const radiusKm = req.query.radius_km
      ? Number(req.query.radius_km)
      : env.matchRadiusKm;

    const candidates = await rankCandidates({
      jobId: id,
      category: job.category,
      latitude: job.latitude,
      longitude: job.longitude,
      radiusKm: Number.isFinite(radiusKm) ? radiusKm : env.matchRadiusKm,
    });

    res.json({
      job: { id: job.id, category: job.category, status: job.status },
      weights: WEIGHTS,
      radius_km: radiusKm,
      candidate_count: candidates.length,
      candidates,
      dispatches: await listDispatches(id),
    });
  }),
);

/**
 * POST /admin/jobs/:id/dispatch — force a dispatch round.
 *
 * Same code path as the trigger-driven flow; useful after widening the radius or
 * bringing workers online.
 */
adminRouter.post(
  "/jobs/:id/dispatch",
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const outcome = await dispatchJob(id, "manual");
    res.json(outcome);
  }),
);

/** GET /admin/jobs/:id/eligibility/:workerId — why a worker is or isn't matchable. */
adminRouter.get(
  "/jobs/:id/eligibility/:workerId",
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const workerId = z.string().uuid().parse(req.params.workerId);
    res.json(await explainEligibility(id, workerId));
  }),
);

/** GET /admin/state-machine — the transition table, as enforced. */
adminRouter.get("/state-machine", (_req, res) => {
  res.json({
    transitions: transitionMap(),
    detail:
      "Every job status change is validated against this table by " +
      "jobService.transitionJobStatus(). Nothing else writes jobs.status.",
  });
});

/** GET /admin/disputes — open disputes, newest first. */
adminRouter.get(
  "/disputes",
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : "open";
    const disputes = await query(
      `SELECT d.*, j.category, j.final_amount, j.estimated_max, j.escrow_state,
              j.worker_id, j.client_id
       FROM disputes d JOIN jobs j ON j.id = d.job_id
       WHERE d.status::text = $1
       ORDER BY d.created_at DESC
       LIMIT 100`,
      [status],
    );
    res.json({ disputes });
  }),
);

const resolveSchema = z.object({
  outcome: z.enum(["resolved", "rejected"]),
  resolution: z.string().trim().min(5).max(2000),
});

/**
 * POST /admin/disputes/:id/resolve — settle a dispute.
 * Clearing the last open dispute re-arms escrow release.
 */
adminRouter.post(
  "/disputes/:id/resolve",
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = resolveSchema.parse(req.body);
    const result = await resolveDispute(id, body.outcome, body.resolution);
    res.json(result);
  }),
);

/** POST /admin/jobs/:id/release-escrow — release manually, e.g. post-dispute. */
adminRouter.post(
  "/jobs/:id/release-escrow",
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const result = await releaseEscrow(id, "admin");
    res.status(result.released ? 200 : 409).json(result);
  }),
);

const verifySchema = z.object({
  status: z.enum(["verified", "rejected", "pending"]),
  note: z.string().trim().min(3).max(500),
});

/**
 * POST /admin/workers/:id/verification — manual KYC override.
 *
 * Recorded with provider 'manual' so an audit can tell it from a real HyperVerge
 * decision.
 */
adminRouter.post(
  "/workers/:id/verification",
  asyncHandler(async (req, res) => {
    const workerId = z.string().uuid().parse(req.params.id);
    const body = verifySchema.parse(req.body);
    await setVerificationManually(workerId, body.status, body.note);
    res.json({ worker_id: workerId, verification_status: body.status });
  }),
);

/** POST /admin/fairness/recalculate — rebuild the fairness cache. */
adminRouter.post(
  "/fairness/recalculate",
  asyncHandler(async (req, res) => {
    const body = z
      .object({ worker_id: z.string().uuid().optional() })
      .parse(req.body ?? {});

    await enqueueFairnessRecalc(
      body.worker_id ? { workerId: body.worker_id } : { all: true },
    );
    res.status(202).json({
      queued: true,
      scope: body.worker_id ?? "all stale workers",
    });
  }),
);

/** GET /admin/webhooks — recent deliveries, including rejected ones. */
adminRouter.get(
  "/webhooks",
  asyncHandler(async (_req, res) => {
    const events = await query(
      `SELECT id, provider, event_id, event_type, signature_ok,
              processed_at, process_error, received_at
       FROM webhook_events
       ORDER BY received_at DESC
       LIMIT 100`,
    );
    res.json({ events });
  }),
);
