import { query } from "../db/pool";
import { env } from "../config/env";
import { ApiError } from "../middleware/errorHandler";
import { ACTIVE_JOB_STATUSES } from "./jobService";

// ─── The one and only matching engine ───────────────────────────────────────
//
// Both callers use this module and nothing else:
//
//   * the automatic dispatcher (queues/workers/dispatchWorker.ts), driven by the
//     job_pending database trigger;
//   * the manual/admin endpoint (GET /admin/jobs/:id/candidates), used to
//     inspect or override a ranking.
//
// Keeping one implementation is why an admin preview always agrees with what the
// dispatcher will actually do.
//
// Hard filters exclude a worker outright. Soft factors only reorder the ones
// that survive. Unverified workers are excluded in SQL, so no ranking tweak or
// new call site can accidentally let one through.

/** Relative weights of the soft factors. Must sum to 1. */
export const WEIGHTS = {
  proximity: 0.35,
  rating: 0.25,
  fairness: 0.25,
  expertise: 0.15,
} as const;

/** jobs_7d at which the fairness bonus bottoms out. */
const FAIRNESS_SATURATION_JOBS = 20;

export interface Candidate {
  worker_id: string;
  name: string;
  category: string;
  tier: "skilled" | "unskilled";
  experience_years: number;
  rating: number;
  rating_count: number;
  distance_km: number | null;
  jobs_7d: number;
  fairness_score: number;
  score: number;
  breakdown: {
    proximity: number;
    rating: number;
    fairness: number;
    expertise: number;
  };
}

export interface MatchInput {
  jobId: string;
  category: string;
  latitude: number | null;
  longitude: number | null;
  /** Defaults to MATCH_RADIUS_KM. */
  radiusKm?: number;
  limit?: number;
}

interface CandidateRow {
  worker_id: string;
  name: string;
  category: string;
  tier: "skilled" | "unskilled";
  experience_years: number;
  rating: string;
  rating_count: number;
  distance_km: number | null;
  jobs_7d: number;
  fairness_score: string;
}

/**
 * Ranks eligible workers for a job, best first.
 *
 * Excluded by SQL:
 *   - not verification_status = 'verified'   (KYC gate, Phase 7)
 *   - not available                          (worker is offline)
 *   - wrong trade category
 *   - already busy on an active job
 *   - already offered this job and declined / let it expire
 *   - further away than radiusKm (when both sides have coordinates)
 */
export async function rankCandidates(input: MatchInput): Promise<Candidate[]> {
  const radiusKm = input.radiusKm ?? env.matchRadiusKm;
  const limit = input.limit ?? 25;

  const rows = await query<CandidateRow>(
    `
    WITH candidate AS (
      SELECT
        w.id   AS worker_id,
        w.name,
        w.category,
        w.tier,
        w.experience_years,
        w.rating,
        w.rating_count,
        CASE
          WHEN $2::float8 IS NOT NULL AND $3::float8 IS NOT NULL
               AND w.latitude IS NOT NULL AND w.longitude IS NOT NULL
          THEN 6371 * acos(least(1, greatest(-1,
                 cos(radians($2)) * cos(radians(w.latitude)) *
                   cos(radians(w.longitude) - radians($3)) +
                 sin(radians($2)) * sin(radians(w.latitude))
               )))
          ELSE NULL
        END AS distance_km,
        COALESCE(f.jobs_7d, 0)        AS jobs_7d,
        COALESCE(f.fairness_score, 1) AS fairness_score
      FROM workers w
      LEFT JOIN worker_fairness f ON f.worker_id = w.id
      WHERE w.category = $1
        -- KYC gate: an unverified worker is never a candidate.
        AND w.verification_status = 'verified'
        AND w.available = true
        -- Not already on a job.
        AND NOT EXISTS (
          SELECT 1 FROM jobs j
          WHERE j.worker_id = w.id AND j.status = ANY($5::job_status[])
        )
        -- Never re-offer to someone who already said no (or timed out) on this
        -- job; that is what makes escalation move forward instead of looping.
        AND NOT EXISTS (
          SELECT 1 FROM job_dispatches d
          WHERE d.job_id = $4
            AND d.worker_id = w.id
            AND d.status IN ('declined', 'expired', 'offered')
        )
    )
    SELECT * FROM candidate
    WHERE distance_km IS NULL OR distance_km <= $6
    ORDER BY distance_km ASC NULLS LAST, rating DESC
    LIMIT $7
    `,
    [
      input.category,
      input.latitude,
      input.longitude,
      input.jobId,
      ACTIVE_JOB_STATUSES,
      radiusKm,
      limit,
    ],
  );

  return rows
    .map((row) => score(row, radiusKm))
    .sort((a, b) => b.score - a.score);
}

