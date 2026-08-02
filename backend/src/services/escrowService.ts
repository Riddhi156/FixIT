import { query, queryOne, withTransaction } from "../db/pool";
import { env } from "../config/env";
import { ApiError } from "../middleware/errorHandler";
import { logger } from "../observability/logger";
import { cancelEscrowRelease, enqueueEscrowRelease, enqueueNotification } from "../queues";
import { notifyPaymentReleased } from "./paymentService";

// ─── Escrow and Price-Lock ──────────────────────────────────────────────────
//
// Money captured for a job is held, not paid out. It is released when either:
//
//   * the customer explicitly confirms the work (immediate), or
//   * ESCROW_HOLD_HOURS (default 24) pass after completion with no dispute.
//
// A dispute — raised by the customer, or opened automatically by the Price-Lock
// check — blocks release until it is resolved.

export interface PriceLockResult {
  withinLock: boolean;
  finalAmount: number;
  estimatedMax: number | null;
  allowedMax: number | null;
  marginPct: number;
  overageAmount: number;
  overagePct: number;
  disputeId: string | null;
}

/**
 * Records the worker's final amount and enforces Price-Lock.
 *
 * The customer agreed to a ceiling (`estimated_max`). A final amount above that
 * ceiling plus PRICE_LOCK_MARGIN_PCT auto-opens a dispute and blocks escrow
 * release, instead of quietly charging the higher figure.
 *
 * The overage is still recorded: the point is to force a human decision, not to
 * silently clamp the number and hide that a worker tried to charge more.
 */
export async function setFinalAmount(
  jobId: string,
  workerId: string,
  finalAmount: number,
): Promise<PriceLockResult> {
  return withTransaction(async (client) => {
    const job = (
      await client.query<{
        id: string;
        client_id: string;
        worker_id: string | null;
        status: string;
        estimated_max: string | null;
      }>(
        `SELECT id, client_id, worker_id, status, estimated_max
         FROM jobs WHERE id = $1 FOR UPDATE`,
        [jobId],
      )
    ).rows[0];

    if (!job) throw new ApiError(404, "Job not found");
    if (job.worker_id !== workerId) {
      throw new ApiError(403, "This job is not assigned to you");
    }
    if (job.status !== "in_progress" && job.status !== "arrived") {
      throw new ApiError(
        409,
        `A final amount can only be set while the job is in progress; this one is "${job.status}".`,
      );
    }

    const estimatedMax =
      job.estimated_max === null ? null : Number(job.estimated_max);
    const marginPct = env.priceLockMarginPct;

    // With no agreed ceiling there is nothing to lock against; record and move
    // on rather than inventing a limit.
    if (estimatedMax === null) {
      await client.query(
        `UPDATE jobs SET final_amount = $2, price_lock_ok = true, updated_at = now()
         WHERE id = $1`,
        [jobId, finalAmount],
      );
      return {
        withinLock: true,
        finalAmount,
        estimatedMax: null,
        allowedMax: null,
        marginPct,
        overageAmount: 0,
        overagePct: 0,
        disputeId: null,
      };
    }

    const allowedMax = round2(estimatedMax * (1 + marginPct / 100));
    const withinLock = finalAmount <= allowedMax;
    const overageAmount = withinLock ? 0 : round2(finalAmount - estimatedMax);
    const overagePct = withinLock
      ? 0
      : round2(((finalAmount - estimatedMax) / estimatedMax) * 100);

    await client.query(
      `UPDATE jobs SET final_amount = $2, price_lock_ok = $3, updated_at = now()
       WHERE id = $1`,
      [jobId, finalAmount, withinLock],
    );

    let disputeId: string | null = null;
    if (!withinLock) {
      // raised_by is NULL: the platform opened this, not the customer.
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO disputes (job_id, raised_by, reason_code, reason, amount_claimed)
         VALUES ($1, NULL, 'price_lock', $2, $3)
         ON CONFLICT (job_id) WHERE status IN ('open','under_review') DO NOTHING
         RETURNING id`,
        [
          jobId,
          `Final amount Rs ${finalAmount.toFixed(2)} exceeds the agreed maximum of ` +
            `Rs ${estimatedMax.toFixed(2)} by ${overagePct.toFixed(1)}% ` +
            `(the allowed margin is ${marginPct}%, i.e. up to Rs ${allowedMax.toFixed(2)}).`,
          overageAmount,
        ],
      );
      disputeId = inserted.rows[0]?.id ?? null;

      logger.warn(
        {
          evt: "pricelock.breached",
          job_id: jobId,
          worker_id: workerId,
          final_amount: finalAmount,
          estimated_max: estimatedMax,
          allowed_max: allowedMax,
          overage_pct: overagePct,
          dispute_id: disputeId,
        },
        "Price-Lock breached — dispute opened, escrow release blocked",
      );

      await enqueueNotification({
        profileId: job.client_id,
        event: "dispute_raised",
        jobId,
        title: "Price check on your job",
        body:
          `The final amount (Rs ${finalAmount.toFixed(2)}) is above the quoted maximum ` +
          `(Rs ${estimatedMax.toFixed(2)}). We've paused payment for review.`,
        data: { job_id: jobId, kind: "price_lock_dispute" },
      }).catch(() => {});
    } else {
      logger.info(
        {
          evt: "pricelock.ok",
          job_id: jobId,
          final_amount: finalAmount,
          estimated_max: estimatedMax,
        },
        "final amount within Price-Lock",
      );
    }

    return {
      withinLock,
      finalAmount,
      estimatedMax,
      allowedMax,
      marginPct,
      overageAmount,
      overagePct,
      disputeId,
    };
  });
}

