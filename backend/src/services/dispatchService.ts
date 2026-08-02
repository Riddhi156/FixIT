import { query, queryOne, withTransaction } from "../db/pool";
import { env } from "../config/env";
import { ApiError } from "../middleware/errorHandler";
import { logger } from "../observability/logger";
import { rankCandidates, type Candidate } from "./matchingEngine";
import { transitionJobStatus, type JobRow } from "./jobService";
import {
  cancelAcceptanceTimeout,
  enqueueAcceptanceTimeout,
  enqueueDispatch,
  enqueueFairnessRecalc,
  enqueueNotification,
} from "../queues";

// ─── Dispatch and escalate ──────────────────────────────────────────────────
//
// A job is offered to one worker at a time. The top-ranked candidate gets
// DISPATCH_ACCEPTANCE_WINDOW_MINUTES (default 15) to respond:
//
//   accepts  -> job becomes 'assigned', chain ends
//   declines -> offer marked declined, next candidate offered immediately
//   silence  -> the delayed timeout task marks it expired and re-ranks
//
// Re-ranking (rather than walking a frozen list) matters: over 15 minutes
// workers go offline, finish other jobs, or move. The next offer reflects the
// world as it is now. Declined/expired workers are excluded in SQL so the chain
// always advances.
//
// After DISPATCH_MAX_ATTEMPTS rounds, or when the candidate pool is empty, the
// job goes to 'expired' and the customer is told rather than left waiting.

export interface DispatchOutcome {
  status: "offered" | "no_candidates" | "exhausted" | "not_dispatchable";
  jobId: string;
  dispatchId?: string;
  workerId?: string;
  rank?: number;
  score?: number;
  expiresAt?: string;
  attempt?: number;
  detail?: string;
}

interface DispatchRow {
  id: string;
  job_id: string;
  worker_id: string;
  rank: number;
  score: string;
  status: "offered" | "accepted" | "declined" | "expired" | "superseded";
  offered_at: string;
  expires_at: string;
}

/** Statuses from which a fresh offer may be made. */
const DISPATCHABLE = new Set(["pending", "dispatching"]);

/**
 * Runs one dispatch round for a job: rank, offer to the best candidate, arm the
 * timeout.
 *
 * Safe to call concurrently — the job row is locked and the partial unique index
 * on job_dispatches (one 'offered' row per job) is the final guard against two
 * workers being offered the same job.
 */
export async function dispatchJob(
  jobId: string,
  trigger: "created" | "declined" | "timeout" | "requeued" | "manual" = "created",
): Promise<DispatchOutcome> {
  // Rank outside the transaction: it's a read-only query and we don't want to
  // hold a row lock across it.
  const job = await queryOne<JobRow>(`SELECT * FROM jobs WHERE id = $1`, [jobId]);
  if (!job) throw new ApiError(404, "Job not found");

  if (!DISPATCHABLE.has(job.status)) {
    return {
      status: "not_dispatchable",
      jobId,
      detail: `Job is "${job.status}"; only pending or dispatching jobs are offered.`,
    };
  }

  if (job.dispatch_attempts >= env.dispatchMaxAttempts) {
    await expireJob(
      jobId,
      `No worker accepted after ${job.dispatch_attempts} attempts.`,
    );
    return {
      status: "exhausted",
      jobId,
      attempt: job.dispatch_attempts,
      detail: `Escalation chain exhausted after ${env.dispatchMaxAttempts} attempts.`,
    };
  }

  const candidates = await rankCandidates({
    jobId,
    category: job.category,
    latitude: job.latitude,
    longitude: job.longitude,
  });

  if (candidates.length === 0) {
    // Nobody eligible right now. If we've already tried, give up; otherwise
    // leave the job pending so the next availability change can pick it up.
    await expireJob(
      jobId,
      "No verified, available worker in range for this trade.",
    );
    logger.warn(
      { evt: "dispatch.no_candidates", job_id: jobId, category: job.category, trigger },
      "no eligible workers",
    );
    return { status: "no_candidates", jobId };
  }

  const best = candidates[0];
  const offer = await createOffer(job, best, candidates.length);
  if (!offer) {
    // Another dispatch round won the race and has a live offer out.
    return {
      status: "not_dispatchable",
      jobId,
      detail: "Another offer for this job is already open.",
    };
  }

  // Arm the escalation timer. If this enqueue fails the sweep-expired-offers
  // maintenance job still catches it within a minute.
  await enqueueAcceptanceTimeout(
    { jobId, dispatchId: offer.id },
    env.dispatchAcceptanceWindowMinutes * 60_000,
  ).catch((err) =>
    logger.error(
      { err, job_id: jobId, dispatch_id: offer.id },
      "could not schedule acceptance timeout; relying on the sweeper",
    ),
  );

  await enqueueNotification({
    profileId: await profileIdForWorker(best.worker_id),
    event: "job_matched",
    jobId,
    title: "New job offer",
    body: `${job.category} job${best.distance_km !== null ? ` ${best.distance_km.toFixed(1)} km away` : ""}. You have ${env.dispatchAcceptanceWindowMinutes} minutes to accept.`,
    data: { job_id: jobId, dispatch_id: offer.id, kind: "job_offer" },
  }).catch((err) => logger.error({ err, job_id: jobId }, "offer notification failed"));

  logger.info(
    {
      evt: "dispatch.offered",
      job_id: jobId,
      dispatch_id: offer.id,
      worker_id: best.worker_id,
      score: best.score,
      attempt: offer.rank,
      candidate_pool: candidates.length,
      trigger,
    },
    "job offered to worker",
  );

  return {
    status: "offered",
    jobId,
    dispatchId: offer.id,
    workerId: best.worker_id,
    rank: offer.rank,
    score: best.score,
    expiresAt: offer.expires_at,
    attempt: offer.rank,
  };
}

