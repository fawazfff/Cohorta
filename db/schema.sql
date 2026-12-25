CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commitments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  deadline TIMESTAMPTZ NOT NULL,
  deposit_amount NUMERIC(20,7) NOT NULL CHECK (deposit_amount > 0),
  token_contract TEXT NOT NULL,
  network TEXT NOT NULL DEFAULT 'stellar-testnet',
  max_participants INTEGER NOT NULL CHECK (max_participants >= 2),
  min_participants INTEGER NOT NULL DEFAULT 2 CHECK (min_participants >= 2),
  visibility TEXT NOT NULL DEFAULT 'invite_only' CHECK (visibility IN ('public','link','invite_only')),
  verification_method TEXT NOT NULL CHECK (verification_method IN ('organizer','peer_vote','evidence')),
  review_period_hours INTEGER NOT NULL DEFAULT 24 CHECK (review_period_hours BETWEEN 1 AND 168),
  review_period_secs INTEGER NOT NULL DEFAULT 86400 CHECK (review_period_secs BETWEEN 60 AND 604800),
  template TEXT NOT NULL DEFAULT 'custom' CHECK (template IN ('custom','build_in_public','study_logbook','fitness','demo')),
  duration_days INTEGER NOT NULL DEFAULT 7 CHECK (duration_days BETWEEN 1 AND 90),
  grace_days INTEGER NOT NULL DEFAULT 1 CHECK (grace_days BETWEEN 0 AND 14),
  daily_checkins BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','locked','review','completed','cancelled','refunded')),
  invite_code TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(12),'hex'),
  contract_id TEXT,
  contract_deploy_tx_hash TEXT,
  settlement_tx_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commitment_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id UUID NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  role TEXT NOT NULL DEFAULT 'participant' CHECK (role IN ('organizer','participant')),
  deposit_tx_hash TEXT UNIQUE,
  deposit_status TEXT NOT NULL DEFAULT 'pending' CHECK (deposit_status IN ('pending','confirmed','refunded','forfeited')),
  completion_status TEXT NOT NULL DEFAULT 'pending' CHECK (completion_status IN ('pending','submitted','approved','rejected','appealed','completed','failed')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (commitment_id, user_id)
);

CREATE TABLE IF NOT EXISTS evidence_submissions (
  object_key TEXT,
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id UUID NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES commitment_members(id) ON DELETE CASCADE,
  evidence_url TEXT NOT NULL,
  evidence_hash TEXT,
  note TEXT,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending','approved','rejected','appealed')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id)
);

CREATE TABLE IF NOT EXISTS verification_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_id UUID NOT NULL REFERENCES evidence_submissions(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id),
  decision TEXT NOT NULL CHECK (decision IN ('approve','reject')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (submission_id, reviewer_id)
);