export interface ReleaseResult {
  released: boolean;
  jobId: string;
  amount: number | null;
  reason: string;
}

/**
 * Releases escrow for a job.
 *
 * Refuses when the job isn't completed, when a dispute is open, or when there is
 * nothing held. Idempotent: a second call reports `released: false` with a
 * reason rather than paying twice, which matters because both the delayed task
 * and the 5-minute sweeper can target the same job.
 */
export async function releaseEscrow(
  jobId: string,
  trigger: "client_confirmed" | "auto_hold_elapsed" | "admin",
): Promise<ReleaseResult> {
  const result = await withTransaction(async (client) => {
    const job = (
      await client.query<{
        id: string;
        status: string;
        worker_id: string | null;
        escrow_state: string;
        final_amount: string | null;
        estimated_max: string | null;
        price_lock_ok: boolean | null;
      }>(
        `SELECT id, status, worker_id, escrow_state, final_amount, estimated_max, price_lock_ok
         FROM jobs WHERE id = $1 FOR UPDATE`,
        [jobId],
      )
    ).rows[0];

    if (!job) throw new ApiError(404, "Job not found");

    if (job.escrow_state === "released") {
      return { released: false, jobId, amount: null, reason: "Escrow was already released." };
    }
    if (job.escrow_state !== "held") {
      return {
        released: false,
        jobId,
        amount: null,
        reason: `Nothing to release: escrow state is "${job.escrow_state}".`,
      };
    }
    if (job.status !== "completed") {
      return {
        released: false,
        jobId,
        amount: null,
        reason: `Job is "${job.status}", not completed.`,
      };
    }

    const openDispute = (
      await client.query<{ id: string; reason_code: string }>(
        `SELECT id, reason_code FROM disputes
         WHERE job_id = $1 AND status IN ('open','under_review')
         LIMIT 1`,
        [jobId],
      )
    ).rows[0];

    if (openDispute) {
      return {
        released: false,
        jobId,
        amount: null,
        reason: `Blocked by open dispute ${openDispute.id} (${openDispute.reason_code}).`,
      };
    }

    // Pay the final amount if one was recorded, else the agreed ceiling.
    const amount = Number(job.final_amount ?? job.estimated_max ?? 0);
    if (amount <= 0) {
      return {
        released: false,
        jobId,
        amount: null,
        reason: "No amount recorded for this job.",
      };
    }

    await client.query(
      `UPDATE jobs SET escrow_state = 'released', escrow_released_at = now(), updated_at = now()
       WHERE id = $1`,
      [jobId],
    );
    await client.query(
      `UPDATE payments SET status = 'released' WHERE job_id = $1 AND status = 'captured'`,
      [jobId],
    );
    // Unique on job_id, so a concurrent second release can't double-enter.
    await client.query(
      `INSERT INTO payouts (job_id, worker_id, amount, trigger)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (job_id) DO NOTHING`,
      [jobId, job.worker_id, amount, trigger],
    );

    return {
      released: true,
      jobId,
      amount,
      reason: `Released on ${trigger}.`,
      workerId: job.worker_id,
    };
  });

  if (result.released) {
    await cancelEscrowRelease(jobId).catch(() => {});

    const workerProfileId = (result as { workerId?: string | null }).workerId
      ? (
          await queryOne<{ auth_id: string | null }>(
            `SELECT auth_id FROM workers WHERE id = $1`,
            [(result as { workerId: string }).workerId],
          )
        )?.auth_id ?? null
      : null;

    await notifyPaymentReleased(jobId, workerProfileId, result.amount ?? 0);

    logger.info(
      { evt: "escrow.released", job_id: jobId, amount: result.amount, trigger },
      "escrow released",
    );
  } else {
    logger.info(
      { evt: "escrow.release_skipped", job_id: jobId, trigger, reason: result.reason },
      "escrow release skipped",
    );
  }

  return {
    released: result.released,
    jobId: result.jobId,
    amount: result.amount,
    reason: result.reason,
  };
}

