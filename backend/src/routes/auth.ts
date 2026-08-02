import { Router } from "express";
import { z } from "zod";
import { asyncHandler, auth, requireAuth } from "../middleware/auth";
import { ApiError } from "../middleware/errorHandler";
import { query } from "../db/pool";
import {
  getProfile,
  invalidateIdentity,
  syncRoleToSupabase,
} from "../services/identityService";
import { supabaseAuthConfigured } from "../config/env";

export const authRouter = Router();

// ─── Identity is issued by Supabase, not by this API ────────────────────────
// Sign-up, sign-in, password reset, OTP and token refresh all happen against
// Supabase GoTrue directly from the client. This API only ever *verifies* the
// resulting access token. The old POST /auth/register and /auth/login endpoints
// minted their own bcrypt-backed JWTs; keeping them would mean two token
// issuers and two password stores, so they are explicitly retired below rather
// than silently 404ing.

const RETIRED_MESSAGE =
  "This endpoint has been removed. Authenticate with Supabase Auth " +
  "(supabase.auth.signInWithPassword / signUp / verifyOtp) and send the " +
  "resulting access token as `Authorization: Bearer <token>`. See AUTH.md.";

for (const path of ["/register", "/login"]) {
  authRouter.post(path, (_req, res) => {
    res.status(410).json({ error: RETIRED_MESSAGE });
  });
}

/**
 * GET /auth/me — the caller's resolved identity.
 *
 * Also the endpoint a client should call once after sign-in: it provisions the
 * profile + domain row for a brand-new Supabase user, so the rest of the API
 * has something to hang data off.
 */
authRouter.get(
  "/me",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const identity = auth(req);

    const extra =
      identity.role === "worker" && identity.workerId
        ? (
            await query<{
              category: string;
              tier: string;
              verification_status: string;
              available: boolean;
              rating: string;
              rating_count: number;
            }>(
              `SELECT category, tier, verification_status, available, rating, rating_count
               FROM workers WHERE id = $1`,
              [identity.workerId],
            )
          )[0]
        : null;

    res.json({
      auth_id: identity.authId,
      role: identity.role,
      email: identity.email,
      phone: identity.phone,
      full_name: identity.fullName,
      user_id: identity.userId,
      worker_id: identity.workerId,
      // Tells a worker client whether it must send them through onboarding.
      onboarding_required: identity.role === "worker" && !identity.workerId,
      worker: extra
        ? {
            category: extra.category,
            tier: extra.tier,
            verification_status: extra.verification_status,
            available: extra.available,
            rating: Number(extra.rating),
            rating_count: extra.rating_count,
          }
        : null,
    });
  }),
);

const patchProfileSchema = z.object({
  full_name: z.string().trim().min(1).max(120).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{8,15}$/, "Enter a valid phone number")
    .optional(),
});

/**
 * PATCH /auth/me — update the caller's own profile.
 * Deliberately cannot change `role`: that is an admin action in Supabase.
 */
authRouter.patch(
  "/me",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const body = patchProfileSchema.parse(req.body);
    const identity = auth(req);

    const rows = await query(
      `UPDATE profiles SET
         full_name = COALESCE($2, full_name),
         phone     = COALESCE($3, phone)
       WHERE id = $1
       RETURNING id, role, email, phone, full_name`,
      [identity.authId, body.full_name ?? null, body.phone ?? null],
    );

    // Keep the denormalised copies on the domain rows in step.
    if (identity.userId) {
      await query(
        `UPDATE users SET name = COALESCE($2, name), phone = COALESCE($3, phone), updated_at = now()
         WHERE id = $1`,
        [identity.userId, body.full_name ?? null, body.phone ?? null],
      );
    }
    if (identity.workerId) {
      await query(
        `UPDATE workers SET name = COALESCE($2, name), phone = COALESCE($3, phone), updated_at = now()
         WHERE id = $1`,
        [identity.workerId, body.full_name ?? null, body.phone ?? null],
      );
    }

    invalidateIdentity(identity.authId);
    res.json({ profile: rows[0] });
  }),
);

/**
 * POST /auth/sync-role — admin-only. Copies a profile's role into the Supabase
 * user's app_metadata so it travels as a token claim and skips the DB lookup.
 */
authRouter.post(
  "/sync-role",
  requireAuth("admin"),
  asyncHandler(async (req, res) => {
    const { auth_id } = z
      .object({ auth_id: z.string().uuid() })
      .parse(req.body);

    const profile = await getProfile(auth_id);
    if (!profile) throw new ApiError(404, "No profile for that auth id");

    const synced = await syncRoleToSupabase(auth_id, profile.role);
    invalidateIdentity(auth_id);
    res.json({
      auth_id,
      role: profile.role,
      synced,
      detail: synced
        ? "Role written to Supabase app_metadata."
        : "SUPABASE_SERVICE_ROLE_KEY not configured — role remains DB-only (still enforced).",
    });
  }),
);

/** GET /auth/config — non-secret auth facts, for clients and health checks. */
authRouter.get("/config", (_req, res) => {
  res.json({
    provider: "supabase",
    configured: supabaseAuthConfigured,
    header: "Authorization: Bearer <supabase_access_token>",
    roles: ["client", "worker", "admin"],
  });
});
