import { Client } from "pg";
import { env } from "../config/env";
import { logger } from "../observability/logger";
import { captureBackgroundError } from "../observability/sentry";
import { enqueueDispatch, enqueueNotification, type NotificationEvent } from "../queues";

// ─── Postgres NOTIFY → BullMQ bridge ────────────────────────────────────────
//
// The trigger in migration 007 fires pg_notify('job_pending', ...) whenever a
// job lands in `pending`. This listener turns that into a queued dispatch task.
//
// Why a trigger plus a listener, rather than the API enqueueing directly:
// the trigger fires for *any* writer. A job inserted by an admin script, a
// backfill, or a future service is matched with no extra code. The API's own
// createJob() doesn't enqueue anything — it just inserts.
//
// LISTEN requires a dedicated long-lived connection; it cannot use the pool,
// because a pooled client is handed back after each query and would stop
// listening.

const CHANNELS = ["job_pending", "job_status_changed"] as const;

let client: Client | null = null;
let stopping = false;
let reconnectTimer: NodeJS.Timeout | null = null;
let reconnectAttempts = 0;

interface JobPendingPayload {
  job_id: string;
  category: string;
  client_id: string;
  attempts: number;
  op: "INSERT" | "UPDATE";
}

interface JobStatusChangedPayload {
  job_id: string;
  client_id: string;
  worker_id: string | null;
  from_status: string;
  to_status: string;
}

const needsSsl = /supabase|render|railway|amazonaws|sslmode=require/.test(
  env.databaseUrl,
);

async function connect(): Promise<void> {
  client = new Client({
    connectionString: env.databaseUrl,
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    // Named so it's identifiable in pg_stat_activity.
    application_name: "fixit-api-listener",
  });

  client.on("notification", (msg) => {
    void handleNotification(msg.channel, msg.payload);
  });

  client.on("error", (err) => {
    logger.error({ err }, "listener connection error");
    scheduleReconnect();
  });

  client.on("end", () => {
    if (!stopping) scheduleReconnect();
  });

  await client.connect();
  for (const channel of CHANNELS) {
    await client.query(`LISTEN ${channel}`);
  }

  reconnectAttempts = 0;
  logger.info({ channels: CHANNELS }, "listening for job events");

  // A NOTIFY emitted while we were disconnected is gone for good — Postgres
  // does not queue them for absent listeners. Catch up on anything left behind.
  await recoverMissedJobs();
}

function scheduleReconnect(): void {
  if (stopping || reconnectTimer) return;
  reconnectAttempts += 1;
  const delay = Math.min(30_000, 500 * 2 ** Math.min(reconnectAttempts, 6));

  logger.warn({ attempt: reconnectAttempts, delay_ms: delay }, "reconnecting listener");
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void (async () => {
      try {
        await client?.end().catch(() => {});
      } finally {
        client = null;
      }
      await connect().catch((err) => {
        captureBackgroundError(err, { task: "jobEvents.reconnect" });
        scheduleReconnect();
      });
    })();
  }, delay);
  reconnectTimer.unref();
}

/**
 * Enqueues dispatch for any job sitting in `pending` with no open offer.
 *
 * Covers the window where a NOTIFY was emitted with nobody listening, and the
 * cold-start case where jobs accumulated while the API was down.
 */
async function recoverMissedJobs(): Promise<void> {
  if (!client) return;
  try {
    const { rows } = await client.query<{ id: string }>(
      `SELECT j.id FROM jobs j
       WHERE j.status = 'pending'
         AND NOT EXISTS (
           SELECT 1 FROM job_dispatches d
           WHERE d.job_id = j.id AND d.status = 'offered'
         )
       ORDER BY j.created_at
       LIMIT 200`,
    );
    for (const row of rows) {
      await enqueueDispatch({ jobId: row.id, trigger: "requeued" });
    }
    if (rows.length > 0) {
      logger.warn(
        { evt: "dispatch.recovered", count: rows.length },
        "re-queued pending jobs that had no open offer",
      );
    }
  } catch (err) {
    captureBackgroundError(err, { task: "jobEvents.recoverMissedJobs" });
  }
}

async function handleNotification(
  channel: string,
  payload: string | undefined,
): Promise<void> {
  if (!payload) return;

  try {
    if (channel === "job_pending") {
      const data = JSON.parse(payload) as JobPendingPayload;
      logger.debug({ evt: "notify.job_pending", job_id: data.job_id }, "job pending");
      await enqueueDispatch({
        jobId: data.job_id,
        trigger: data.op === "INSERT" ? "created" : "requeued",
      });
      return;
    }

    if (channel === "job_status_changed") {
      const data = JSON.parse(payload) as JobStatusChangedPayload;
      await notifyStatusChange(data);
      return;
    }
  } catch (err) {
    captureBackgroundError(err, { task: "jobEvents.handle", channel, payload });
  }
}

/** Status changes the customer should be pushed about. */
const STATUS_NOTIFICATIONS: Record<
  string,
  { event: NotificationEvent; title: string; body: string } | undefined
> = {
  en_route: {
    event: "worker_en_route",
    title: "Your professional is on the way",
    body: "Track their live location in the app.",
  },
  arrived: {
    event: "worker_en_route",
    title: "Your professional has arrived",
    body: "They're at your address now.",
  },
  completed: {
    event: "job_completed",
    title: "Job completed",
    body: "Please confirm the work so payment can be released.",
  },
};

async function notifyStatusChange(data: JobStatusChangedPayload): Promise<void> {
  const spec = STATUS_NOTIFICATIONS[data.to_status];
  if (!spec) return;

  await enqueueNotification({
    profileId: data.client_id,
    event: spec.event,
    jobId: data.job_id,
    title: spec.title,
    body: spec.body,
    data: { job_id: data.job_id, status: data.to_status, kind: spec.event },
  });
}

export async function startJobEventListener(): Promise<void> {
  stopping = false;
  try {
    await connect();
  } catch (err) {
    // Don't take the API down over this: HTTP still works, and the reconnect
    // loop plus recoverMissedJobs() will catch up.
    logger.error({ err }, "could not start job event listener — will retry");
    scheduleReconnect();
  }
}

export async function stopJobEventListener(): Promise<void> {
  stopping = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  await client?.end().catch(() => {});
  client = null;
}

/** True when the listener currently holds a live connection. */
export function listenerConnected(): boolean {
  return client !== null;
}