/** Creates the offer row + moves the job to 'dispatching', atomically. */
async function createOffer(
  job: JobRow,
  candidate: Candidate,
  poolSize: number,
): Promise<DispatchRow | null> {
  return withTransaction(async (client) => {
    const locked = (
      await client.query<JobRow>(`SELECT * FROM jobs WHERE id = $1 FOR UPDATE`, [
        job.id,
      ])
    ).rows[0];
    if (!locked || !DISPATCHABLE.has(locked.status)) return null;

    // Any offer still marked 'offered' is stale by now (this round supersedes
    // it); clear it so the partial unique index below is free.
    await client.query(
      `UPDATE job_dispatches
       SET status = 'superseded', responded_at = now()
       WHERE job_id = $1 AND status = 'offered'`,
      [job.id],
    );

    const attempt = locked.dispatch_attempts + 1;
    const expiresAt = new Date(
      Date.now() + env.dispatchAcceptanceWindowMinutes * 60_000,
    );

    let inserted: DispatchRow;
    try {
      inserted = (
        await client.query<DispatchRow>(
          `INSERT INTO job_dispatches
             (job_id, worker_id, rank, score, score_breakdown, status, expires_at)
           VALUES ($1,$2,$3,$4,$5,'offered',$6)
           RETURNING *`,
          [
            job.id,
            candidate.worker_id,
            attempt,
            candidate.score,
            JSON.stringify({
              ...candidate.breakdown,
              distance_km: candidate.distance_km,
              candidate_pool: poolSize,
            }),
            expiresAt,
          ],
        )
      ).rows[0];
    } catch (err) {
      // 23505 = the one-open-offer unique index. Another round beat us here.
      if ((err as { code?: string }).code === "23505") return null;
      throw err;
    }

    // 'pending' -> 'dispatching' goes through the state machine; a job already
    // dispatching just has its counter bumped.
    if (locked.status === "pending") {
      await transitionJobStatus(job.id, "dispatching", { kind: "system" }, {
        client,
        patch: { dispatch_attempts: attempt, matched_at: new Date() },
        note: `Offered to worker ${candidate.worker_id} (score ${candidate.score})`,
      });
    } else {
      await client.query(
        `UPDATE jobs SET dispatch_attempts = $2, updated_at = now() WHERE id = $1`,
        [job.id, attempt],
      );
    }

    return inserted;
  });
}

/**
 * The offered worker accepts. Idempotent-ish: a second call returns 409 rather
 * than reassigning.
 */
