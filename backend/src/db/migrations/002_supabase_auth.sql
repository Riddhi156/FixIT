-- ─── Phase 1: Supabase Auth as the single source of identity ───────────────
--
-- Identity model after this migration:
--
--   Supabase auth.users.id (the JWT `sub` claim)
--        │
--        └──> profiles.id          ← authoritative app role lives here
--                 │
--                 ├──> users.auth_id     (one row per client)
--                 └──> workers.auth_id   (one row per worker)
--
-- Nothing in the API accepts a client_id / worker_id from a request body any
-- more; every id is resolved from the verified token through this mapping.
--
-- Passwords are now owned by Supabase (GoTrue), so the legacy bcrypt columns
-- become nullable rather than being dropped — existing rows keep their hash
-- until they are linked to a Supabase user, and no data is destroyed.

DO $$ BEGIN
  CREATE TYPE app_role AS ENUM ('client', 'worker', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS profiles (
  -- Equals Supabase auth.users.id. Not a FK: on a self-hosted / non-Supabase
  -- Postgres the auth schema may not exist, and on Supabase the auth schema
  -- is managed separately. Integrity is enforced by only ever inserting an
  -- id that came out of a cryptographically verified JWT.
  id          UUID PRIMARY KEY,
  role        app_role NOT NULL DEFAULT 'client',
  email       TEXT,
  phone       TEXT,
  full_name   TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_profiles_role  ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- Link the existing domain tables to the Supabase identity.
ALTER TABLE users   ADD COLUMN IF NOT EXISTS auth_id UUID;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS auth_id UUID;

DO $$ BEGIN
  ALTER TABLE users ADD CONSTRAINT users_auth_id_fkey
    FOREIGN KEY (auth_id) REFERENCES profiles(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE workers ADD CONSTRAINT workers_auth_id_fkey
    FOREIGN KEY (auth_id) REFERENCES profiles(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_auth_id   ON users(auth_id)   WHERE auth_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_workers_auth_id ON workers(auth_id) WHERE auth_id IS NOT NULL;

-- Supabase owns credentials now.
ALTER TABLE users   ALTER COLUMN password_hash DROP NOT NULL;
ALTER TABLE workers ALTER COLUMN password_hash DROP NOT NULL;

-- Phone was the login key under the old bcrypt auth, so it was NOT NULL
-- UNIQUE. Supabase users may sign up with email only, so a locally created
-- profile row can legitimately have no phone yet.
ALTER TABLE users   ALTER COLUMN phone DROP NOT NULL;
ALTER TABLE workers ALTER COLUMN phone DROP NOT NULL;

-- Keep updated_at honest without every caller having to remember it.
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_profiles_touch ON profiles;
CREATE TRIGGER trg_profiles_touch BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