/** Turns a candidate row into a 0..1 score plus the breakdown behind it. */
function score(row: CandidateRow, radiusKm: number): Candidate {
  const distance = row.distance_km;
  // An unknown distance scores neutral rather than best or worst — we shouldn't
  // reward a worker for having no location on file.
  const proximity =
    distance === null ? 0.5 : Math.max(0, 1 - distance / radiusKm);

  const rating = Number(row.rating);
  // A worker with no reviews yet sits at the platform's assumed baseline (0.6)
  // instead of scoring 0, which would make new workers unmatchable forever.
  const ratingScore =
    row.rating_count === 0 ? 0.6 : Math.min(1, Math.max(0, rating / 5));

  const fairness = Math.min(1, Math.max(0, Number(row.fairness_score)));

  const experience = Math.min(1, row.experience_years / 10);
  const expertise = row.tier === "skilled" ? experience : experience * 0.7;

  const breakdown = {
    proximity: round4(proximity),
    rating: round4(ratingScore),
    fairness: round4(fairness),
    expertise: round4(expertise),
  };

  const total =
    proximity * WEIGHTS.proximity +
    ratingScore * WEIGHTS.rating +
    fairness * WEIGHTS.fairness +
    expertise * WEIGHTS.expertise;

  return {
    worker_id: row.worker_id,
    name: row.name,
    category: row.category,
    tier: row.tier,
    experience_years: row.experience_years,
    rating,
    rating_count: row.rating_count,
    distance_km: distance === null ? null : round4(distance),
    jobs_7d: row.jobs_7d,
    fairness_score: round4(fairness),
    score: round4(total),
    breakdown,
  };
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

/** Fairness value for a worker given their recent volume. Used by the recalc. */
export function fairnessFromVolume(jobs7d: number, hoursSinceLast: number | null): number {
  const volumePenalty = Math.min(1, jobs7d / FAIRNESS_SATURATION_JOBS);
  let value = 1 - volumePenalty;
  // Someone who hasn't worked in a while creeps back up the queue even if their
  // 7-day count is high, so a busy week doesn't sideline them indefinitely.
  if (hoursSinceLast !== null) {
    value += Math.min(0.25, (hoursSinceLast / 168) * 0.25);
  } else {
    value += 0.25; // never assigned
  }
  return Math.min(1, Math.max(0, round4(value)));
}

/** The best candidate, or null when the pool is empty. */
export async function topCandidate(input: MatchInput): Promise<Candidate | null> {
  const ranked = await rankCandidates(input);
  return ranked[0] ?? null;
}

/** Explains why a specific worker is or isn't eligible — for support tooling. */
export async function explainEligibility(
  jobId: string,
  workerId: string,
): Promise<{ eligible: boolean; reasons: string[] }> {
  const rows = await query<{
    verification_status: string;
    available: boolean;
    category: string;
    job_category: string;
    busy: boolean;
    already_offered: boolean;
  }>(
    `SELECT w.verification_status, w.available, w.category,
            j.category AS job_category,
            EXISTS (SELECT 1 FROM jobs a WHERE a.worker_id = w.id AND a.status = ANY($3::job_status[])) AS busy,
            EXISTS (SELECT 1 FROM job_dispatches d
                    WHERE d.job_id = j.id AND d.worker_id = w.id
                      AND d.status IN ('declined','expired','offered')) AS already_offered
     FROM workers w CROSS JOIN jobs j
     WHERE w.id = $1 AND j.id = $2`,
    [workerId, jobId, ACTIVE_JOB_STATUSES],
  );

  const row = rows[0];
  if (!row) throw new ApiError(404, "No such job/worker pair");

  const reasons: string[] = [];
  if (row.verification_status !== "verified") {
    reasons.push(`verification_status is "${row.verification_status}", not "verified"`);
  }
  if (!row.available) reasons.push("worker is offline (available = false)");
  if (row.category !== row.job_category) {
    reasons.push(`worker trade "${row.category}" does not match job "${row.job_category}"`);
  }
  if (row.busy) reasons.push("worker already has an active job");
  if (row.already_offered) {
    reasons.push("worker already declined or let an offer on this job expire");
  }

  return { eligible: reasons.length === 0, reasons };
}
