-- ─── Phase 2: Supabase Realtime, enabled by migration ──────────────────────
--
-- Supabase Realtime broadcasts row changes from tables that are members of the
-- `supabase_realtime` publication. Adding them here — rather than ticking boxes
-- under Database > Replication in the dashboard — means a fresh project is
-- correctly configured by `npm run db:migrate` alone.
--
-- REPLICA IDENTITY FULL is required for UPDATE and DELETE payloads to include
-- the `old_record`; with the default (primary key only) a subscriber receives
-- the new row but cannot tell which columns changed.
--
-- On a plain (non-Supabase) Postgres the publication does not exist. Every
-- statement below is guarded so the migration is a no-op there instead of
-- failing — the tables and RLS policies are still created either way.

ALTER TABLE jobs             REPLICA IDENTITY FULL;
ALTER TABLE worker_locations REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    -- ADD TABLE errors if the table is already a member, so check first.
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'jobs'
    ) THEN
      EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.jobs';
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'worker_locations'
    ) THEN
      EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.worker_locations';
    END IF;

    RAISE NOTICE 'Added jobs + worker_locations to supabase_realtime publication.';
  ELSE
    RAISE NOTICE 'No supabase_realtime publication (not a Supabase database) — skipping. Tables and RLS still applied.';
  END IF;
END $$;

-- ─── Row Level Security ─────────────────────────────────────────────────────
--
-- Realtime enforces RLS against the subscriber's JWT, so these policies are
-- what stop one customer from subscribing to another customer's jobs. They also
-- protect any direct supabase-js query from the browser.
--
-- The API itself connects as the table owner / service role, which bypasses
-- RLS — the API's own authorization lives in the route layer.

ALTER TABLE jobs             ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles         ENABLE ROW LEVEL SECURITY;
ALTER TABLE properties       ENABLE ROW LEVEL SECURITY;
ALTER TABLE appliances       ENABLE ROW LEVEL SECURITY;
ALTER TABLE iot_telemetry    ENABLE ROW LEVEL SECURITY;

-- auth.uid() only exists on Supabase. Provide a shim on plain Postgres so the
-- policy expressions below are valid everywhere (it returns NULL, i.e. denies).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    CREATE SCHEMA auth;
    EXECUTE $fn$
      CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE AS $body$
        SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid
      $body$;
    $fn$;
  END IF;
END $$;

-- Jobs: visible to the owning client and to the assigned worker.
DROP POLICY IF EXISTS jobs_select_own ON jobs;
CREATE POLICY jobs_select_own ON jobs
  FOR SELECT
  USING (
    client_id = auth.uid()
    OR worker_id IN (SELECT id FROM workers WHERE auth_id = auth.uid())
  );

-- Writes never come from the browser; they go through the API's state machine.
DROP POLICY IF EXISTS jobs_no_client_writes ON jobs;
CREATE POLICY jobs_no_client_writes ON jobs
  FOR UPDATE USING (false);

-- Worker locations: readable by the worker themselves, and by the client whose
-- job the worker is currently travelling to. A location ping with no job_id is
-- private to the worker — it would otherwise leak their movements off-shift.
DROP POLICY IF EXISTS worker_locations_select ON worker_locations;
CREATE POLICY worker_locations_select ON worker_locations
  FOR SELECT
  USING (
    worker_id IN (SELECT id FROM workers WHERE auth_id = auth.uid())
    OR (
      job_id IS NOT NULL
      AND job_id IN (SELECT id FROM jobs WHERE client_id = auth.uid())
    )
  );

-- Profiles: a user sees only their own.
DROP POLICY IF EXISTS profiles_select_self ON profiles;
CREATE POLICY profiles_select_self ON profiles
  FOR SELECT USING (id = auth.uid());

DROP POLICY IF EXISTS profiles_update_self ON profiles;
CREATE POLICY profiles_update_self ON profiles
  FOR UPDATE USING (id = auth.uid()) WITH CHECK (id = auth.uid());

-- Home assets: scoped through the owning property.
DROP POLICY IF EXISTS properties_own ON properties;
CREATE POLICY properties_own ON properties
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS appliances_own ON appliances;
CREATE POLICY appliances_own ON appliances
  FOR ALL
  USING (property_id IN (SELECT id FROM properties WHERE owner_id = auth.uid()))
  WITH CHECK (property_id IN (SELECT id FROM properties WHERE owner_id = auth.uid()));

DROP POLICY IF EXISTS iot_telemetry_own ON iot_telemetry;
CREATE POLICY iot_telemetry_own ON iot_telemetry
  FOR ALL
  USING (property_id IN (SELECT id FROM properties WHERE owner_id = auth.uid()))
  WITH CHECK (property_id IN (SELECT id FROM properties WHERE owner_id = auth.uid()));
