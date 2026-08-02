-- ─── Phase 3: event-driven dispatch ────────────────────────────────────────
--
-- Matching is no longer something a caller asks for. Inserting a pending job
-- fires a trigger that emits a NOTIFY; the API's LISTEN bridge
-- (src/events/jobEvents.ts) turns that into a queued dispatch task. Because the
-- trigger lives in the database, a job created by *any* writer — the API, an
-- admin tool, a SQL console, a future mobile backend — is matched. There is no
-- code path that creates work the engine can miss.

CREATE TABLE IF NOT EXISTS job_dispatches (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  worker_id    UUID NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  -- 1 = top-ranked candidate for this round.
  rank         INTEGER NOT NULL,
  score        NUMERIC(8,4) NOT NULL,
  -- Snapshot of why this worker ranked here, so a ranking decision can be
  -- explained months later even after the worker's rating has moved.
  score_breakdown JSONB,
  status       TEXT NOT NULL DEFAULT 'offered'
                 CHECK (status IN ('offered','accepted','declined','expired','superseded')),
  offered_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at   TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ,
  decline_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_dispatches_job    ON job_dispatches(job_id, offered_at DESC);
CREATE INDEX IF NOT EXISTS idx_dispatches_worker ON job_dispatches(worker_id, status);
-- At most one live offer per job: the escalation chain is strictly sequential.
CREATE UNIQUE INDEX IF NOT EXISTS idx_dispatches_one_open
  ON job_dispatches(job_id) WHERE status = 'offered';
-- Backstop sweeper query: "offers that have run out of time".
CREATE INDEX IF NOT EXISTS idx_dispatches_expiring
  ON job_dispatches(expires_at) WHERE status = 'offered';

-- ─── Cached fairness queue ──────────────────────────────────────────────────
-- Recomputing "how much work has each worker had lately" during every match
-- would mean aggregating the jobs table on the hot path. It is cached here and
-- invalidated by the completion hook (Phase 5) instead.
CREATE TABLE IF NOT EXISTS worker_fairness (
  worker_id        UUID PRIMARY KEY REFERENCES workers(id) ON DELETE CASCADE,
  jobs_7d          INTEGER NOT NULL DEFAULT 0,
  jobs_30d         INTEGER NOT NULL DEFAULT 0,
  earnings_7d      NUMERIC(12,2) NOT NULL DEFAULT 0,
  last_assigned_at TIMESTAMPTZ,
  -- 0..1, higher = more entitled to the next job.
  fairness_score   NUMERIC(6,4) NOT NULL DEFAULT 1,
  computed_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_worker_fairness_stale ON worker_fairness(computed_at);

-- ─── The trigger ────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION notify_job_pending() RETURNS TRIGGER AS $$
DECLARE
  payload TEXT;
BEGIN
  -- Fire for a brand-new pending job, and for a job that returns to pending
  -- (admin re-queue, or an escalation round that found no one and was reset).
  IF NEW.status <> 'pending' THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.status = 'pending' THEN
    RETURN NEW;
  END IF;

  payload := json_build_object(
    'job_id',   NEW.id,
    'category', NEW.category,
    'client_id', NEW.client_id,
    'latitude', NEW.latitude,
    'longitude', NEW.longitude,
    'attempts', NEW.dispatch_attempts,
    'op',       TG_OP
  )::text;

  -- NOTIFY has an 8000-byte payload ceiling; the payload above is far smaller,
  -- and the listener re-reads the job by id anyway rather than trusting it.
  PERFORM pg_notify('job_pending', payload);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_job_pending ON jobs;
CREATE TRIGGER trg_job_pending
  AFTER INSERT OR UPDATE OF status ON jobs
  FOR EACH ROW EXECUTE FUNCTION notify_job_pending();

-- Status changes are broadcast too, so the API can fan out push notifications
-- without every writer having to remember to.
CREATE OR REPLACE FUNCTION notify_job_status_changed() RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;
  PERFORM pg_notify('job_status_changed', json_build_object(
    'job_id',      NEW.id,
    'client_id',   NEW.client_id,
    'worker_id',   NEW.worker_id,
    'from_status', OLD.status,
    'to_status',   NEW.status
  )::text);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_job_status_changed ON jobs;
CREATE TRIGGER trg_job_status_changed
  AFTER UPDATE OF status ON jobs
  FOR EACH ROW EXECUTE FUNCTION notify_job_status_changed();
