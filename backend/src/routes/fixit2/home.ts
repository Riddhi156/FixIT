import { Router } from "express";
import { z } from "zod";
import { query, queryOne } from "../../db/pool";
import { ApiError } from "../../middleware/errorHandler";
import { asyncHandler, auth, requireAuth } from "../../middleware/auth";

// Mounted at /api. Home-health surface: the customer's appliances and the
// telemetry their IoT devices report.
//
// Two behaviours were removed here. The old GET /api/appliances returned every
// appliance row in the database to anyone who asked, and seeded three fake ones
// (an "LG Inverter Air Conditioner" and friends) on first call. The old
// GET /api/iot-telemetry invented readings with Math.random() on every request,
// including a 5% chance of reporting a water leak that was not happening.
// Both now read only rows the caller owns, and telemetry is written by devices
// through POST /api/iot-telemetry.
export const fixit2HomeRouter = Router();

interface ApplianceRow {
  id: string;
  property_id: string;
  name: string;
  category: string;
  purchase_date: string | null;
  warranty_expiry: string | null;
  health_score: number;
  telemetry_status: string;
  created_at: string;
}

/** Asserts the property exists and belongs to the caller. */
async function assertOwnsProperty(
  propertyId: string,
  ownerId: string,
): Promise<void> {
  const row = await queryOne<{ id: string }>(
    `SELECT id FROM properties WHERE id = $1 AND owner_id = $2`,
    [propertyId, ownerId],
  );
  if (!row) throw new ApiError(404, "Property not found");
}

/** GET /api/appliances — appliances across the caller's own properties. */
fixit2HomeRouter.get(
  "/appliances",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const rows = await query<ApplianceRow>(
      `SELECT a.* FROM appliances a
       JOIN properties p ON p.id = a.property_id
       WHERE p.owner_id = $1
       ORDER BY a.created_at`,
      [auth(req).authId],
    );
    res.json(rows);
  }),
);

const createApplianceSchema = z.object({
  property_id: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(40),
  purchase_date: z.string().trim().date().optional().nullable(),
  warranty_expiry: z.string().trim().date().optional().nullable(),
});

/** POST /api/appliances — add an appliance to a property the caller owns. */
fixit2HomeRouter.post(
  "/appliances",
  requireAuth("client", "admin"),
  asyncHandler(async (req, res) => {
    const body = createApplianceSchema.parse(req.body);
    await assertOwnsProperty(body.property_id, auth(req).authId);

    const rows = await query<ApplianceRow>(
      `INSERT INTO appliances
         (property_id, name, category, purchase_date, warranty_expiry)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING *`,
      [
        body.property_id,
        body.name,
        body.category,
        body.purchase_date ?? null,
        body.warranty_expiry ?? null,
      ],
    );
    res.status(201).json(rows[0]);
  }),
);

/** DELETE /api/appliances/:id — scoped to appliances the caller owns. */
fixit2HomeRouter.delete(
  "/appliances/:id",
  requireAuth("client", "admin"),
  asyncHandler(async (req, res) => {
    const id = z.string().uuid().parse(req.params.id);
    const deleted = await queryOne(
      `DELETE FROM appliances
       WHERE id = $1
         AND property_id IN (SELECT id FROM properties WHERE owner_id = $2)
       RETURNING id`,
      [id, auth(req).authId],
    );
    if (!deleted) throw new ApiError(404, "Appliance not found");
    res.json({ message: "Appliance deleted successfully" });
  }),
);

/**
 * GET /api/iot-telemetry — the latest reading per device, for the caller's
 * properties. Returns [] when no device has reported yet, rather than
 * fabricating a plausible-looking reading.
 */
fixit2HomeRouter.get(
  "/iot-telemetry",
  requireAuth(),
  asyncHandler(async (req, res) => {
    const rows = await query(
      `SELECT t.id, t.property_id, t.device_type, t.current_value, t.status, t.recorded_at
       FROM iot_telemetry t
       JOIN properties p ON p.id = t.property_id
       WHERE p.owner_id = $1
       ORDER BY t.device_type`,
      [auth(req).authId],
    );
    res.json(rows);
  }),
);

const telemetrySchema = z.object({
  property_id: z.string().uuid(),
  device_type: z.string().trim().min(1).max(40),
  current_value: z.coerce.number().finite(),
  status: z.string().trim().min(1).max(40).default("normal"),
});

/**
 * POST /api/iot-telemetry — device ingest. One row per (property, device);
 * a new reading replaces the previous one.
 *
 * Authenticated as the property owner. A dedicated device credential would be
 * the next step for gateways that can't hold a user token — noted in
 * PRODUCTION_READINESS.md.
 */
fixit2HomeRouter.post(
  "/iot-telemetry",
  requireAuth("client", "admin"),
  asyncHandler(async (req, res) => {
    const body = telemetrySchema.parse(req.body);
    await assertOwnsProperty(body.property_id, auth(req).authId);

    const rows = await query(
      `INSERT INTO iot_telemetry (property_id, device_type, current_value, status)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (property_id, device_type) DO UPDATE SET
         current_value = EXCLUDED.current_value,
         status        = EXCLUDED.status,
         recorded_at   = now()
       RETURNING *`,
      [body.property_id, body.device_type, body.current_value, body.status],
    );
    res.status(201).json(rows[0]);
  }),
);