CREATE TABLE IF NOT EXISTS payout_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id UUID NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id),
  amount NUMERIC(20,7) NOT NULL CHECK (amount >= 0),
  tx_hash TEXT UNIQUE,
  payout_type TEXT NOT NULL CHECK (payout_type IN ('deposit_return','reward_share','refund')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commitment_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id UUID NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id),
  event_type TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  tx_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wallet_auth_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL,
  nonce TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS wallet_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS commitment_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id UUID NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  invite_code TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(16),'hex'),
  created_by UUID NOT NULL REFERENCES users(id),
  invited_wallet_address TEXT,
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS commitments_status_deadline_idx ON commitments(status, deadline);
CREATE INDEX IF NOT EXISTS commitment_members_commitment_idx ON commitment_members(commitment_id);
CREATE INDEX IF NOT EXISTS evidence_submissions_commitment_idx ON evidence_submissions(commitment_id);
CREATE INDEX IF NOT EXISTS commitment_events_commitment_created_idx ON commitment_events(commitment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wallet_sessions_user_expires_idx ON wallet_sessions(user_id, expires_at);
CREATE INDEX IF NOT EXISTS wallet_auth_challenges_expiry_idx ON wallet_auth_challenges(expires_at);
CREATE INDEX IF NOT EXISTS commitment_invites_commitment_idx ON commitment_invites(commitment_id);

ALTER TABLE evidence_submissions ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS contract_deploy_tx_hash TEXT;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS settlement_tx_hash TEXT;

 
CREATE TABLE IF NOT EXISTS api_rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_rate_limits_updated_at_idx ON api_rate_limits(updated_at);

-- Store the Soroban transaction receipt for each peer vote.
ALTER TABLE verification_reviews ADD COLUMN IF NOT EXISTS tx_hash TEXT UNIQUE;


-- Cohorta v2 migrations. Safe to run repeatedly on an existing Neon database
-- before deploying the v2 app code.
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS review_period_secs INTEGER NOT NULL DEFAULT 86400;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS template TEXT NOT NULL DEFAULT 'custom';
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS duration_days INTEGER NOT NULL DEFAULT 7;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS grace_days INTEGER NOT NULL DEFAULT 1;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS daily_checkins BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE evidence_submissions ADD COLUMN IF NOT EXISTS evidence_hash TEXT;
DO $$
BEGIN
  ALTER TABLE commitments DROP CONSTRAINT IF EXISTS commitments_visibility_check;
  ALTER TABLE commitments ADD CONSTRAINT commitments_visibility_check
    CHECK (visibility IN ('public','link','invite_only'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS daily_checkins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id UUID NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES commitment_members(id) ON DELETE CASCADE,
  checkin_date DATE NOT NULL,
  proof_code TEXT NOT NULL,
  evidence_url TEXT NOT NULL,
  evidence_hash TEXT NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (member_id, checkin_date)
);
CREATE INDEX IF NOT EXISTS daily_checkins_commitment_date_idx
  ON daily_checkins(commitment_id, checkin_date DESC);
-- The same proof cannot be recycled across days or groups.
CREATE UNIQUE INDEX IF NOT EXISTS daily_checkins_evidence_hash_idx
  ON daily_checkins(evidence_hash);
CREATE UNIQUE INDEX IF NOT EXISTS evidence_submissions_evidence_hash_idx
  ON evidence_submissions(evidence_hash) WHERE evidence_hash IS NOT NULL;

-- Cohorta v3 migrations. Idempotent; run once on Neon before/with deploy.
-- App code is fail-soft if these are missing, but notifications and
-- GitHub-proof verification records need them to persist.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE daily_checkins ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'peer_review';
ALTER TABLE daily_checkins ADD COLUMN IF NOT EXISTS verification_detail TEXT;
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  commitment_id UUID REFERENCES commitments(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('checkin_due','evidence_submitted','vote_needed','settlement_ready')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON notifications(user_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS commitments_contract_id_unique ON commitments(contract_id) WHERE contract_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS commitments_contract_deploy_tx_unique ON commitments(contract_deploy_tx_hash) WHERE contract_deploy_tx_hash IS NOT NULL;

-- Email ownership verification. Idempotent; app is fail-soft until run.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verify_token_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verify_expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS users_email_verify_token_idx ON users(email_verify_token_hash) WHERE email_verify_token_hash IS NOT NULL;

-- Additive columns for databases created before these existed in the
-- CREATE TABLE statements above. Idempotent; safe to re-run.
ALTER TABLE evidence_submissions ADD COLUMN IF NOT EXISTS object_key TEXT;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS min_participants INTEGER NOT NULL DEFAULT 2;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS contract_id TEXT;
ALTER TABLE commitments ADD COLUMN IF NOT EXISTS invite_code TEXT DEFAULT encode(gen_random_bytes(12),'hex');
ALTER TABLE commitment_members ADD COLUMN IF NOT EXISTS deposit_tx_hash TEXT;

-- Network scoping: every commitment lives on exactly one network.
-- Existing rows are testnet (seeded demo stays testnet).
ALTER TABLE commitments ALTER COLUMN network SET DEFAULT 'stellar-testnet';
DO $$
BEGIN
  ALTER TABLE commitments DROP CONSTRAINT IF EXISTS commitments_network_check;
  ALTER TABLE commitments ADD CONSTRAINT commitments_network_check
    CHECK (network IN ('stellar-testnet','stellar-mainnet'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
CREATE INDEX IF NOT EXISTS commitments_network_status_idx ON commitments(network, status, deadline);
