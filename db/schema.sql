CREATE TABLE IF NOT EXISTS teams (
  id SERIAL PRIMARY KEY,
  unstop_id TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  leader_name TEXT NOT NULL DEFAULT '',
  leader_email TEXT NOT NULL DEFAULT '',
  members JSONB NOT NULL DEFAULT '[]',
  pw_version INT NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS rounds (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  slot_minutes INT NOT NULL CHECK (slot_minutes > 0),
  is_open BOOLEAN NOT NULL DEFAULT false,
  CHECK (ends_at > starts_at)
);
CREATE TABLE IF NOT EXISTS panels (
  id SERIAL PRIMARY KEY,
  round_id INT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  meet_url TEXT NOT NULL DEFAULT '',
  sort INT NOT NULL
);
CREATE TABLE IF NOT EXISTS bookings (
  round_id INT NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  team_id INT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  panel_id INT NOT NULL REFERENCES panels(id),
  slot_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (round_id, team_id),
  UNIQUE (panel_id, slot_at)
);
-- Auto-add: when every remaining slot is full, open one more panel, up to this many. NULL = off.
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS auto_max INT;
-- Two teams filling the last places together can only ever open one extra panel.
CREATE UNIQUE INDEX IF NOT EXISTS panels_round_sort ON panels (round_id, sort);
-- Shown to a team once it has confirmed a slot in the round.
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS after_message TEXT NOT NULL DEFAULT '';
-- The meeting link shows from a team's slot start until this many minutes after the slot ends.
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS link_extra_minutes INT NOT NULL DEFAULT 30;
-- Offline evaluation, set per round. Off when offline_starts_at is NULL.
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS offline_starts_at TIMESTAMPTZ;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS offline_ends_at TIMESTAMPTZ;
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS venue TEXT NOT NULL DEFAULT '';
-- A booking with no panel and no slot means the team attends offline. One row per team and round,
-- so the primary key itself stops a team from being both offline and online.
ALTER TABLE bookings ALTER COLUMN panel_id DROP NOT NULL;
ALTER TABLE bookings ALTER COLUMN slot_at DROP NOT NULL;
-- One row of event details, so the same site can serve another hackathon.
CREATE TABLE IF NOT EXISTS settings (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  event_name TEXT NOT NULL DEFAULT 'Unscripted ''26',
  portal_name TEXT NOT NULL DEFAULT 'Evaluation Selection',
  user_prefix TEXT NOT NULL DEFAULT 'UNS26',
  logo TEXT NOT NULL DEFAULT 'builtin',
  show_partners BOOLEAN NOT NULL DEFAULT true,
  logo_version INT NOT NULL DEFAULT 1
);
INSERT INTO settings (id) VALUES (1) ON CONFLICT DO NOTHING;
-- The slide deck on the projector (/present). One JSON document, described in lib/stage.ts.
CREATE TABLE IF NOT EXISTS stage (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data JSONB NOT NULL DEFAULT '{}'
);
INSERT INTO stage (id) VALUES (1) ON CONFLICT DO NOTHING;
-- Speaker photos for the slides, as data URLs.
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,
  image TEXT NOT NULL
);

-- A password set by hand for one team; NULL means the derived one is used.
ALTER TABLE teams ADD COLUMN IF NOT EXISTS custom_password TEXT;