export async function acceptDispatch(
  jobId: string,
  workerId: string,
): Promise<{ job: JobRow; dispatchId: string }> {
  const result = await withTransaction(async (client) => {
    const offer = (
      await client.query<DispatchRow>(
        `SELECT * FROM job_dispatches
         WHERE job_id = $1 AND worker_id = $2 AND status = 'offered'
         FOR UPDATE`,
        [jobId, workerId],
      )
    ).rows[0];

    if (!offer) {
      // Distinguish "never offered" from "too late", because the worker needs
      // to know which happened.
      const past = (
        await client.query<{ status: string }>(
          `SELECT status FROM job_dispatches
           WHERE job_id = $1 AND worker_id = $2
           ORDER BY offered_at DESC LIMIT 1`,
          [jobId, workerId],
        )
      ).rows[0];

      if (!past) throw new ApiError(404, "This job was not offered to you");
      if (past.status === "accepted") {
        throw new ApiError(409, "You have already accepted this job");
      }
      throw new ApiError(
        410,
        past.status === "expired"
          ? "This offer expired and has been passed to another worker."
          : `This offer is no longer open (${past.status}).`,
      );
    }

    if (new Date(offer.expires_at).getTime() < Date.now()) {
      // The timeout task hasn't run yet, but the window has closed.
      await client.query(
        `UPDATE job_dispatches SET status = 'expired', responded_at = now() WHERE id = $1`,
        [offer.id],
      );
      throw new ApiError(410, "This offer has expired.");
    }

    await client.query(
      `UPDATE job_dispatches SET status = 'accepted', responded_at = now() WHERE id = $1`,
      [offer.id],
    );

    const job = await transitionJobStatus(jobId, "assigned", { kind: "system" }, {
      client,
      patch: { worker_id: workerId },
      note: `Accepted by worker ${workerId}`,
    });

    return { job, dispatchId: offer.id };
  });

  // Side effects after commit, so a failed notification can't roll back an
  // accepted job.
  await cancelAcceptanceTimeout(result.dispatchId).catch(() => {});
  await enqueueFairnessRecalc({ workerId }).catch(() => {});

  const job = result.job;
  await enqueueNotification({
    profileId: job.client_id,
    event: "worker_accepted",
    jobId,
    title: "Professional on the way",
    body: "A verified professional accepted your job and will head over shortly.",
    data: { job_id: jobId, kind: "worker_accepted" },
  }).catch((err) => logger.error({ err, job_id: jobId }, "accept notification failed"));

  logger.info(
    { evt: "dispatch.accepted", job_id: jobId, worker_id: workerId, dispatch_id: result.dispatchId },
    "worker accepted job",
  );

  return result;
}

/**
 * The offered worker declines. Re-dispatch happens immediately rather than
 * waiting out the acceptance window.
 */
export async function declineDispatch(
  jobId: string,
  workerId: string,
  reason?: string,
): Promise<{ dispatchId: string }> {
  const dispatchId = await withTransaction(async (client) => {
    const offer = (
      await client.query<DispatchRow>(
        `SELECT * FROM job_dispatches
         WHERE job_id = $1 AND worker_id = $2 AND status = 'offered'
         FOR UPDATE`,
        [jobId, workerId],
      )
    ).rows[0];
    if (!offer) {
      throw new ApiError(404, "You have no open offer on this job");
    }

    await client.query(
      `UPDATE job_dispatches
       SET status = 'declined', responded_at = now(), decline_reason = $2
       WHERE id = $1`,
      [offer.id, reason ?? null],
    );
    return offer.id;
  });

  await cancelAcceptanceTimeout(dispatchId).catch(() => {});

  logger.info(
    { evt: "dispatch.declined", job_id: jobId, worker_id: workerId, reason: reason ?? null },
    "worker declined job — re-dispatching immediately",
  );

  // Immediate escalation: enqueued rather than inline so the worker's HTTP
  // response isn't waiting on a full re-rank.
  await enqueueDispatch({ jobId, trigger: "declined" });

  return { dispatchId };
}

