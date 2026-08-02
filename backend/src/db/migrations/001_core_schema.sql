-- FixIt database schema. Idempotent: safe to run repeatedly.
-- Applied by `npm run db:migrate` (apps/api/src/db/migrate.ts).

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()

-- --- Enums ------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE worker_tier         AS ENUM ('skilled', 'unskilled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE verification_status AS ENUM ('pending', 'verified', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE severity_level      AS ENUM ('low', 'medium', 'high');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE bid_status          AS ENUM ('pending', 'accepted', 'rejected', 'withdrawn');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE booking_status      AS ENUM ('assigned', 'en_route', 'arrived', 'in_progress', 'completed', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE payment_status      AS ENUM ('created', 'paid', 'failed', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- --- Users ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- --- Addresses --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS addresses (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  latitude      DOUBLE PRECISION NOT NULL,
  longitude     DOUBLE PRECISION NOT NULL,
  full_address  TEXT NOT NULL,
  is_default    BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_addresses_user ON addresses(user_id);

-- --- Workers ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS workers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone               TEXT NOT NULL UNIQUE,
  name                TEXT NOT NULL,
  password_hash       TEXT NOT NULL,
  tier                worker_tier NOT NULL DEFAULT 'unskilled',
  category            TEXT NOT NULL,
  experience_years    INTEGER NOT NULL DEFAULT 0,
  rating              NUMERIC(3,2) NOT NULL DEFAULT 0,
  rating_count        INTEGER NOT NULL DEFAULT 0,
  verification_status verification_status NOT NULL DEFAULT 'pending',
  available           BOOLEAN NOT NULL DEFAULT true,
  latitude            DOUBLE PRECISION,
  longitude           DOUBLE PRECISION,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_workers_category ON workers(category);
CREATE INDEX IF NOT EXISTS idx_workers_geo      ON workers(latitude, longitude);

-- --- Diagnoses --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS diagnoses (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category        TEXT NOT NULL,
  image_url       TEXT,
  issue           TEXT,
  severity        severity_level,
  confidence      INTEGER,             -- 0..100
  parts_cost_min  NUMERIC(10,2),
  parts_cost_max  NUMERIC(10,2),
  labour_cost_min NUMERIC(10,2),
  labour_cost_max NUMERIC(10,2),
  safety_warning  TEXT,
  latitude        DOUBLE PRECISION,   -- job location (copied from user address)
  longitude       DOUBLE PRECISION,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_diagnoses_user     ON diagnoses(user_id);
CREATE INDEX IF NOT EXISTS idx_diagnoses_category ON diagnoses(category);

-- Backfill the geo columns on databases created before this migration.
ALTER TABLE diagnoses ADD COLUMN IF NOT EXISTS latitude  DOUBLE PRECISION;
ALTER TABLE diagnoses ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;

-- --- Bids -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bids (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  diagnosis_id  UUID NOT NULL REFERENCES diagnoses(id) ON DELETE CASCADE,
  worker_id     UUID NOT NULL REFERENCES workers(id)   ON DELETE CASCADE,
  parts_price   NUMERIC(10,2) NOT NULL,
  labour_price  NUMERIC(10,2) NOT NULL,
  total_price   NUMERIC(10,2) GENERATED ALWAYS AS (parts_price + labour_price) STORED,
  status        bid_status NOT NULL DEFAULT 'pending',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (diagnosis_id, worker_id)     -- one bid per worker per job
);
CREATE INDEX IF NOT EXISTS idx_bids_diagnosis ON bids(diagnosis_id);
CREATE INDEX IF NOT EXISTS idx_bids_worker    ON bids(worker_id);

-- --- Bookings ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS bookings (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  worker_id       UUID NOT NULL REFERENCES workers(id)  ON DELETE CASCADE,
  bid_id          UUID NOT NULL REFERENCES bids(id)     ON DELETE RESTRICT,
  status          booking_status NOT NULL DEFAULT 'assigned',
  scheduled_time  TIMESTAMPTZ,
  worker_latitude  DOUBLE PRECISION,   -- last known live location
  worker_longitude DOUBLE PRECISION,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_bookings_user   ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_worker ON bookings(worker_id);

-- --- Payments ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id      UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  amount          NUMERIC(10,2) NOT NULL,
  status          payment_status NOT NULL DEFAULT 'created',
  payment_method  TEXT,
  transaction_id  TEXT,                -- Razorpay order/payment id
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_payments_booking ON payments(booking_id);

-- --- Reviews ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id    UUID NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  review_text   TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
