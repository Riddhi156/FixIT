import type { PoolClient } from "pg";
import { pool, query, queryOne, withTransaction } from "../db/pool";
import { ApiError } from "../middleware/errorHandler";
import type { Identity } from "./identityService";

// ─── The single job status state machine ─────────────────────────────────────
//
// Every status change in the system goes through transitionJobStatus(). There
// is no other UPDATE of jobs.status anywhere in the codebase, which is what
// makes "pending straight to completed" impossible rather than merely
// discouraged.
//
// Each edge also records who is allowed to walk it. The client cannot mark work
// completed, the worker cannot cancel on the customer's behalf, and only the
// system (matching engine / queue workers) may dispatch or expire a job.

export type JobStatus =
  | "pending"
  | "dispatching"
  | "assigned"
  | "en_route"
  | "arrived"
  | "in_progress"
  | "completed"
  | "cancelled"
  | "expired";

export type Actor =
  | { kind: "client"; profileId: string }
  | { kind: "worker"; workerId: string; profileId: string }
  | { kind: "system" }
  | { kind: "admin"; profileId: string };

type ActorKind = Actor["kind"];

/** from → to → who may perform it. */
const TRANSITIONS: Record<JobStatus, Partial<Record<JobStatus, ActorKind[]>>> = {
  pending: {
    dispatching: ["system", "admin"],
    // A client can call off a job before anyone is engaged.
    cancelled: ["client", "admin"],
    // No candidates at all.
    expired: ["system", "admin"],
  },
  dispatching: {
    // The offered worker accepted.
    assigned: ["system", "admin"],
    // Escalation exhausted the candidate list.
    expired: ["system", "admin"],
    // Re-ranking sends it back around; represented as staying in dispatching,
    // so no edge is needed here.
    cancelled: ["client", "admin"],
  },
  assigned: {
    en_route: ["worker", "admin"],
    cancelled: ["client", "worker", "admin"],
  },
  en_route: {
    arrived: ["worker", "admin"],
    cancelled: ["client", "worker", "admin"],
  },
  arrived: {
    in_progress: ["worker", "admin"],
    cancelled: ["client", "worker", "admin"],
  },
  in_progress: {
    completed: ["worker", "admin"],
    // Once work has started only an admin can void it, so a worker cannot walk
    // off a half-finished job to dodge a bad review.
    cancelled: ["admin"],
  },
  // Terminal.
  completed: {},
  cancelled: {},
  expired: {
    // An admin can put an expired job back in the pool, e.g. after widening
    // the match radius.
    pending: ["admin"],
  },
};

export interface JobRow {
  id: string;
  client_id: string;
  worker_id: string | null;
  property_id: string | null;
  diagnosis_id: string | null;
  category: string;
  issue: string | null;
  status: JobStatus;
  latitude: number | null;
  longitude: number | null;
  address: string | null;
  scheduled_time: string | null;
  estimated_min: string | null;
  estimated_max: string | null;
  final_amount: string | null;
  price_lock_ok: boolean | null;
  escrow_state: "none" | "held" | "released" | "refunded";
  escrow_release_at: string | null;
  escrow_released_at: string | null;
  dispatch_attempts: number;
  matched_at: string | null;
  accepted_at: string | null;
  completed_at: string | null;
  cancelled_reason: string | null;
  created_at: string;
  updated_at: string;
}

/** Human-readable list of the moves available from a status, for error text. */
function allowedFrom(status: JobStatus, actor: ActorKind): JobStatus[] {
  const edges = TRANSITIONS[status] ?? {};
  return (Object.keys(edges) as JobStatus[]).filter((to) =>
    edges[to]!.includes(actor),
  );
}

export class InvalidTransitionError extends ApiError {
  constructor(from: JobStatus, to: JobStatus, actor: ActorKind) {
    const permitted = allowedFrom(from, actor);
    super(
      409,
      permitted.length > 0
        ? `Cannot move a job from "${from}" to "${to}". From "${from}" a ${actor} may move it to: ${permitted.join(", ")}.`
        : `Cannot move a job from "${from}" to "${to}". A ${actor} cannot change a job in state "${from}".`,
    );
  }
}

export interface TransitionOptions {
  /** Extra columns to set atomically with the status change. */
  patch?: Record<string, unknown>;
  note?: string;
  /** Run inside an existing transaction. */
  client?: PoolClient;
}

/**
 * Moves a job to `next`, or throws. Locks the row for the duration so two
 * concurrent requests cannot both see the old status and both apply an update.
 */
