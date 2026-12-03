-- Medals catalog edge snapshot (Appwrite medals_catalog → D1).
-- Hub / boot reads; Auth / user_medals / awardMedal stay on Appwrite.

CREATE TABLE IF NOT EXISTS medals_catalog_snapshots (
  id TEXT PRIMARY KEY NOT NULL,
  unlock_type TEXT NOT NULL DEFAULT 'system',
  game_id TEXT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL DEFAULT 'standard',
  vx_value INTEGER NOT NULL DEFAULT 0,
  icon_name TEXT NOT NULL DEFAULT 'medal',
  is_secret INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_medals_catalog_snapshots_type
  ON medals_catalog_snapshots (unlock_type);

CREATE TABLE IF NOT EXISTS medals_catalog_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
