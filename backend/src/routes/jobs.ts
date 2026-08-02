import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import { locationRateLimit } from "../middleware/rateLimit";
import { ApiError } from "../middleware/errorHandler";
import { query, queryOne } from "../db/pool";
import {
  actorFor,
  createJob,
  getJobForActor,
  listJobsForClient,
  listJobsForWorker,
  listStatusEvents,
  transitionJobStatus,
  type JobStatus,
} from "../services/jobService";
import {
  acceptDispatch,
  declineDispatch,
  listDispatches,
  listOpenOffersForWorker,
} from "../services/dispatchService";
import {
  confirmAndRelease,
  listDisputesForJob,
  raiseDispute,
  setFinalAmount,
} from "../services/escrowService";
import { createOrderForJob, getPaymentForJob, scheduleEscrowRelease } from "../services/paymentService";
import { requireUserId, requireWorkerId } from "../services/identityService";
import { recordWorkerLocation } from "../services/locationService";

export const jobsRouter = Router();

// ─── Client: create and read jobs ───────────────────────────────────────────

const createJobSchema = z.object({
  category: z.string().trim().min(2).max(40),
  issue: z.string().trim().max(2000).optional(),
  property_id: z.string().uuid().optional(),
  diagnosis_id: z.string().uuid().optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional(),
  scheduled_time: z.string().datetime({ offset: true }).optional(),
  estimated_min: z.coerce.number().nonnegative().max(10_000_000).optional(),
  estimated_max: z.coerce.number().nonnegative().max(10_000_000).optional(),
});

/**
 * POST /jobs — create a job.
 *
 * Returns with status 'pending'. The database trigger hands it to the matching
 * engine; watch the row over Realtime for the assignment.
 */
jobsRouter.post(
  "/",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const body = createJobSchema.parse(req.body);
    const identity = auth(req);
    requireUserId(identity);

    if (
      body.estimated_min !== undefined &&
      body.estimated_max !== undefined &&
      body.estimated_min > body.estimated_max
    ) {
      throw new ApiError(400, "estimated_min cannot exceed estimated_max");
    }

    let latitude = body.latitude ?? null;
    let longitude = body.longitude ?? null;
    let address = body.address ?? null;

    if (body.property_id) {
      const property = await queryOne<{
        latitude: number | null;
        longitude: number | null;
        address: string;
      }>(
        `SELECT latitude, longitude, address FROM properties
         WHERE id = $1 AND owner_id = $2`,
        [body.property_id, identity.authId],
      );
      if (!property) throw new ApiError(404, "Property not found");
      latitude ??= property.latitude;
      longitude ??= property.longitude;
      address ??= property.address;
    }

    if (body.diagnosis_id) {
      const owned = await queryOne<{ id: string }>(
        `SELECT d.id FROM diagnoses d
         JOIN users u ON u.id = d.user_id
         WHERE d.id = $1 AND u.auth_id = $2`,
        [body.diagnosis_id, identity.authId],
      );
      if (!owned) throw new ApiError(404, "Diagnosis not found");
    }

    const job = await createJob({
      clientId: identity.authId,
      category: body.category,
      issue: body.issue ?? null,
      propertyId: body.property_id ?? null,
      diagnosisId: body.diagnosis_id ?? null,
      latitude,
      longitude,
      address,
      scheduledTime: body.scheduled_time ?? null,
      estimatedMin: body.estimated_min ?? null,
      estimatedMax: body.estimated_max ?? null,
    });

    res.status(201).json({ job });
  }),
);

/** GET /jobs — the caller's jobs (as client, or as assigned worker). */
jobsRouter.get(
  "/",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const identity = auth(req);
    const jobs =
      identity.role === "worker" && identity.workerId
        ? await listJobsForWorker(identity.workerId)
        : await listJobsForClient(identity.authId);
    res.json({ jobs });
  }),
);

/**
 * GET /jobs/offers — a worker's open offers.
 *
 * Declared before /jobs/:id so "offers" isn't swallowed as a uuid param.
 */