export async function transitionJobStatus(
  jobId: string,
  next: JobStatus,
  actor: Actor,
  options: TransitionOptions = {},
): Promise<JobRow> {
  const run = async (client: PoolClient): Promise<JobRow> => {
    const current = (
      await client.query<JobRow>(`SELECT * FROM jobs WHERE id = $1 FOR UPDATE`, [
        jobId,
      ])
    ).rows[0];
    if (!current) throw new ApiError(404, "Job not found");

    // Ownership: an actor may only touch their own job.
    if (actor.kind === "client" && current.client_id !== actor.profileId) {
      throw new ApiError(403, "Not your job");
    }
    if (actor.kind === "worker" && current.worker_id !== actor.workerId) {
      throw new ApiError(403, "This job is not assigned to you");
    }

    const permittedActors = TRANSITIONS[current.status]?.[next];
    if (!permittedActors) {
      throw new InvalidTransitionError(current.status, next, actor.kind);
    }
    if (!permittedActors.includes(actor.kind)) {
      throw new ApiError(
        403,
        `A ${actor.kind} may not move a job from "${current.status}" to "${next}".`,
      );
    }

    // Status-implied timestamps, so callers can't forget them.
    const patch: Record<string, unknown> = { ...options.patch };
    if (next === "assigned") patch.accepted_at = new Date();
    if (next === "completed") patch.completed_at = new Date();

    const sets = ["status = $2"];
    const params: unknown[] = [jobId, next];
    for (const [column, value] of Object.entries(patch)) {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    }

    const updated = (
      await client.query<JobRow>(
        `UPDATE jobs SET ${sets.join(", ")}, updated_at = now()
         WHERE id = $1 RETURNING *`,
        params,
      )
    ).rows[0];

    await client.query(
      `INSERT INTO job_status_events (job_id, from_status, to_status, actor_id, actor_role, note)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        jobId,
        current.status,
        next,
        actor.kind === "system" ? null : actor.profileId,
        actor.kind,
        options.note ?? null,
      ],
    );

    return updated;
  };

  return options.client ? run(options.client) : withTransaction(run);
}

/** Turns a request identity into the actor the state machine expects. */
export function actorFor(identity: Identity): Actor {
  if (identity.role === "admin") {
    return { kind: "admin", profileId: identity.authId };
  }
  if (identity.role === "worker") {
    if (!identity.workerId) {
      throw new ApiError(409, "Worker onboarding is incomplete");
    }
    return {
      kind: "worker",
      workerId: identity.workerId,
      profileId: identity.authId,
    };
  }
  return { kind: "client", profileId: identity.authId };
}

// ─── Reads & creation ───────────────────────────────────────────────────────

export interface CreateJobInput {
  clientId: string;
  category: string;
  issue?: string | null;
  propertyId?: string | null;
  diagnosisId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  address?: string | null;
  scheduledTime?: string | null;
  estimatedMin?: number | null;
  estimatedMax?: number | null;
}

/**
 * Creates a job in `pending`. Nothing here picks a worker: the INSERT fires the
 * dispatch trigger (migration 006), which is what actually starts matching.
 */
export async function createJob(input: CreateJobInput): Promise<JobRow> {
  const rows = await query<JobRow>(
    `INSERT INTO jobs
       (client_id, category, issue, property_id, diagnosis_id,
        latitude, longitude, address, scheduled_time, estimated_min, estimated_max)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [
      input.clientId,
      input.category,
      input.issue ?? null,
      input.propertyId ?? null,
      input.diagnosisId ?? null,
      input.latitude ?? null,
      input.longitude ?? null,
      input.address ?? null,
      input.scheduledTime ?? null,
      input.estimatedMin ?? null,
      input.estimatedMax ?? null,
    ],
  );
  return rows[0];
}

export interface JobDetail extends JobRow {
  worker_name: string | null;
  worker_phone: string | null;
  worker_rating: number | null;
  worker_category: string | null;
  client_name: string | null;
}

const DETAIL_SELECT = `
  SELECT j.*,
         w.name              AS worker_name,
         w.phone             AS worker_phone,
         w.rating::float8    AS worker_rating,
         w.category          AS worker_category,
         p.full_name         AS client_name
  FROM jobs j
  LEFT JOIN workers  w ON w.id = j.worker_id
  LEFT JOIN profiles p ON p.id = j.client_id
`;

export async function getJobById(jobId: string): Promise<JobDetail | null> {
  return queryOne<JobDetail>(`${DETAIL_SELECT} WHERE j.id = $1`, [jobId]);
}

/**
 * Loads a job the caller is allowed to see: the owning client, the assigned
 * worker, or an admin. Anyone else gets a 404 rather than a 403, so job ids
 * can't be probed for existence.
 */
export async function getJobForActor(
  jobId: string,
  identity: Identity,
): Promise<JobDetail> {
  const job = await getJobById(jobId);
  if (!job) throw new ApiError(404, "Job not found");

  const visible =
    identity.role === "admin" ||
    job.client_id === identity.authId ||
    (identity.workerId != null && job.worker_id === identity.workerId);

  if (!visible) throw new ApiError(404, "Job not found");
  return job;
}

export async function listJobsForClient(
  clientId: string,
  limit = 50,
): Promise<JobDetail[]> {
  return query<JobDetail>(
    `${DETAIL_SELECT} WHERE j.client_id = $1 ORDER BY j.created_at DESC LIMIT $2`,
    [clientId, limit],
  );
}

export async function listJobsForWorker(
  workerId: string,
  limit = 50,
): Promise<JobDetail[]> {
  return query<JobDetail>(
    `${DETAIL_SELECT} WHERE j.worker_id = $1 ORDER BY j.created_at DESC LIMIT $2`,
    [workerId, limit],
  );
}

export async function listStatusEvents(jobId: string) {
  return query(
    `SELECT from_status, to_status, actor_role, note, created_at
     FROM job_status_events WHERE job_id = $1 ORDER BY created_at`,
    [jobId],
  );
}

/** Statuses in which a worker is actively travelling to or working on a job. */
export const ACTIVE_JOB_STATUSES: JobStatus[] = [
  "assigned",
  "en_route",
  "arrived",
  "in_progress",
];

/** True when the worker currently has an active job (used by matching). */
export async function workerHasActiveJob(workerId: string): Promise<boolean> {
  const row = await queryOne<{ one: number }>(
    `SELECT 1 AS one FROM jobs
     WHERE worker_id = $1 AND status = ANY($2::job_status[]) LIMIT 1`,
    [workerId, ACTIVE_JOB_STATUSES],
  );
  return row != null;
}

/** Exposed for tests and for documenting the machine in REALTIME.md. */
export function transitionMap() {
  return TRANSITIONS;
}

export { pool as jobPool };
