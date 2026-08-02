-- ─── The jobs table: one row per real piece of work ────────────────────────
--
-- This replaces the demo fx2_bookings table, whose status was advanced by a
-- timer inside a GET handler and whose payment_status was set to 'paid'
-- whenever the frontend said the amount was non-zero.
--
-- client_id / worker_id are profile ids, so they can only ever be populated
-- from a verified token (client) or by the matching engine (worker).

DO $$ BEGIN
  CREATE TYPE job_status AS ENUM (
    'pending',      -- created, waiting for the matching engine
    'dispatching',  -- offered to a ranked worker, awaiting their response
    'assigned',     -- a worker accepted
    'en_route',
    'arrived',
    'in_progress',
    'completed',
    'cancelled',
    'expired'       -- no candidate accepted within the escalation chain
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE escrow_status AS ENUM (
    'none',      -- nothing captured yet
    'held',      -- funds captured, held pending completion + hold window
    'released',  -- paid out to the worker
    'refunded'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS jobs (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id        UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  worker_id        UUID REFERENCES workers(id) ON DELETE SET NULL,
  property_id      UUID REFERENCES properties(id) ON DELETE SET NULL,
  diagnosis_id     UUID REFERENCES diagnoses(id) ON DELETE SET NULL,

  category         TEXT NOT NULL,
  issue            TEXT,
  status           job_status NOT NULL DEFAULT 'pending',

  -- Where the work happens.
  latitude         DOUBLE PRECISION,
  longitude        DOUBLE PRECISION,
  address          TEXT,
  scheduled_time   TIMESTAMPTZ,

  -- Price-Lock (Phase 4). The estimate is captured at booking time and is what
  -- the final amount is later checked against.
  estimated_min    NUMERIC(10,2),
  estimated_max    NUMERIC(10,2),
  final_amount     NUMERIC(10,2),
  price_lock_ok    BOOLEAN,

  -- Escrow (Phase 4).
  escrow_state     escrow_status NOT NULL DEFAULT 'none',
  escrow_release_at TIMESTAMPTZ,
  escrow_released_at TIMESTAMPTZ,

  -- Dispatch bookkeeping (Phase 3).
  dispatch_attempts INTEGER NOT NULL DEFAULT 0,
  matched_at       TIMESTAMPTZ,
  accepted_at      TIMESTAMPTZ,
  completed_at     TIMESTAMPTZ,
  cancelled_reason TEXT,

  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_jobs_client  ON jobs(client_id);
CREATE INDEX IF NOT EXISTS idx_jobs_worker  ON jobs(worker_id);
CREATE INDEX IF NOT EXISTS idx_jobs_status  ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_category_status ON jobs(category, status);
-- Supports the escrow sweeper: "held jobs whose release time has passed".
CREATE INDEX IF NOT EXISTS idx_jobs_escrow_due
  ON jobs(escrow_release_at)
  WHERE escrow_state = 'held';

DROP TRIGGER IF EXISTS trg_jobs_touch ON jobs;
CREATE TRIGGER trg_jobs_touch BEFORE UPDATE ON jobs
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- An append-only audit of every status change, written by the state machine.
-- Useful for support ("when did the worker actually arrive?") and for proving
-- that no transition bypassed the server.
CREATE TABLE IF NOT EXISTS job_status_events (
  id          BIGSERIAL PRIMARY KEY,
  job_id      UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  from_status job_status,
  to_status   job_status NOT NULL,
  actor_id    UUID,          -- profile id, or NULL for system transitions
  actor_role  TEXT,
  note        TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_job_status_events_job ON job_status_events(job_id, created_at);

-- Reviews now hang off a job. booking_id becomes nullable so the historical
-- bid/booking rows keep their reviews instead of being deleted.
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS job_id UUID REFERENCES jobs(id) ON DELETE CASCADE;
ALTER TABLE reviews ADD COLUMN IF NOT EXISTS comment TEXT;
ALTER TABLE reviews ALTER COLUMN booking_id DROP NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_reviews_job ON reviews(job_id) WHERE job_id IS NOT NULL;

-- One of the two must identify what is being reviewed.
DO $$ BEGIN
  ALTER TABLE reviews ADD CONSTRAINT reviews_target_present
    CHECK (job_id IS NOT NULL OR booking_id IS NOT NULL);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