jobsRouter.get(
  "/offers",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const offers = await listOpenOffersForWorker(requireWorkerId(auth(req)));
    res.json({ offers });
  }),
);

/** GET /jobs/:id — visible to the owning client, assigned worker, or an admin. */
jobsRouter.get(
  "/:id",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const job = await getJobForActor(id, auth(req));
    const payment = await getPaymentForJob(id);

    res.json({
      job,
      payment: payment
        ? {
            status: payment.status,
            amount: payment.amount,
            currency: payment.currency,
            captured_at: payment.captured_at,
          }
        : null,
    });
  }),
);

/** GET /jobs/:id/events — the status audit trail. */
jobsRouter.get(
  "/:id/events",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await getJobForActor(id, auth(req));
    res.json({ events: await listStatusEvents(id) });
  }),
);

// ─── Worker: accept / decline an offer ──────────────────────────────────────

/**
 * POST /jobs/:id/accept — the offered worker takes the job.
 *
 * The worker is taken from the token, so one worker cannot accept on another's
 * behalf, and only a worker holding a live offer can accept at all.
 */
jobsRouter.post(
  "/:id/accept",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const { job, dispatchId } = await acceptDispatch(
      id,
      requireWorkerId(auth(req)),
    );
    res.json({ job, dispatch_id: dispatchId });
  }),
);

const declineSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

/**
 * POST /jobs/:id/decline — the offered worker passes.
 *
 * Triggers immediate re-dispatch to the next candidate rather than letting the
 * acceptance window run down.
 */
jobsRouter.post(
  "/:id/decline",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = declineSchema.parse(req.body ?? {});
    const { dispatchId } = await declineDispatch(
      id,
      requireWorkerId(auth(req)),
      body.reason,
    );
    res.json({
      declined: true,
      dispatch_id: dispatchId,
      detail: "Job is being re-dispatched to the next candidate.",
    });
  }),
);

// ─── Status transitions ─────────────────────────────────────────────────────

const statusSchema = z.object({
  status: z.enum([
    "en_route",
    "arrived",
    "in_progress",
    "completed",
    "cancelled",
  ]),
  note: z.string().trim().max(500).optional(),
});

/**
 * PATCH /jobs/:id/status — the only way job status changes.
 *
 * Every transition is validated by the state machine in jobService: a client
 * cannot mark work completed, a worker cannot skip from assigned straight to
 * completed, and nothing can move out of a terminal state.
 */
jobsRouter.patch(
  "/:id/status",
  requireAuth("client", "worker", "admin"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = statusSchema.parse(req.body);
    const identity = auth(req);

    // 404 rather than 403 for a job that isn't the caller's.
    await getJobForActor(id, identity);

    const job = await transitionJobStatus(
      id,
      body.status as JobStatus,
      actorFor(identity),
      {
        note: body.note,
        ...(body.status === "cancelled"
          ? { patch: { cancelled_reason: body.note ?? null } }
          : {}),
      },
    );

    // Completion starts the escrow hold clock, if money is already held.
    if (body.status === "completed" && job.escrow_state === "held") {
      await scheduleEscrowRelease(id);
    }

    res.json({ job });
  }),
);

const finalAmountSchema = z.object({
  final_amount: z.coerce.number().nonnegative().max(10_000_000),
});

/**
 * POST /jobs/:id/final-amount — the worker records what the job actually cost.
 *
 * Runs the Price-Lock check: an amount above the agreed maximum plus the
 * configured margin auto-opens a dispute and blocks escrow release.
 */
jobsRouter.post(
  "/:id/final-amount",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = finalAmountSchema.parse(req.body);

    const result = await setFinalAmount(
      id,
      requireWorkerId(auth(req)),
      body.final_amount,
    );

    res.status(result.withinLock ? 200 : 409).json({
      price_lock: result,
      detail: result.withinLock
        ? "Final amount accepted."
        : `Final amount exceeds the agreed maximum by ${result.overagePct.toFixed(1)}% ` +
          `(margin allowed: ${result.marginPct}%). A dispute has been opened and payment is on hold.`,
    });
  }),
);

// ─── Location ───────────────────────────────────────────────────────────────

