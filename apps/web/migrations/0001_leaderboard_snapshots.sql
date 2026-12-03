-- VX leaderboard edge snapshot (Appwrite profiles → D1).
-- Public hub reads this table; Auth / awards / Realtime stay on Appwrite.

CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
  user_id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  vx_score INTEGER NOT NULL DEFAULT 0,
  sync_level INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_snapshots_vx
  ON leaderboard_snapshots (vx_score DESC);

CREATE TABLE IF NOT EXISTS leaderboard_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
