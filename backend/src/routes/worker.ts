import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import { ApiError } from "../middleware/errorHandler";
import {
  findWorkerById,
  toPublicWorker,
  updateWorker,
} from "../services/workerService";
import { onboardWorker, requireWorkerId } from "../services/identityService";

export const workerRouter = Router();

// Credentials live in Supabase — see routes/auth.ts. A worker signs up through
// Supabase like any other user; a Supabase admin sets app_metadata.role =
// 'worker'; then the worker calls POST /worker/onboard to supply their trade.
const RETIRED_MESSAGE =
  "This endpoint has been removed. Sign up / sign in with Supabase Auth, then " +
  "POST /worker/onboard with your trade category. See AUTH.md.";

for (const path of ["/register", "/login"]) {
  workerRouter.post(path, (_req, res) => {
    res.status(410).json({ error: RETIRED_MESSAGE });
  });
}

const onboardSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{8,15}$/)
    .optional(),
  category: z.string().trim().min(2).max(40),
  tier: z.enum(["skilled", "unskilled"]).default("unskilled"),
  experience_years: z.coerce.number().int().min(0).max(70).default(0),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

/**
 * POST /worker/onboard — create/refresh this worker's trade profile.
 *
 * The worker id is derived from the token, so a worker can only ever onboard
 * themselves. New workers start `verification_status = 'pending'` and
 * `available = false`, which keeps them out of matching until KYC clears
 * (Phase 7) and they explicitly go online.
 */
workerRouter.post(
  "/onboard",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const b = onboardSchema.parse(req.body);
    const { id } = await onboardWorker(auth(req), {
      name: b.name,
      phone: b.phone,
      category: b.category,
      tier: b.tier,
      experienceYears: b.experience_years,
      latitude: b.latitude,
      longitude: b.longitude,
    });

    const worker = await findWorkerById(id);
    res.status(201).json({ worker: toPublicWorker(worker!) });
  }),
);

/** GET /worker/me — this worker's own trade profile. */
workerRouter.get(
  "/me",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const worker = await findWorkerById(requireWorkerId(auth(req)));
    if (!worker) throw new ApiError(404, "Worker not found");
    res.json({ worker: toPublicWorker(worker) });
  }),
);

const patchSchema = z.object({
  tier: z.enum(["skilled", "unskilled"]).optional(),
  category: z.string().trim().min(2).max(40).optional(),
  experience_years: z.coerce.number().int().min(0).max(70).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

/**
 * PATCH /worker/me — update own trade profile.
 * `available` is intentionally not accepted here; use PUT /worker/availability.
 */
workerRouter.patch(
  "/me",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const b = patchSchema.parse(req.body);
    const worker = await updateWorker(requireWorkerId(auth(req)), {
      tier: b.tier,
      category: b.category,
      experienceYears: b.experience_years,
      latitude: b.latitude,
      longitude: b.longitude,
    });
    res.json({ worker: toPublicWorker(worker) });
  }),
);

const availabilitySchema = z.object({
  available: z.boolean(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

/**
 * PUT /worker/availability — go online / offline.
 *
 * Worker-role only, and always applied to the worker in the token: there is no
 * id parameter, so one worker cannot toggle another's availability. An
 * unverified worker may not go online at all — that would put them into the
 * matching pool.
 */
workerRouter.put(
  "/availability",
  requireAuth("worker"),
  asyncHandler(async (req, res) => {
    const b = availabilitySchema.parse(req.body);
    const workerId = requireWorkerId(auth(req));

    if (b.available) {
      const current = await findWorkerById(workerId);
      if (current?.verification_status !== "verified") {
        throw new ApiError(
          403,
          `Cannot go online while verification is "${current?.verification_status ?? "unknown"}". ` +
            "Complete KYC via POST /kyc/session first.",
        );
      }
    }

    const worker = await updateWorker(workerId, {
      available: b.available,
      latitude: b.latitude,
      longitude: b.longitude,
    });
    res.json({ worker: toPublicWorker(worker) });
  }),
);
