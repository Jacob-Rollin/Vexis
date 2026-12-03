-- Public profile card snapshots (Appwrite profiles → D1).
-- Card/search/friends hydrate reads; live In Game stays Appwrite Realtime.
-- Never stores ra_api_key / email / Auth secrets.

CREATE TABLE IF NOT EXISTS profile_card_snapshots (
  user_id TEXT PRIMARY KEY NOT NULL,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL,
  display_name TEXT,
  avatar_url TEXT,
  bio TEXT,
  -- Last-known presence for initial paint only; Realtime patches override.
  status TEXT NOT NULL DEFAULT 'offline',
  current_game_title TEXT,
  current_console TEXT,
  ra_username TEXT,
  vx_score INTEGER NOT NULL DEFAULT 0,
  sync_level INTEGER NOT NULL DEFAULT 1,
  pinned_medals TEXT NOT NULL DEFAULT '[]',
  banner_theme TEXT NOT NULL DEFAULT 'indigo-horizon',
  favorite_system TEXT,
  is_founder INTEGER NOT NULL DEFAULT 0,
  avatar_frame TEXT,
  play_streak_days INTEGER NOT NULL DEFAULT 0,
  last_active_date TEXT,
  signature_game_title TEXT,
  signature_game_cover TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_profile_card_snapshots_username_lower
  ON profile_card_snapshots (username_lower);

CREATE INDEX IF NOT EXISTS idx_profile_card_snapshots_username
  ON profile_card_snapshots (username);

CREATE TABLE IF NOT EXISTS profile_card_meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
