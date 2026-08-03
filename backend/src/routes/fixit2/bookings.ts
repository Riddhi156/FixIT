import { Router } from "express";
import { z } from "zod";
import { query, queryOne, withTransaction } from "../../db/pool";
import { ApiError } from "../../middleware/errorHandler";
import { asyncHandler, auth, requireAuth, optionalAuth } from "../../middleware/auth";
import {
  actorFor,
  createJob,
  getJobForActor,
  listJobsForClient,
  listJobsForWorker,
  transitionJobStatus,
} from "../../services/jobService";
import { requireUserId } from "../../services/identityService";

// Mounted at /api. The booking surface the web frontend calls.
//
// What this replaces:
//   * DEFAULT_TECHNICIANS — four hardcoded technicians ("Rajesh Kumar" et al)
//     seeded on first request. /api/technicians now lists real, verified,
//     available workers.
//   * matchTechnician() — a substring compare over a comma-joined skills
//     string, falling back to "just take the first one". Assignment is now the
//     matching engine's job and happens asynchronously after creation.
//   * The tracking simulator — a linear interpolation from the technician's
//     coordinates toward Rajpura city centre over five minutes, which also
//     advanced booking status as a side effect of a GET. Tracking now reports
//     the real row.
//   * payment_status = 'paid' when the request body said the amount was
//     non-zero. Payment state comes from Razorpay's webhook only.
export const fixit2BookingsRouter = Router();

/**
 * GET /api/technicians — real workers who could take work in a category.
 *
 * Only verified and available workers are listed, matching exactly the pool the
 * matching engine draws from, so the UI can't advertise someone who will never
 * be dispatched.
 */
const technicianListHandler = asyncHandler(async (req, res) => {
  const category =
    typeof req.query.category === "string" && req.query.category.trim()
      ? req.query.category.trim()
      : null;

  const rows = await query(
    `SELECT id, name, category, tier, experience_years,
            rating::float8 AS rating, rating_count,
            verification_status, latitude, longitude, available
     FROM workers
     WHERE verification_status = 'verified'
       AND available = true
       AND ($1::text IS NULL OR category ILIKE $1)
     ORDER BY rating DESC, rating_count DESC
     LIMIT 50`,
    [category],
  );
  res.json(rows);
});

fixit2BookingsRouter.get("/technicians", optionalAuth, technicianListHandler);
fixit2BookingsRouter.get("/technicians/match", optionalAuth, technicianListHandler);
fixit2BookingsRouter.get(
  "/bookings/technicians",
  optionalAuth,
  technicianListHandler,
);

/**
 * GET /api/bookings — the caller's own jobs.
 *
 * The old handler was `SELECT * FROM fx2_bookings ORDER BY id DESC` with no
 * auth and no filter: every caller received every booking in the database.
 */
fixit2BookingsRouter.get(
  "/bookings",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const identity = auth(req);
    const jobs =
      identity.role === "worker" && identity.workerId
        ? await listJobsForWorker(identity.workerId)
        : await listJobsForClient(identity.authId);
    res.json(jobs);
  }),
);

const createBookingSchema = z.object({
  property_id: z.string().uuid().optional().nullable(),
  category: z.string().trim().min(1).max(40),
  issue: z.string().trim().max(2000).optional(),
  issue_description: z.string().trim().max(2000).optional(),
  scheduled_time: z.string().trim().datetime({ offset: true }).optional(),
  diagnosis_id: z.string().uuid().optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  address: z.string().trim().max(500).optional(),
  // The quote the customer agreed to. Price-Lock later checks the final amount
  // against estimated_max.
  estimated_min: z.coerce.number().nonnegative().max(10_000_000).optional(),
  estimated_max: z.coerce.number().nonnegative().max(10_000_000).optional(),
});

/**
 * POST /api/bookings/create — create a job.
 *
 * Returns immediately with status 'pending'. A database trigger hands the job
 * to the matching engine, so the worker arrives on the job row a moment later
 * rather than being chosen inline. The client watches for it over Realtime.
 *
 * Notably absent: technician_id. Callers no longer pick their own worker, and
 * payment_amount no longer marks anything paid.
 */
