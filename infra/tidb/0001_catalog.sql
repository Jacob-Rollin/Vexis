-- TiDB cold catalog warehouse (Vexis / instance vexis-db).
-- Static game defs + RA achievement *definitions* only.
-- Never store: chat, friends, presence, notifications, per-user unlocks, ROM blobs.
-- Stable keys match Worker/D1 games_library_snapshots.id and RA AchievementID.
-- Apply once (Jacob): see README.md in this directory.

CREATE TABLE IF NOT EXISTS games (
  id VARCHAR(64) NOT NULL,
  title VARCHAR(512) NOT NULL,
  title_lower VARCHAR(512) NOT NULL,
  console_system VARCHAR(64) NOT NULL DEFAULT '',
  cover_art_url VARCHAR(2048) NULL,
  ra_game_id INT NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_games_title_lower (title_lower),
  KEY idx_games_console (console_system),
  KEY idx_games_ra_game_id (ra_game_id)
);

CREATE TABLE IF NOT EXISTS ra_achievements (
  id INT NOT NULL COMMENT 'RetroAchievements AchievementID',
  ra_game_id INT NOT NULL,
  title VARCHAR(512) NOT NULL,
  description VARCHAR(2048) NOT NULL DEFAULT '',
  points INT NOT NULL DEFAULT 0,
  badge_name VARCHAR(128) NULL,
  display_order INT NOT NULL DEFAULT 0,
  flags INT NULL COMMENT 'RA Flags when known',
  type VARCHAR(64) NULL COMMENT 'RA Type when known',
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_ra_achievements_game (ra_game_id),
  KEY idx_ra_achievements_game_order (ra_game_id, display_order)
);

CREATE TABLE IF NOT EXISTS catalog_meta (
  meta_key VARCHAR(64) NOT NULL,
  meta_value VARCHAR(512) NOT NULL,
  PRIMARY KEY (meta_key)
);
