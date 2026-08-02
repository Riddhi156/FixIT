import { query, queryOne } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";
import { ACTIVE_JOB_STATUSES } from "./jobService";

// ─── Live worker position ───────────────────────────────────────────────────
//
// Called every 5-15s per active job, so it is the highest-frequency write in the
// API. Kept to one ownership check plus one insert; the ETA is computed in JS
// rather than SQL to avoid a second round trip.

export interface LocationInput {
  jobId: string;
  workerId: string;
  latitude: number;
  longitude: number;
  accuracyM?: number;
  heading?: number;
  speedKph?: number;
}

export interface LocationResult {
  recorded_at: string;
  distance_km: number | null;
  eta_minutes: number | null;
  job_status: string;
}

/** Straight-line distance in km. Good enough for an ETA hint. */
export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Assumed city driving speed when the device reports no usable speed. */
const ASSUMED_SPEED_KPH = 22;

/**
 * Records a position ping for a job the worker is actually assigned to.
 *
 * Rejects pings for a job that isn't the worker's, and for a job that isn't
 * active — there is no reason to keep tracking someone after completion, and it
 * would keep leaking their location to the customer.
 */
export async function recordWorkerLocation(
  input: LocationInput,
): Promise<LocationResult> {
  const job = await queryOne<{
    id: string;
    status: string;
    worker_id: string | null;
    latitude: number | null;
    longitude: number | null;
  }>(`SELECT id, status, worker_id, latitude, longitude FROM jobs WHERE id = $1`, [
    input.jobId,
  ]);

  if (!job) throw new ApiError(404, "Job not found");
  if (job.worker_id !== input.workerId) {
    throw new ApiError(403, "This job is not assigned to you");
  }
  if (!ACTIVE_JOB_STATUSES.includes(job.status as never)) {
    throw new ApiError(
      409,
      `Location updates are only accepted on an active job; this one is "${job.status}".`,
    );
  }

  let distanceKm: number | null = null;
  let etaMinutes: number | null = null;

  if (job.latitude !== null && job.longitude !== null) {
    distanceKm = haversineKm(
      input.latitude,
      input.longitude,
      job.latitude,
      job.longitude,
    );
    // Use the reported speed only if the worker is actually moving; a stopped
    // vehicle would otherwise produce an infinite ETA.
    const speed =
      input.speedKph !== undefined && input.speedKph > 5
        ? input.speedKph
        : ASSUMED_SPEED_KPH;
    etaMinutes = Math.max(0, Math.round((distanceKm / speed) * 60));
  }

  const rows = await query<{ recorded_at: string }>(
    `INSERT INTO worker_locations
       (worker_id, job_id, latitude, longitude, accuracy_m, heading, speed_kph, eta_minutes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING recorded_at`,
    [
      input.workerId,
      input.jobId,
      input.latitude,
      input.longitude,
      input.accuracyM ?? null,
      input.heading ?? null,
      input.speedKph ?? null,
      etaMinutes,
    ],
  );

  // Keep the worker's coarse position current too — the matching engine ranks on
  // it, so a stale value would misjudge distance on their next job.
  await query(
    `UPDATE workers SET latitude = $2, longitude = $3, updated_at = now() WHERE id = $1`,
    [input.workerId, input.latitude, input.longitude],
  );

  return {
    recorded_at: rows[0].recorded_at,
    distance_km: distanceKm === null ? null : Math.round(distanceKm * 100) / 100,
    eta_minutes: etaMinutes,
    job_status: job.status,
  };
}

/** Recent track for a job, oldest first — for drawing a path. */
export async function locationTrack(jobId: string, limit = 200) {
  return query(
    `SELECT latitude, longitude, heading, speed_kph, eta_minutes, recorded_at
     FROM worker_locations
     WHERE job_id = $1
     ORDER BY recorded_at DESC
     LIMIT $2`,
    [jobId, limit],
  );
}
