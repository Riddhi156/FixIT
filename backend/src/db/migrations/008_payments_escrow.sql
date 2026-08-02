-- ─── Phase 4: real payments, escrow and disputes ───────────────────────────
--
-- The old payments table recorded an amount and a status that the browser could
-- set by calling POST /payments/verify. Status is now only ever written by the
-- Razorpay webhook handler, and every webhook Razorpay sends is stored verbatim
-- so a settlement can be reconciled or replayed.

DO $$ BEGIN
  CREATE TYPE dispute_status AS ENUM ('open', 'under_review', 'resolved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- payment_status already exists from migration 001 ('created','paid','failed',
-- 'refunded'); extend it for the states Razorpay actually reports.
DO $$ BEGIN
  ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'authorized';
EXCEPTION WHEN others THEN NULL; END $$;
DO $$ BEGIN
  ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'captured';
EXCEPTION WHEN others THEN NULL; END $$;
DO $$ BEGIN
  ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'released';
EXCEPTION WHEN others THEN NULL; END $$;

ALTER TABLE payments ADD COLUMN IF NOT EXISTS job_id UUID REFERENCES jobs(id) ON DELETE CASCADE;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_order_id   TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS razorpay_payment_id TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'INR';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS amount_paise BIGINT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS captured_at TIMESTAMPTZ;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS failure_reason TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE payments ALTER COLUMN booking_id DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_order
  ON payments(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_payment
  ON payments(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payments_job ON payments(job_id);

DROP TRIGGER IF EXISTS trg_payments_touch ON payments;
CREATE TRIGGER trg_payments_touch BEFORE UPDATE ON payments
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- ─── Webhook event log ──────────────────────────────────────────────────────
-- Every verified webhook is recorded before it is acted on. The unique
-- constraint on the provider event id makes delivery idempotent: Razorpay
-- retries on any non-2xx, and a retry must not release escrow twice.
CREATE TABLE IF NOT EXISTS webhook_events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider      TEXT NOT NULL,
  event_id      TEXT NOT NULL,
  event_type    TEXT NOT NULL,
  signature_ok  BOOLEAN NOT NULL,
  payload       JSONB NOT NULL,
  processed_at  TIMESTAMPTZ,
  process_error TEXT,
  received_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (provider, event_id)
);
CREATE INDEX IF NOT EXISTS idx_webhook_events_unprocessed
  ON webhook_events(received_at) WHERE processed_at IS NULL;

-- ─── Disputes ───────────────────────────────────────────────────────────────
-- A dispute blocks escrow release. Rows are created either by the customer or
-- automatically by the Price-Lock check.
CREATE TABLE IF NOT EXISTS disputes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id       UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  raised_by    UUID REFERENCES profiles(id) ON DELETE SET NULL,
  -- 'price_lock' rows are opened by the server, with no human raiser.
  reason_code  TEXT NOT NULL,
  reason       TEXT,
  status       dispute_status NOT NULL DEFAULT 'open',
  amount_claimed NUMERIC(10,2),
  resolution   TEXT,
  resolved_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_disputes_job ON disputes(job_id);
-- One open dispute per job at a time.
CREATE UNIQUE INDEX IF NOT EXISTS idx_disputes_one_open
  ON disputes(job_id) WHERE status IN ('open', 'under_review');

DROP TRIGGER IF EXISTS trg_disputes_touch ON disputes;
CREATE TRIGGER trg_disputes_touch BEFORE UPDATE ON disputes
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- Payout ledger: what was released to whom, and why.
CREATE TABLE IF NOT EXISTS payouts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id      UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  worker_id   UUID REFERENCES workers(id) ON DELETE SET NULL,
  amount      NUMERIC(10,2) NOT NULL,
  trigger     TEXT NOT NULL CHECK (trigger IN ('client_confirmed', 'auto_hold_elapsed', 'admin')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payouts_job ON payouts(job_id);