fixit2BookingsRouter.post(
  "/bookings/create",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const body = createBookingSchema.parse(req.body);
    const identity = auth(req);
    requireUserId(identity);

    // Location precedence: explicit coordinates, else the property's.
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

    // A diagnosis can only be attached by the client who owns it.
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
      issue: body.issue_description ?? body.issue ?? null,
      propertyId: body.property_id ?? null,
      diagnosisId: body.diagnosis_id ?? null,
      latitude,
      longitude,
      address,
      scheduledTime: body.scheduled_time ?? null,
      estimatedMin: body.estimated_min ?? null,
      estimatedMax: body.estimated_max ?? null,
    });

    res.status(201).json(job);
  }),
);

/**
 * GET /api/bookings/:id/tracking — the real position of the assigned worker.
 *
 * No interpolation and no side effects: a GET never changes job status. Returns
 * null coordinates until the worker's device actually reports a position via
 * POST /worker/location.
 */
fixit2BookingsRouter.get(
  "/bookings/:id/tracking",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const job = await getJobForActor(id, auth(req));

    const location = job.worker_id
      ? await queryOne<{
          latitude: number;
          longitude: number;
          heading: number | null;
          speed_kph: number | null;
          eta_minutes: number | null;
          recorded_at: string;
        }>(
          `SELECT latitude, longitude, heading, speed_kph, eta_minutes, recorded_at
           FROM worker_locations
           WHERE worker_id = $1 AND job_id = $2
           ORDER BY recorded_at DESC LIMIT 1`,
          [job.worker_id, job.id],
        )
      : null;

    res.json({
      job_id: job.id,
      status: job.status,
      worker_id: job.worker_id,
      worker_name: job.worker_name,
      latitude: location?.latitude ?? null,
      longitude: location?.longitude ?? null,
      heading: location?.heading ?? null,
      speed_kph: location?.speed_kph ?? null,
      eta_minutes: location?.eta_minutes ?? null,
      // Lets the UI show "last seen 40s ago" instead of implying live GPS.
      location_recorded_at: location?.recorded_at ?? null,
      destination: { latitude: job.latitude, longitude: job.longitude },
    });
  }),
);

const cancelSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

/** POST /api/bookings/:id/cancel — cancel through the state machine. */
fixit2BookingsRouter.post(
  "/bookings/:id/cancel",
  requireAuth("client", "worker", "admin"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = cancelSchema.parse(req.body ?? {});
    const identity = auth(req);

    // Ensures 404 (not 403) for a job that isn't the caller's.
    await getJobForActor(id, identity);

    const job = await transitionJobStatus(id, "cancelled", actorFor(identity), {
      patch: { cancelled_reason: body.reason ?? null },
      note: body.reason,
    });
    res.json(job);
  }),
);

const reviewSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional().default(""),
});

/**
 * POST /api/bookings/:id/review — rate a completed job.
 *
 * The old handler set status = 'completed' as a side effect, so submitting a
 * review was a way to complete a job the worker had never finished. A review is
 * now only accepted once the job actually is completed.
 */
fixit2BookingsRouter.post(
  "/bookings/:id/review",
  requireAuth("client"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const body = reviewSchema.parse(req.body);
    const identity = auth(req);

    const job = await getJobForActor(id, identity);
    if (job.client_id !== identity.authId) {
      throw new ApiError(403, "Only the customer on a job can review it");
    }
    if (job.status !== "completed") {
      throw new ApiError(
        409,
        `Only a completed job can be reviewed; this one is "${job.status}".`,
      );
    }

    await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO reviews (job_id, rating, review_text, comment)
         VALUES ($1,$2,$3,$3)
         ON CONFLICT (job_id) WHERE job_id IS NOT NULL DO NOTHING
         RETURNING id`,
        [job.id, body.rating, body.comment || null],
      );
      if (inserted.rowCount === 0) {
        throw new ApiError(409, "You have already reviewed this job");
      }

      // Recompute the worker's rating from the reviews themselves rather than
      // folding a running average, which drifted in the old code.
      if (job.worker_id) {
        await client.query(
          `UPDATE workers w SET
             rating = COALESCE(agg.avg_rating, 0),
             rating_count = COALESCE(agg.n, 0),
             updated_at = now()
           FROM (
             SELECT ROUND(AVG(r.rating)::numeric, 2) AS avg_rating, COUNT(*) AS n
             FROM reviews r JOIN jobs j ON j.id = r.job_id
             WHERE j.worker_id = $1
           ) agg
           WHERE w.id = $1`,
          [job.worker_id],
        );
      }
    });

    res.status(201).json({ message: "Feedback submitted successfully" });
  }),
);