/**
 * Customer confirms the work is done → release now, skipping the hold window.
 */
export async function confirmAndRelease(
  jobId: string,
  clientProfileId: string,
): Promise<ReleaseResult> {
  const job = await queryOne<{ client_id: string }>(
    `SELECT client_id FROM jobs WHERE id = $1`,
    [jobId],
  );
  if (!job) throw new ApiError(404, "Job not found");
  if (job.client_id !== clientProfileId) throw new ApiError(403, "Not your job");

  return releaseEscrow(jobId, "client_confirmed");
}

/**
 * Safety net for releases whose delayed task was lost. Picks up held escrow that
 * is past its release time.
 */
export async function sweepDueEscrow(): Promise<number> {
  const due = await query<{ id: string }>(
    `SELECT id FROM jobs
     WHERE escrow_state = 'held'
       AND status = 'completed'
       AND escrow_release_at IS NOT NULL
       AND escrow_release_at < now()
     LIMIT 100`,
  );

  for (const job of due) {
    await releaseEscrow(job.id, "auto_hold_elapsed").catch((err) =>
      logger.error({ err, job_id: job.id }, "sweep could not release escrow"),
    );
  }
  if (due.length > 0) {
    logger.warn(
      { evt: "escrow.swept", count: due.length },
      "escrow releases picked up by the sweeper rather than their timer",
    );
  }
  return due.length;
}

// ─── Disputes ───────────────────────────────────────────────────────────────

export async function raiseDispute(input: {
  jobId: string;
  raisedBy: string;
  reasonCode: string;
  reason?: string;
  amountClaimed?: number;
}): Promise<{ id: string }> {
  const job = await queryOne<{
    client_id: string;
    worker_id: string | null;
    status: string;
  }>(`SELECT client_id, worker_id, status FROM jobs WHERE id = $1`, [
    input.jobId,
  ]);
  if (!job) throw new ApiError(404, "Job not found");

  const rows = await query<{ id: string }>(
    `INSERT INTO disputes (job_id, raised_by, reason_code, reason, amount_claimed)
     VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (job_id) WHERE status IN ('open','under_review') DO NOTHING
     RETURNING id`,
    [
      input.jobId,
      input.raisedBy,
      input.reasonCode,
      input.reason ?? null,
      input.amountClaimed ?? null,
    ],
  );

  if (rows.length === 0) {
    throw new ApiError(409, "This job already has an open dispute");
  }

  // Hold the money until this is settled.
  await cancelEscrowRelease(input.jobId).catch(() => {});

  await enqueueNotification({
    profileId: job.client_id,
    event: "dispute_raised",
    jobId: input.jobId,
    title: "Dispute opened",
    body: "We've paused the payment on this job while we review it.",
    data: { job_id: input.jobId, kind: "dispute_raised" },
  }).catch(() => {});

  logger.info(
    {
      evt: "dispute.raised",
      job_id: input.jobId,
      dispute_id: rows[0].id,
      reason_code: input.reasonCode,
    },
    "dispute raised — escrow release blocked",
  );

  return rows[0];
}

/**
 * Admin resolves a dispute. Resolving in the worker's favour re-arms the release
 * (immediately, since the hold window has usually long since passed).
 */
export async function resolveDispute(
  disputeId: string,
  outcome: "resolved" | "rejected",
  resolution: string,
): Promise<{ jobId: string; releaseRearmed: boolean }> {
  const rows = await query<{ job_id: string }>(
    `UPDATE disputes
     SET status = $2, resolution = $3, resolved_at = now()
     WHERE id = $1 AND status IN ('open','under_review')
     RETURNING job_id`,
    [disputeId, outcome, resolution],
  );
  if (rows.length === 0) {
    throw new ApiError(404, "No open dispute with that id");
  }
  const jobId = rows[0].job_id;

  const stillBlocked = await queryOne(
    `SELECT 1 FROM disputes WHERE job_id = $1 AND status IN ('open','under_review')`,
    [jobId],
  );
  if (stillBlocked) return { jobId, releaseRearmed: false };

  await enqueueEscrowRelease({ jobId, trigger: "admin" }, 0);
  logger.info(
    { evt: "dispute.resolved", dispute_id: disputeId, job_id: jobId, outcome },
    "dispute resolved — escrow release re-armed",
  );
  return { jobId, releaseRearmed: true };
}

export async function listDisputesForJob(jobId: string) {
  return query(
    `SELECT id, raised_by, reason_code, reason, status, amount_claimed,
            resolution, resolved_at, created_at
     FROM disputes WHERE job_id = $1 ORDER BY created_at DESC`,
    [jobId],
  );
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
