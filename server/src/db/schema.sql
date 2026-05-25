CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  daily_goal_minutes INTEGER NOT NULL DEFAULT 25 CHECK (daily_goal_minutes > 0),
  streak INTEGER NOT NULL DEFAULT 0 CHECK (streak >= 0),
  buddy_points INTEGER NOT NULL DEFAULT 250 CHECK (buddy_points >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id TEXT,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes >= 0),
  mode TEXT NOT NULL CHECK (mode IN ('pomodoro', 'custom')),
  completed BOOLEAN NOT NULL DEFAULT false,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS sessions_user_started_at_idx ON sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS sessions_user_ended_at_idx ON sessions(user_id, ended_at DESC);

CREATE TABLE IF NOT EXISTS focus_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('eyes_closed', 'rapid_blink', 'sleep_detected')),
  duration_ms INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  ear_value NUMERIC(5, 3),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS focus_events_user_timestamp_idx ON focus_events(user_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS badges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge_key TEXT NOT NULL,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, badge_key)
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL CHECK (plan_id IN ('pro', 'mentor')),
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly')),
  provider TEXT NOT NULL DEFAULT 'razorpay',
  provider_order_id TEXT NOT NULL UNIQUE,
  provider_payment_id TEXT,
  amount_in_paise INTEGER NOT NULL CHECK (amount_in_paise >= 0),
  buddy_points_redeemed INTEGER NOT NULL DEFAULT 0 CHECK (buddy_points_redeemed >= 0),
  status TEXT NOT NULL CHECK (status IN ('created', 'paid', 'failed', 'demo')) DEFAULT 'created',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS payments_user_created_at_idx ON payments(user_id, created_at DESC);
