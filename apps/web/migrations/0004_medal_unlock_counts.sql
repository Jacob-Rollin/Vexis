-- Public medal unlock aggregates (Appwrite user_medals → D1 counts).
-- Anonymized medal_id → unlock_count only. Per-user ownership stays Appwrite.

CREATE TABLE IF NOT EXISTS medal_unlock_counts (
  medal_id TEXT PRIMARY KEY NOT NULL,
  unlock_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_medal_unlock_counts_count
  ON medal_unlock_counts (unlock_count DESC);

CREATE TABLE IF NOT EXISTS medal_unlock_counts_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
