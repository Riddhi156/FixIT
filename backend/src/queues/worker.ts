import { Worker, type Job } from "bullmq";
import { createQueueConnection, closeQueueConnections } from "./connection";
import {
  QUEUE_NAMES,
  registerRepeatableJobs,
  type AcceptanceTimeoutData,
  type DispatchJobData,
  type EscrowReleaseData,
  type FairnessRecalcData,
  type NotificationData,
} from ".";
import { pool } from "../db/pool";
import { closeRedis } from "../lib/redis";
import { logger } from "../observability/logger";
import { captureBackgroundError, flushSentry, initSentry } from "../observability/sentry";
import { dispatchJob, expireOffer, sweepExpiredOffers } from "../services/dispatchService";
import { releaseEscrow, sweepDueEscrow } from "../services/escrowService";
import {
  recalculateStaleFairness,
  recalculateWorkerFairness,
} from "../services/fairnessService";
import { sendNotification } from "../services/notificationService";
import { query } from "../db/pool";

// ─── Background worker process ──────────────────────────────────────────────
//
// Run this alongside the API:
//
//   npm run worker          (development, with reload)
//   npm run worker:prod     (compiled)
//
// The API process only enqueues. If this process isn't running, HTTP keeps
// working but nothing escalates, no escrow releases and no push goes out — so it
// is a required part of the deployment, not an optional extra. See README.

// Concurrency is per queue. Dispatch is the latency-sensitive one; notifications
// are I/O-bound and can run wider.
const CONCURRENCY = {
  dispatch: 5,
  escrow: 3,
  fairness: 3,
  notifications: 10,
  maintenance: 1,
} as const;

const workers: Worker[] = [];

function makeWorker<T>(
  name: string,
  concurrency: number,
  handler: (job: Job<T>) => Promise<unknown>,
): Worker {
  const worker = new Worker<T>(name, handler, {
    connection: createQueueConnection(),
    concurrency,
  });

  worker.on("completed", (job) => {
    logger.debug({ queue: name, job_name: job.name, job_id: job.id }, "task completed");
  });

  worker.on("failed", (job, err) => {
    const willRetry = (job?.attemptsMade ?? 0) < (job?.opts.attempts ?? 1);
    logger[willRetry ? "warn" : "error"](
      {
        queue: name,
        job_name: job?.name,
        job_id: job?.id,
        attempt: job?.attemptsMade,
        max_attempts: job?.opts.attempts,
        err: err.message,
      },
      willRetry ? "task failed, will retry" : "task failed permanently",
    );
    // Only page on final failure; retries are normal operation.
    if (!willRetry) {
      captureBackgroundError(err, {
        queue: name,
        job_name: job?.name,
        job_id: job?.id,
        data: job?.data,
      });
    }
  });

  worker.on("error", (err) => {
    logger.error({ queue: name, err: err.message }, "worker error");
  });

  workers.push(worker);
  return worker;
}

// ─── Dispatch queue: matching + escalation ──────────────────────────────────

makeWorker<DispatchJobData | AcceptanceTimeoutData>(
  QUEUE_NAMES.dispatch,
  CONCURRENCY.dispatch,
  async (job) => {
    if (job.name === "acceptance-timeout") {
      const data = job.data as AcceptanceTimeoutData;
      // No-op when the worker already accepted or declined.
      return await expireOffer(data.dispatchId);
    }

    const data = job.data as DispatchJobData;
    return await dispatchJob(data.jobId, data.trigger);
  },
);

// ─── Escrow queue ───────────────────────────────────────────────────────────

makeWorker<EscrowReleaseData>(
  QUEUE_NAMES.escrow,
  CONCURRENCY.escrow,
  async (job) => releaseEscrow(job.data.jobId, job.data.trigger),
);

// ─── Fairness queue ─────────────────────────────────────────────────────────

makeWorker<FairnessRecalcData>(
  QUEUE_NAMES.fairness,
  CONCURRENCY.fairness,
  async (job) => {
    if (job.data.all) {
      const count = await recalculateStaleFairness();
      return { recalculated: count };
    }
    if (!job.data.workerId) return { recalculated: 0 };
    const score = await recalculateWorkerFairness(job.data.workerId);
    return { worker_id: job.data.workerId, fairness_score: score };
  },
);

// ─── Notifications queue ────────────────────────────────────────────────────

makeWorker<NotificationData>(
  QUEUE_NAMES.notifications,
  CONCURRENCY.notifications,
  async (job) => sendNotification(job.data),
);

// ─── Maintenance queue: repeatable safety nets ──────────────────────────────

makeWorker(QUEUE_NAMES.maintenance, CONCURRENCY.maintenance, async (job) => {
  switch (job.name) {
    case "sweep-expired-offers":
      return { expired: await sweepExpiredOffers() };

    case "sweep-due-escrow":
      return { released: await sweepDueEscrow() };

    case "sweep-stale-fairness":
      return { recalculated: await recalculateStaleFairness() };

    case "prune-worker-locations": {
      // Location pings are only useful while a job is live. Keep 7 days for
      // dispute evidence, then drop them.
      const deleted = await query<{ count: string }>(
        `WITH removed AS (
           DELETE FROM worker_locations
           WHERE recorded_at < now() - interval '7 days'
           RETURNING 1
         )
         SELECT COUNT(*)::text AS count FROM removed`,
      );
      return { pruned: Number(deleted[0]?.count ?? 0) };
    }

    default:
      logger.warn({ job_name: job.name }, "unknown maintenance task");
      return { skipped: true };
  }
});

// ─── Boot ───────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  initSentry();
  await registerRepeatableJobs();
  logger.info(
    { queues: Object.values(QUEUE_NAMES), concurrency: CONCURRENCY },
    "FixIt background worker started",
  );
}

let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "worker shutting down");

  const forced = setTimeout(() => {
    logger.error("worker shutdown timed out after 20s — forcing exit");
    process.exit(1);
  }, 20_000);
  forced.unref();

  // close() waits for in-flight tasks, so a dispatch mid-flight isn't abandoned.
  await Promise.all(workers.map((w) => w.close().catch(() => {})));
  await closeQueueConnections().catch(() => {});
  await closeRedis().catch(() => {});
  await pool.end().catch(() => {});
  await flushSentry();

  clearTimeout(forced);
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

main().catch((err) => {
  logger.error({ err }, "worker failed to start");
  process.exit(1);
});
