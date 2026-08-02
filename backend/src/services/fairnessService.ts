import { query, queryOne } from "../db/pool";
import { logger } from "../observability/logger";
import { fairnessFromVolume } from "./matchingEngine";

// ─── Cached fairness queue ──────────────────────────────────────────────────
//
// "How much work has this worker had lately" is needed for every candidate on
// every match. Computing it live meant aggregating the jobs table inside the
// matching query on the hot path.
//
// It now lives in worker_fairness, recomputed only when something changes it:
// a completed job (queued on the completion hook) or an assignment. The
// matching query just LEFT JOINs the cache, and a worker with no cache row
// scores the neutral default of 1 rather than being excluded.

/** Recomputes and stores fairness for one worker. */
export async function recalculateWorkerFairness(
  workerId: string,
): Promise<number> {
  const row = await queryOne<{
    jobs_7d: number;
    jobs_30d: number;
    earnings_7d: string;
    last_assigned_at: string | null;
    hours_since_last: number | null;
  }>(
    `SELECT
       COUNT(*) FILTER (WHERE completed_at > now() - interval '7 days')::int  AS jobs_7d,
       COUNT(*) FILTER (WHERE completed_at > now() - interval '30 days')::int AS jobs_30d,
       COALESCE(SUM(final_amount) FILTER (WHERE completed_at > now() - interval '7 days'), 0) AS earnings_7d,
       MAX(accepted_at) AS last_assigned_at,
       EXTRACT(EPOCH FROM (now() - MAX(accepted_at))) / 3600 AS hours_since_last
     FROM jobs
     WHERE worker_id = $1 AND status = 'completed'`,
    [workerId],
  );

  const jobs7d = row?.jobs_7d ?? 0;
  const hoursSinceLast =
    row?.hours_since_last === null || row?.hours_since_last === undefined
      ? null
      : Number(row.hours_since_last);

  const fairness = fairnessFromVolume(jobs7d, hoursSinceLast);

  await query(
    `INSERT INTO worker_fairness
       (worker_id, jobs_7d, jobs_30d, earnings_7d, last_assigned_at, fairness_score, computed_at)
     VALUES ($1,$2,$3,$4,$5,$6, now())
     ON CONFLICT (worker_id) DO UPDATE SET
       jobs_7d          = EXCLUDED.jobs_7d,
       jobs_30d         = EXCLUDED.jobs_30d,
       earnings_7d      = EXCLUDED.earnings_7d,
       last_assigned_at = EXCLUDED.last_assigned_at,
       fairness_score   = EXCLUDED.fairness_score,
       computed_at      = now()`,
    [
      workerId,
      jobs7d,
      row?.jobs_30d ?? 0,
      row?.earnings_7d ?? 0,
      row?.last_assigned_at ?? null,
      fairness,
    ],
  );

  logger.debug(
    { evt: "fairness.recalc", worker_id: workerId, jobs_7d: jobs7d, fairness },
    "fairness recalculated",
  );
  return fairness;
}

/**
 * Invalidates the cached entry so the next match recomputes it.
 *
 * Used when we want the effect immediately but don't want to pay for the
 * aggregate inline — the recalc is queued instead.
 */
export async function invalidateWorkerFairness(workerId: string): Promise<void> {
  await query(
    `UPDATE worker_fairness SET computed_at = 'epoch'::timestamptz WHERE worker_id = $1`,
    [workerId],
  );
}

/**
 * Recomputes every worker whose cache is older than `staleMinutes`.
 * Runs on a repeatable schedule as a safety net for anything the event-driven
 * path missed (e.g. a job completed while the queue was down).
 */
export async function recalculateStaleFairness(
  staleMinutes = 60,
  limit = 500,
): Promise<number> {
  const stale = await query<{ id: string }>(
    `SELECT w.id
     FROM workers w
     LEFT JOIN worker_fairness f ON f.worker_id = w.id
     WHERE f.worker_id IS NULL
        OR f.computed_at < now() - ($1 || ' minutes')::interval
     LIMIT $2`,
    [String(staleMinutes), limit],
  );

  for (const w of stale) {
    await recalculateWorkerFairness(w.id).catch((err) =>
      logger.warn({ err, worker_id: w.id }, "fairness recalc failed"),
    );
  }
  return stale.length;
}

export async function getFairness(workerId: string) {
  return queryOne(
    `SELECT worker_id, jobs_7d, jobs_30d, earnings_7d, last_assigned_at,
            fairness_score, computed_at
     FROM worker_fairness WHERE worker_id = $1`,
    [workerId],
  );
}
