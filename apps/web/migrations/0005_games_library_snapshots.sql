-- Games library catalog snapshot (Appwrite games_library → D1).
-- Shelf join / search; Store browse already uses static store-catalog.json.
-- user_games ownership stays Appwrite.

CREATE TABLE IF NOT EXISTS games_library_snapshots (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  title_lower TEXT NOT NULL,
  console_system TEXT NOT NULL DEFAULT '',
  cover_art_url TEXT,
  ra_game_id INTEGER,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_games_library_snapshots_title_lower
  ON games_library_snapshots (title_lower);

CREATE INDEX IF NOT EXISTS idx_games_library_snapshots_console
  ON games_library_snapshots (console_system);

CREATE TABLE IF NOT EXISTS games_library_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
