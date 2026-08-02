-- --- FixIt-2 compat layer ---------------------------------------------------
-- Backs the /api/* routes consumed by the FixIt-2 frontend (sandbox auth,
-- properties, technician bookings, home/IoT health). Kept in its own
-- fx2_-prefixed tables so it never collides with the core FixIt schema
-- (users/workers/diagnoses/bids/bookings) used by the original /auth,
-- /diagnose, /worker, /bids, /bookings, /payments routes.
-- Idempotent — safe to run any time.

CREATE TABLE IF NOT EXISTS fx2_users (
  id SERIAL PRIMARY KEY,
  uid TEXT UNIQUE,
  email TEXT UNIQUE NOT NULL,
  display_name TEXT,
  photo_url TEXT,
  role TEXT NOT NULL DEFAULT 'user',
  phone TEXT
);

CREATE TABLE IF NOT EXISTS fx2_properties (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  property_type TEXT NOT NULL DEFAULT 'Apartment',
  owner_id INTEGER NOT NULL REFERENCES fx2_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS fx2_technicians (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  skills TEXT NOT NULL,
  experience_years INTEGER NOT NULL DEFAULT 5,
  certifications TEXT,
  rating REAL NOT NULL DEFAULT 4.8,
  reviews_count INTEGER NOT NULL DEFAULT 24,
  hourly_rate INTEGER NOT NULL DEFAULT 450,
  is_verified BOOLEAN NOT NULL DEFAULT TRUE,
  latitude DOUBLE PRECISION NOT NULL DEFAULT 30.4851,
  longitude DOUBLE PRECISION NOT NULL DEFAULT 76.5936,
  status TEXT NOT NULL DEFAULT 'available'
);

CREATE TABLE IF NOT EXISTS fx2_bookings (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES fx2_users(id) ON DELETE CASCADE,
  technician_id INTEGER REFERENCES fx2_technicians(id) ON DELETE SET NULL,
  property_id INTEGER REFERENCES fx2_properties(id) ON DELETE SET NULL,
  category TEXT NOT NULL,
  issue TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  scheduled_time TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  payment_method TEXT NOT NULL DEFAULT 'UPI',
  payment_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS fx2_appliances (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES fx2_properties(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  purchase_date TEXT,
  warranty_expiry TEXT,
  health_score INTEGER NOT NULL DEFAULT 95,
  telemetry_status TEXT NOT NULL DEFAULT 'optimal'
);

CREATE TABLE IF NOT EXISTS fx2_iot_telemetry (
  id SERIAL PRIMARY KEY,
  property_id INTEGER NOT NULL REFERENCES fx2_properties(id) ON DELETE CASCADE,
  device_type TEXT NOT NULL,
  current_value DOUBLE PRECISION NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'normal',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
