import { query } from "../db/pool";
import type { WorkerRow } from "./workerService";

export interface JobRow {
  id: string;
  category: string;
  issue: string | null;
  severity: "low" | "medium" | "high" | null;
  image_url: string | null;
  parts_cost_min: string | null;
  parts_cost_max: string | null;
  labour_cost_min: string | null;
  labour_cost_max: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  user_name: string;
  distance_km: number | null; // null when either side lacks coordinates
  already_bid: boolean;
}

/**
 * Jobs (diagnoses) matching a worker's category that aren't already booked.
 * When both the job and the worker have coordinates, results are annotated with
 * distance and filtered to `radiusKm`; jobs without coordinates are always
 * included (we can't know they're out of range).
 */
export async function listJobsForWorker(
  worker: WorkerRow,
  radiusKm = 10,
): Promise<JobRow[]> {
  const rows = await query<JobRow>(
    `SELECT
        d.id, d.category, d.issue, d.severity, d.image_url,
        d.parts_cost_min, d.parts_cost_max, d.labour_cost_min, d.labour_cost_max,
        d.latitude, d.longitude, d.created_at,
        u.name AS user_name,
        CASE
          WHEN $2::float8 IS NOT NULL AND d.latitude IS NOT NULL THEN
            6371 * acos(least(1, greatest(-1,
              cos(radians($2)) * cos(radians(d.latitude)) *
                cos(radians(d.longitude) - radians($3)) +
              sin(radians($2)) * sin(radians(d.latitude))
            )))
          ELSE NULL
        END AS distance_km,
        EXISTS (
          SELECT 1 FROM bids b WHERE b.diagnosis_id = d.id AND b.worker_id = $4
        ) AS already_bid
     FROM diagnoses d
     JOIN users u ON u.id = d.user_id
     WHERE d.category = $1
       AND NOT EXISTS (
         SELECT 1 FROM bookings bk WHERE bk.bid_id IN (
           SELECT id FROM bids WHERE diagnosis_id = d.id
         )
       )
     ORDER BY distance_km ASC NULLS LAST, d.created_at DESC
     LIMIT 100`,
    [worker.category, worker.latitude, worker.longitude, worker.id],
  );

  return rows.filter(
    (j) => j.distance_km == null || j.distance_km <= radiusKm,
  );
}