/**
 * Acceptance window elapsed with no response. Marks the offer expired and
 * escalates. No-op when the worker already answered.
 */
export async function expireOffer(
  dispatchId: string,
): Promise<{ expired: boolean; jobId: string | null }> {
  const expired = await withTransaction(async (client) => {
    const offer = (
      await client.query<DispatchRow>(
        `SELECT * FROM job_dispatches WHERE id = $1 FOR UPDATE`,
        [dispatchId],
      )
    ).rows[0];
    if (!offer || offer.status !== "offered") {
      return { expired: false, jobId: offer?.job_id ?? null };
    }

    await client.query(
      `UPDATE job_dispatches SET status = 'expired', responded_at = now() WHERE id = $1`,
      [dispatchId],
    );
    return { expired: true, jobId: offer.job_id };
  });

  if (expired.expired && expired.jobId) {
    logger.info(
      { evt: "dispatch.expired", dispatch_id: dispatchId, job_id: expired.jobId },
      "offer expired — escalating to next candidate",
    );
    await enqueueDispatch({ jobId: expired.jobId, trigger: "timeout" });
  }
  return expired;
}

/**
 * Safety net for offers whose delayed timeout task was lost (Redis flushed, or
 * the worker process was down when it came due).
 */
export async function sweepExpiredOffers(): Promise<number> {
  const stale = await query<{ id: string }>(
    `SELECT id FROM job_dispatches
     WHERE status = 'offered' AND expires_at < now()
     LIMIT 100`,
  );
  for (const offer of stale) {
    await expireOffer(offer.id).catch((err) =>
      logger.error({ err, dispatch_id: offer.id }, "sweep could not expire offer"),
    );
  }
  if (stale.length > 0) {
    logger.warn(
      { evt: "dispatch.swept", count: stale.length },
      "expired offers picked up by the sweeper rather than their timer",
    );
  }
  return stale.length;
}

/** Moves a job to 'expired' and tells the customer. */
async function expireJob(jobId: string, reason: string): Promise<void> {
  const job = await transitionJobStatus(jobId, "expired", { kind: "system" }, {
    patch: { cancelled_reason: reason },
    note: reason,
  }).catch((err) => {
    // Already terminal (client cancelled while we were ranking) — fine.
    logger.debug({ err, job_id: jobId }, "could not expire job");
    return null;
  });

  if (job) {
    await enqueueNotification({
      profileId: job.client_id,
      event: "job_matched",
      jobId,
      title: "No professional available",
      body: "We couldn't find an available professional for your job. Please try again or widen your area.",
      data: { job_id: jobId, kind: "job_expired" },
    }).catch(() => {});
  }
}

/** profiles.id for a worker, needed to address notifications. */
async function profileIdForWorker(workerId: string): Promise<string> {
  const row = await queryOne<{ auth_id: string | null }>(
    `SELECT auth_id FROM workers WHERE id = $1`,
    [workerId],
  );
  if (!row?.auth_id) {
    throw new ApiError(500, `Worker ${workerId} has no linked auth profile`);
  }
  return row.auth_id;
}

/** Offer history for a job — the audit trail behind who got asked and when. */
export async function listDispatches(jobId: string) {
  return query(
    `SELECT d.id, d.worker_id, w.name AS worker_name, d.rank, d.score,
            d.score_breakdown, d.status, d.offered_at, d.expires_at,
            d.responded_at, d.decline_reason
     FROM job_dispatches d
     JOIN workers w ON w.id = d.worker_id
     WHERE d.job_id = $1
     ORDER BY d.offered_at`,
    [jobId],
  );
}

/** The worker's currently open offers. */
export async function listOpenOffersForWorker(workerId: string) {
  return query(
    `SELECT d.id AS dispatch_id, d.job_id, d.score, d.offered_at, d.expires_at,
            j.category, j.issue, j.latitude, j.longitude, j.address,
            j.estimated_min, j.estimated_max, j.scheduled_time
     FROM job_dispatches d
     JOIN jobs j ON j.id = d.job_id
     WHERE d.worker_id = $1 AND d.status = 'offered' AND d.expires_at > now()
     ORDER BY d.offered_at DESC`,
    [workerId],
  );
}
