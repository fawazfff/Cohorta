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
  visibility TEXT NOT NULL DEFAULT 'link' CHECK (visibility IN ('link','invite_only')),
  verification_method TEXT NOT NULL CHECK (verification_method IN ('organizer','peer_vote','evidence')),
  review_period_hours INTEGER NOT NULL DEFAULT 24 CHECK (review_period_hours BETWEEN 1 AND 168),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','locked','review','completed','cancelled','refunded')),
  invite_code TEXT NOT NULL UNIQUE DEFAULT encode(gen_random_bytes(12),'hex'),
  contract_id TEXT,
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
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  commitment_id UUID NOT NULL REFERENCES commitments(id) ON DELETE CASCADE,
  member_id UUID NOT NULL REFERENCES commitment_members(id) ON DELETE CASCADE,
  evidence_url TEXT NOT NULL,
  note TEXT,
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

CREATE INDEX IF NOT EXISTS commitments_status_deadline_idx ON commitments(status, deadline);
CREATE INDEX IF NOT EXISTS commitment_members_commitment_idx ON commitment_members(commitment_id);
CREATE INDEX IF NOT EXISTS evidence_submissions_commitment_idx ON evidence_submissions(commitment_id);
CREATE INDEX IF NOT EXISTS commitment_events_commitment_created_idx ON commitment_events(commitment_id, created_at DESC);
