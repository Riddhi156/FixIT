-- ─── Live worker position ───────────────────────────────────────────────────
--
-- Workers push a position every 5-15s while travelling to a job. One row per
-- ping (append-only) so the client can draw a track rather than a single
-- jumping marker, and so an arrival dispute has evidence behind it.
--
-- Rows are only meaningful while a job is active; a retention sweep is
-- registered in the queue layer (Phase 5) to drop pings for finished jobs.

CREATE TABLE IF NOT EXISTS worker_locations (
  id          BIGSERIAL PRIMARY KEY,
  worker_id   UUID NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  -- Null when the worker is online but not currently travelling to a job.
  job_id      UUID REFERENCES jobs(id) ON DELETE CASCADE,
  latitude    DOUBLE PRECISION NOT NULL CHECK (latitude  BETWEEN -90  AND 90),
  longitude   DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  accuracy_m  DOUBLE PRECISION,
  heading     DOUBLE PRECISION CHECK (heading IS NULL OR heading BETWEEN 0 AND 360),
  speed_kph   DOUBLE PRECISION CHECK (speed_kph IS NULL OR speed_kph >= 0),
  -- Straight-line ETA computed server-side at ingest, so every consumer agrees.
  eta_minutes INTEGER,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The dominant read: "latest ping for this worker on this job".
CREATE INDEX IF NOT EXISTS idx_worker_locations_job_recent
  ON worker_locations(job_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_worker_locations_worker_recent
  ON worker_locations(worker_id, recorded_at DESC);
