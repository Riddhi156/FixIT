import { Queue } from "bullmq";
import { closeQueueConnections, createQueueConnection, defaultJobOptions } from "./connection";
import { env } from "../config/env";
import { logger } from "../observability/logger";

// ─── Queue definitions ──────────────────────────────────────────────────────
//
// Anything that must not block an HTTP response, or must happen at a time in the
// future, is a task here. The API only ever enqueues; the worker process
// (src/queues/worker.ts) consumes. Run both — see README "Running the worker".

export const QUEUE_NAMES = {
  dispatch: "fixit-dispatch",
  escrow: "fixit-escrow",
  fairness: "fixit-fairness",
  notifications: "fixit-notifications",
  maintenance: "fixit-maintenance",
} as const;

// ─── Payload types ──────────────────────────────────────────────────────────

export interface DispatchJobData {
  jobId: string;
  /** Why this dispatch round is running — shows up in logs and job names. */
  trigger: "created" | "declined" | "timeout" | "requeued" | "manual";
}

export interface AcceptanceTimeoutData {
  jobId: string;
  dispatchId: string;
}

export interface EscrowReleaseData {
  jobId: string;
  trigger: "auto_hold_elapsed" | "client_confirmed" | "admin";
}

export interface FairnessRecalcData {
  workerId?: string;
  /** Sweep every stale worker instead of one. */
  all?: boolean;
}

export interface NotificationData {
  profileId: string;
  event: NotificationEvent;
  jobId?: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export type NotificationEvent =
  | "job_matched"
  | "worker_accepted"
  | "worker_en_route"
  | "job_completed"
  | "payment_released"
  | "dispute_raised";

// ─── Lazily created queues ──────────────────────────────────────────────────
// Created on first use so importing this module never opens a Redis connection
// (which matters for tests and for the migration CLI).

const queues = new Map<string, Queue>();

function getQueue(name: string): Queue {
  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue(name, {
      connection: createQueueConnection(),
      defaultJobOptions,
    });
    queue.on("error", (err) => {
      logger.error({ err, queue: name }, "queue error");
    });
    queues.set(name, queue);
  }
  return queue;
}

export const dispatchQueue = () => getQueue(QUEUE_NAMES.dispatch);
export const escrowQueue = () => getQueue(QUEUE_NAMES.escrow);
export const fairnessQueue = () => getQueue(QUEUE_NAMES.fairness);
export const notificationQueue = () => getQueue(QUEUE_NAMES.notifications);
export const maintenanceQueue = () => getQueue(QUEUE_NAMES.maintenance);

// ─── Enqueue helpers ────────────────────────────────────────────────────────

/**
 * Ask the matching engine to (re)dispatch a job.
 *
 * The jobId is the BullMQ job id, so two NOTIFY events for the same job — say a
 * trigger firing twice, or two API instances both listening — collapse into one
 * task instead of double-offering the work.
 */
export async function enqueueDispatch(data: DispatchJobData): Promise<void> {
  await dispatchQueue().add("dispatch-job", data, {
    jobId: `dispatch:${data.jobId}:${data.trigger}:${Date.now()}`,
  });
}

/**
 * Schedule the acceptance-window timeout for an offer. Fires once the window
 * closes; the handler no-ops if the worker already responded.
 */
export async function enqueueAcceptanceTimeout(
  data: AcceptanceTimeoutData,
  delayMs = env.dispatchAcceptanceWindowMinutes * 60_000,
): Promise<void> {
  await dispatchQueue().add("acceptance-timeout", data, {
    delay: delayMs,
    // Keyed on the dispatch, so re-enqueueing the same offer is idempotent.
    jobId: `timeout:${data.dispatchId}`,
  });
}

/** Cancel a pending timeout (the worker answered in time). */
export async function cancelAcceptanceTimeout(dispatchId: string): Promise<void> {
  const existing = await dispatchQueue().getJob(`timeout:${dispatchId}`);
  await existing?.remove().catch(() => {
    // Already ran or already gone — the handler is a no-op either way.
  });
}

/** Schedule (or bring forward) escrow release for a job. */
export async function enqueueEscrowRelease(
  data: EscrowReleaseData,
  delayMs: number,
): Promise<void> {
  await escrowQueue().add("release-escrow", data, {
    delay: Math.max(0, delayMs),
    jobId: `escrow:${data.jobId}`,
  });
}

export async function cancelEscrowRelease(jobId: string): Promise<void> {
  const existing = await escrowQueue().getJob(`escrow:${jobId}`);
  await existing?.remove().catch(() => {});
}

export async function enqueueFairnessRecalc(
  data: FairnessRecalcData,
): Promise<void> {
  await fairnessQueue().add("recalc-fairness", data, {
    jobId: data.workerId ? `fairness:${data.workerId}` : undefined,
    // Coalesce a burst of completions for one worker into a single recompute.
    delay: 1_000,
  });
}

export async function enqueueNotification(
  data: NotificationData,
): Promise<void> {
  await notificationQueue().add(`notify:${data.event}`, data);
}

/**
 * Registers the repeatable safety-net sweeps. Idempotent — BullMQ dedupes
 * repeatable jobs by name + pattern, so calling this on every boot is fine.
 */
export async function registerRepeatableJobs(): Promise<void> {
  const queue = maintenanceQueue();

  // Catches acceptance offers whose delayed timeout task was lost (Redis
  // flushed, worker down when it was due).
  await queue.add(
    "sweep-expired-offers",
    {},
    { repeat: { every: 60_000 }, jobId: "sweep-expired-offers" },
  );

  // Catches escrow releases whose delayed task was lost.
  await queue.add(
    "sweep-due-escrow",
    {},
    { repeat: { every: 5 * 60_000 }, jobId: "sweep-due-escrow" },
  );

  // Rebuilds any fairness cache entry the event path missed.
  await queue.add(
    "sweep-stale-fairness",
    {},
    { repeat: { every: 15 * 60_000 }, jobId: "sweep-stale-fairness" },
  );

  // Location pings are only useful while a job is live.
  await queue.add(
    "prune-worker-locations",
    {},
    { repeat: { every: 60 * 60_000 }, jobId: "prune-worker-locations" },
  );

  logger.info("repeatable maintenance jobs registered");
}

// ─── Health & shutdown ──────────────────────────────────────────────────────

export interface QueueHealth {
  ok: boolean;
  error: string | null;
  depths: Record<string, { waiting: number; active: number; delayed: number; failed: number }>;
}

export async function queueHealth(): Promise<QueueHealth> {
  const depths: QueueHealth["depths"] = {};
  try {
    for (const [key, name] of Object.entries(QUEUE_NAMES)) {
      const q = getQueue(name);
      const counts = await q.getJobCounts("waiting", "active", "delayed", "failed");
      depths[key] = {
        waiting: counts.waiting ?? 0,
        active: counts.active ?? 0,
        delayed: counts.delayed ?? 0,
        failed: counts.failed ?? 0,
      };
    }
    return { ok: true, error: null, depths };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "unknown error",
      depths,
    };
  }
}

export async function closeQueues(): Promise<void> {
  await Promise.all([...queues.values()].map((q) => q.close().catch(() => {})));
  queues.clear();
  await closeQueueConnections();
}