const locationSchema = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracy_m: z.coerce.number().nonnegative().max(10_000).optional(),
  heading: z.coerce.number().min(0).max(360).optional(),
  speed_kph: z.coerce.number().nonnegative().max(400).optional(),
});

/**
 * POST /jobs/:id/location — the assigned worker pushes their live position.
 *
 * Called every 5-15s while en route. Deliberately lightweight: one insert plus a
 * distance calculation, no joins beyond the ownership check. Rate limited to 30
 * per minute per worker.
 */
jobsRouter.post(
  "/:id/location",
  requireAuth("worker"),
  locationRateLimit,
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = locationSchema.parse(req.body);

    const result = await recordWorkerLocation({
      jobId: id,
      workerId: requireWorkerId(auth(req)),
      latitude: body.latitude,
      longitude: body.longitude,
      accuracyM: body.accuracy_m,
      heading: body.heading,
      speedKph: body.speed_kph,
    });

    res.status(201).json(result);
  }),
);

/** GET /jobs/:id/location — latest position, for the client or the worker. */
jobsRouter.get(
  "/:id/location",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const job = await getJobForActor(id, auth(req));

    if (!job.worker_id) {
      return void res.json({ location: null, detail: "No worker assigned yet." });
    }

    const location = await queryOne(
      `SELECT latitude, longitude, heading, speed_kph, accuracy_m, eta_minutes, recorded_at
       FROM worker_locations
       WHERE job_id = $1
       ORDER BY recorded_at DESC LIMIT 1`,
      [id],
    );
    res.json({ location });
  }),
);

// ─── Payment / escrow / disputes ────────────────────────────────────────────

/** POST /jobs/:id/pay — create a Razorpay order for the agreed ceiling. */
jobsRouter.post(
  "/:id/pay",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const order = await createOrderForJob(id, auth(req).authId);
    res.status(201).json({ order });
  }),
);

/**
 * POST /jobs/:id/confirm — the customer confirms the work.
 * Releases escrow immediately instead of waiting out the hold window.
 */
jobsRouter.post(
  "/:id/confirm",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const result = await confirmAndRelease(id, auth(req).authId);
    res.status(result.released ? 200 : 409).json(result);
  }),
);

const disputeSchema = z.object({
  reason_code: z
    .enum(["quality", "no_show", "damage", "overcharge", "other"])
    .default("other"),
  reason: z.string().trim().min(5).max(2000),
  amount_claimed: z.coerce.number().nonnegative().max(10_000_000).optional(),
});

/** POST /jobs/:id/dispute — customer raises a dispute; blocks escrow release. */
jobsRouter.post(
  "/:id/dispute",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = disputeSchema.parse(req.body);
    const identity = auth(req);

    const job = await getJobForActor(id, identity);
    if (job.client_id !== identity.authId) {
      throw new ApiError(403, "Only the customer on a job can raise a dispute");
    }

    const dispute = await raiseDispute({
      jobId: id,
      raisedBy: identity.authId,
      reasonCode: body.reason_code,
      reason: body.reason,
      amountClaimed: body.amount_claimed,
    });
    res.status(201).json({ dispute_id: dispute.id, escrow_release_blocked: true });
  }),
);

/** GET /jobs/:id/disputes — disputes on a job the caller can see. */
jobsRouter.get(
  "/:id/disputes",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await getJobForActor(id, auth(req));
    res.json({ disputes: await listDisputesForJob(id) });
  }),
);

/**
 * GET /jobs/:id/dispatches — the offer history.
 * Client and assigned worker see it; it explains why a job took time to match.
 */
jobsRouter.get(
  "/:id/dispatches",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await getJobForActor(id, auth(req));
    res.json({ dispatches: await listDispatches(id) });
  }),
);

/** GET /jobs/:id/reviews — the review left on a job, if any. */
jobsRouter.get(
  "/:id/reviews",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    await getJobForActor(id, auth(req));
    const reviews = await query(
      `SELECT rating, review_text, comment, created_at FROM reviews WHERE job_id = $1`,
      [id],
    );
    res.json({ reviews });
  }),
);
