-- ─── Phase 1 (cont): promote the demo fx2_* tables to real, owned tables ───
--
-- The old compat layer keyed everything off `fx2_users.email` supplied as a
-- query string (?email=...), which meant any caller could read or delete any
-- other account's properties. Ownership now hangs off profiles.id, which can
-- only come from a verified token.
--
-- fx2_users / fx2_technicians / fx2_bookings are dropped: they held only
-- seeded demo content (the four hardcoded technicians, the
-- 'sandbox@fixit.local' fallback user, and bookings whose status was advanced
-- by a simulated timer). Their real counterparts are profiles, workers, and
-- the jobs table added in migration 004.

CREATE TABLE IF NOT EXISTS properties (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id      UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  address       TEXT NOT NULL,
  property_type TEXT NOT NULL DEFAULT 'Apartment',
  latitude      DOUBLE PRECISION,
  longitude     DOUBLE PRECISION,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_properties_owner ON properties(owner_id);

CREATE TABLE IF NOT EXISTS appliances (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id      UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  category         TEXT NOT NULL,
  purchase_date    DATE,
  warranty_expiry  DATE,
  health_score     INTEGER NOT NULL DEFAULT 95 CHECK (health_score BETWEEN 0 AND 100),
  telemetry_status TEXT NOT NULL DEFAULT 'optimal',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_appliances_property ON appliances(property_id);

-- Real readings pushed by a device/gateway, not fabricated per request.
CREATE TABLE IF NOT EXISTS iot_telemetry (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id   UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  device_type   TEXT NOT NULL,
  current_value DOUBLE PRECISION NOT NULL DEFAULT 0,
  status        TEXT NOT NULL DEFAULT 'normal',
  recorded_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (property_id, device_type)
);
CREATE INDEX IF NOT EXISTS idx_iot_property ON iot_telemetry(property_id);

DROP TABLE IF EXISTS fx2_iot_telemetry;
DROP TABLE IF EXISTS fx2_appliances;
DROP TABLE IF EXISTS fx2_bookings;
DROP TABLE IF EXISTS fx2_properties;
DROP TABLE IF EXISTS fx2_technicians;
DROP TABLE IF EXISTS fx2_users;
