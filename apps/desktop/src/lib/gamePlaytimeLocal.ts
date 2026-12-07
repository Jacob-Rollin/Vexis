/**
 * Local per-game playtime (Attract pill, Game Details, Profile).
 *
 * Written once per session end with the same elapsedSec as medals —
 * never a Convex write. Keys prefer durable content identity so delete/
 * re-add of the same ROM continues totals. File path alone is never
 * the primary key.
 *
 * Cleared when the user uninstalls the app or wipes Electron userData
 * (localStorage lives under userData). Weekly cloud backup is out of
 * scope for this pass.
 */

export type GamePlayIdentity = {
  id?: string | null;
  remoteGameId?: string | null;
  raGameId?: number | null;
  contentSha1?: string | null;
  contentMd5?: string | null;
  contentCrc32?: string | null;
};

type PlayMap = Record<string, number>;

function storageKey(userId: string): string {
  return `[REDACTED].playtime.byGame.${userId}`;
}

/**
 * Stable key for a library row. Prefer content hash → RA id → remote id →
 * library id. Never file path alone (paths change on re-add / move).
 */
export function gamePlaytimeKey(game: GamePlayIdentity): string | null {
  const sha1 = (game.contentSha1 || "").trim().toLowerCase();
  if (sha1) return `sha1:${sha1}`;

  const md5 = (game.contentMd5 || "").trim().toLowerCase();
  if (md5) return `md5:${md5}`;

  const crc = (game.contentCrc32 || "").trim().toLowerCase();
  if (crc) return `crc32:${crc}`;

  const ra =
    typeof game.raGameId === "number" &&
    Number.isFinite(game.raGameId) &&
    game.raGameId > 0
      ? Math.floor(game.raGameId)
      : null;
  if (ra != null) return `ra:${ra}`;

  const remote = (game.remoteGameId || "").trim();
  if (remote) return `remote:${remote}`;

  const id = (game.id || "").trim();
  if (id) return `id:${id}`;

  return null;
}

function readMap(userId: string): PlayMap {
  if (!userId || typeof localStorage === "undefined") return {};
  try {
    const raw = localStorage.getItem(storageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: PlayMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isFinite(v) && v > 0) {
        out[k] = Math.floor(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function writeMap(userId: string, map: PlayMap): void {
  if (!userId || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(map));
  } catch {
    // Quota / private mode — ignore.
  }
}

/** Cumulative seconds for a game identity (0 when unknown). */
export function getGamePlaySeconds(
  userId: string,
  game: GamePlayIdentity,
): number {
  const key = gamePlaytimeKey(game);
  if (!key) return 0;
  return readMap(userId)[key] ?? 0;
}

/** All local per-game seconds for a user (key → seconds). */
export function getAllGamePlaySeconds(userId: string): PlayMap {
  return { ...readMap(userId) };
}

/**
 * Add elapsed seconds for a finished play session.
 * Returns the new cumulative total for that key (0 if identity unresolved).
 */
export function recordGamePlaySession(
  userId: string,
  game: GamePlayIdentity,
  elapsedSeconds: number,
): number {
  const key = gamePlaytimeKey(game);
  if (!key || !userId) return 0;
  const add = Math.max(0, Math.floor(elapsedSeconds));
  if (add <= 0) return getGamePlaySeconds(userId, game);
  const map = readMap(userId);
  const next = (map[key] ?? 0) + add;
  map[key] = next;
  writeMap(userId, map);
  return next;
}

/**
 * Attract / Details style: `4.2 hrs` / `12 hrs` / omit when zero.
 * Matches Account's local hour formatting cadence.
 */
export function formatGamePlayHours(playSeconds: number): string | null {
  const hours = Math.max(0, playSeconds) / 3600;
  if (hours <= 0) return null;
  if (hours < 0.1) return "<0.1 hrs";
  if (hours < 10) return `${hours.toFixed(1)} hrs`;
  return `${Math.round(hours)} hrs`;
}

/** Pill clause: `4.2 hrs played` or null. */
export function formatGamePlayHoursPlayed(playSeconds: number): string | null {
  const label = formatGamePlayHours(playSeconds);
  return label ? `${label} played` : null;
}
