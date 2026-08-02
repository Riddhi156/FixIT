import { Router } from "express";
import { z } from "zod";
import { query, queryOne } from "../../db/pool";
import { ApiError } from "../../middleware/errorHandler";
import { asyncHandler, auth, requireAuth } from "../../middleware/auth";
import { invalidateIdentity } from "../../services/identityService";

// Mounted at /api/auth. This is the surface the web frontend talks to.
//
// Previously every route here was keyed off an `?email=` query parameter and
// had no auth at all, so any caller could read, edit or delete any account's
// profile and properties by guessing an email address. Ownership is now taken
// from the verified token only — the email parameter is gone.
export const fixit2AuthRouter = Router();

interface PropertyRow {
  id: string;
  owner_id: string;
  name: string;
  address: string;
  property_type: string;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
}

async function propertiesFor(ownerId: string): Promise<PropertyRow[]> {
  return query<PropertyRow>(
    `SELECT id, owner_id, name, address, property_type, latitude, longitude, created_at
     FROM properties WHERE owner_id = $1 ORDER BY created_at`,
    [ownerId],
  );
}

/**
 * POST /api/auth/register-or-login — retired.
 *
 * It created an account from nothing but an email string in the request body,
 * which is not authentication.
 */
fixit2AuthRouter.post("/register-or-login", (_req, res) => {
  res.status(410).json({
    error:
      "Removed. Sign in with Supabase Auth on the client, then call " +
      "GET /api/auth/profile with `Authorization: Bearer <access_token>`. " +
      "That call provisions the profile on first use. See AUTH.md.",
  });
});

/**
 * GET /api/auth/profile — the caller's own profile and properties.
 * Provisioning happens in requireAuth(), so a brand-new Supabase user gets a
 * profile row on their first call here.
 */
fixit2AuthRouter.get(
  "/profile",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const identity = auth(req);
    res.json({
      id: identity.authId,
      email: identity.email,
      display_name: identity.fullName,
      role: identity.role,
      phone: identity.phone,
      user_id: identity.userId,
      worker_id: identity.workerId,
      properties: await propertiesFor(identity.authId),
    });
  }),
);

const updateProfileSchema = z.object({
  display_name: z.string().trim().min(1).max(120).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9]{8,15}$/)
    .optional(),
});

/**
 * PUT /api/auth/profile — update own profile.
 * `role` is not accepted: privilege changes are an admin action in Supabase.
 */
fixit2AuthRouter.put(
  "/profile",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const body = updateProfileSchema.parse(req.body);
    const identity = auth(req);

    const rows = await query<{
      id: string;
      email: string | null;
      full_name: string | null;
      role: string;
      phone: string | null;
    }>(
      `UPDATE profiles SET
         full_name = COALESCE($2, full_name),
         phone     = COALESCE($3, phone)
       WHERE id = $1
       RETURNING id, email, full_name, role, phone`,
      [identity.authId, body.display_name ?? null, body.phone ?? null],
    );

    invalidateIdentity(identity.authId);
    const p = rows[0];
    res.json({
      id: p.id,
      email: p.email,
      display_name: p.full_name,
      role: p.role,
      phone: p.phone,
      properties: await propertiesFor(identity.authId),
    });
  }),
);

const createPropertySchema = z.object({
  name: z.string().trim().min(1).max(120),
  address: z.string().trim().min(1).max(500),
  property_type: z.string().trim().max(40).default("Apartment"),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
});

/** POST /api/auth/properties — add a property owned by the caller. */
fixit2AuthRouter.post(
  "/properties",
  requireAuth("client", "admin"),
  asyncHandler(async (req, res) => {
    const body = createPropertySchema.parse(req.body);
    const rows = await query<PropertyRow>(
      `INSERT INTO properties (owner_id, name, address, property_type, latitude, longitude)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, owner_id, name, address, property_type, latitude, longitude, created_at`,
      [
        auth(req).authId,
        body.name,
        body.address,
        body.property_type,
        body.latitude ?? null,
        body.longitude ?? null,
      ],
    );
    res.status(201).json(rows[0]);
  }),
);

/** DELETE /api/auth/properties/:id — only ever the caller's own property. */
fixit2AuthRouter.delete(
  "/properties/:id",
  requireAuth("client", "admin"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const deleted = await queryOne(
      `DELETE FROM properties WHERE id = $1 AND owner_id = $2 RETURNING id`,
      [id, auth(req).authId],
    );
    if (!deleted) throw new ApiError(404, "Property not found");
    res.json({ message: "Property successfully deleted" });
  }),
);
