-- ─── Phase 6 + 7: push device tokens and KYC verification records ──────────

-- One row per installed app instance. A person can have several (phone,
-- tablet, reinstall), so the token is the key rather than the profile.
CREATE TABLE IF NOT EXISTS device_tokens (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  token       TEXT NOT NULL UNIQUE,
  platform    TEXT NOT NULL CHECK (platform IN ('ios', 'android', 'web')),
  device_name TEXT,
  -- Cleared when FCM reports the token is dead, so we stop paying to send to it.
  disabled_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_device_tokens_profile
  ON device_tokens(profile_id) WHERE disabled_at IS NULL;

-- Delivery log: which notification went to whom, and whether FCM accepted it.
CREATE TABLE IF NOT EXISTS notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id  UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  job_id      UUID REFERENCES jobs(id) ON DELETE SET NULL,
  event       TEXT NOT NULL,
  title       TEXT NOT NULL,
  body        TEXT NOT NULL,
  data        JSONB,
  sent_count  INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  error       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_profile ON notifications(profile_id, created_at DESC);

-- ─── KYC ────────────────────────────────────────────────────────────────────
-- One row per verification attempt. The worker's workers.verification_status is
-- the decision; this table is the audit trail behind it, including the raw
-- provider response.
CREATE TABLE IF NOT EXISTS kyc_verifications (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id      UUID NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  provider       TEXT NOT NULL DEFAULT 'hyperverge',
  -- The provider's id for the session, used to correlate the async callback.
  transaction_id TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'initiated'
                   CHECK (status IN ('initiated','pending','approved','rejected','error','expired')),
  document_type  TEXT,
  -- Provider's own confidence / decision detail.
  result         JSONB,
  failure_reason TEXT,
  initiated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at   TIMESTAMPTZ,
  UNIQUE (provider, transaction_id)
);
CREATE INDEX IF NOT EXISTS idx_kyc_worker ON kyc_verifications(worker_id, initiated_at DESC);

-- Workers created before this migration were auto-verified by the old signup
-- path (it inserted verification_status = 'verified' unconditionally). Leave
-- existing rows alone but record when a decision was last made, so an operator
-- can tell a real KYC pass from a legacy auto-approval.
ALTER TABLE workers ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE workers ADD COLUMN IF NOT EXISTS verification_provider TEXT;
