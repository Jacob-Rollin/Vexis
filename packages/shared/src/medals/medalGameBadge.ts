/**
 * Resolve MedalsShowcase game badge chrome (cover chip + title).
 * Trophy `game_id` is usually an RA numeric id; shelf rows use library/loc_*
 * ids — string equality alone misses (desktop #262 / web Profile parity).
 *
 * Kept free of relative value imports so Node strip-types tests and `tsc`
 * both work. Canonicalize / title / https heal mirror sibling rom helpers.
 */

import type { MedalCatalogEntry, UserGameShelfItem, UserTrophy } from "../types";

export type MedalGameBadgeMeta = {
  title: string | null;
  cover: string | null;
};

/** Mirror of canonicalizeRaGameId — Connect virtual id → real set id. */
function canonicalizeRaGameId(id: number | null | undefined): number | null {
  if (id == null) return null;
  let n = Math.floor(Number(id));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (n > 1_200_000_000) n -= 1_200_000_000;
  else if (n > 1_100_000_000) n -= 1_100_000_000;
  else if (n > 1_000_000_000) n -= 1_000_000_000;
  return n > 0 ? n : null;
}

/** Mirror of gameDisplayTitle (libraryDisplay). */
function displayTitle(title: string): string {
  if (!title || typeof title !== "string") return "";
  const trimmed = title.trim();
  const match = trimmed.match(/^(.+),\s*(The|An|A)$/i);
  if (!match) return trimmed;
  const body = (match[1] ?? "").trim();
  const article = match[2] ?? "";
  if (!body || !article) return trimmed;
  return `${article} ${body}`.replace(/\s+/g, " ").trim();
}

/**
 * Accept browser-paintable https covers only.
 * Must heal mangled `media…/NNNN.png` → `/Images/NNNN.png` (404 otherwise) —
 * a plain https pass-through left medal game chips with broken-image glyphs
 * after #280 while shelf thumbs used {@link httpsArtUrl}.
 */
function httpsOnly(path: string | null | undefined): string | null {
  if (!path || typeof path !== "string") return null;
  const p = path.trim();
  if (!p) return null;
  // Local / custom schemes are never peer-paintable on web.
  if (/^[a-z][a-z0-9+.-]*:/i.test(p) && !/^https?:/i.test(p)) return null;
  // Inline mirror of httpsArtUrl / raMediaUrl — this file stays free of
  // relative value imports for Node strip-types tests.
  const RA_MEDIA_HOST = "https://media.retroachievements.org";
  const bareName = (name: string): string | null => {
    const m = name.trim().match(/^(\d+)(\.png)?$/i);
    return m ? `${m[1]}.png` : null;
  };
  if (/^https?:\/\//i.test(p) || p.startsWith("//")) {
    try {
      const u = new URL(p.startsWith("//") ? `https:${p}` : p);
      if (/(^|\.)retroachievements\.org$/i.test(u.hostname)) {
        if (/^\/Images\//i.test(u.pathname) || /^\/Badge\//i.test(u.pathname)) {
          return `${RA_MEDIA_HOST}${u.pathname}${u.search}`.slice(0, 2048);
        }
        const bare = bareName(u.pathname.replace(/^\/+/, ""));
        if (bare) {
          return `${RA_MEDIA_HOST}/Images/${bare}${u.search}`.slice(0, 2048);
        }
      }
      return u.toString().slice(0, 2048);
    } catch {
      return (p.startsWith("//") ? `https:${p}` : p).slice(0, 2048);
    }
  }
  if (/^\/?Images\//i.test(p)) {
    return `${RA_MEDIA_HOST}${p.startsWith("/") ? "" : "/"}${p}`.slice(0, 2048);
  }
  const bare = bareName(p.replace(/^\/+/, ""));
  if (bare) return `${RA_MEDIA_HOST}/Images/${bare}`.slice(0, 2048);
  return null;
}

function raIdsMatch(
  left: number | null | undefined,
  rightRaw: string,
): boolean {
  const a = canonicalizeRaGameId(left);
  if (a == null || !/^\d+$/.test(rightRaw)) return false;
  const b = canonicalizeRaGameId(Number(rightRaw));
  return b != null && a === b;
}

/** Prefer peer shelf, then viewer shelf (shared titles on friend Profile). */
export function resolveShelfGameForTrophy(
  shelves: readonly UserGameShelfItem[],
  gameId: string | null | undefined,
): UserGameShelfItem | null {
  const id = (gameId || "").trim();
  if (!id) return null;
  const direct = shelves.find((g) => g.id === id);
  if (direct) return direct;
  if (!/^\d+$/.test(id)) return null;
  return (
    shelves.find(
      (g) =>
        raIdsMatch(g.ra_game_id, id) ||
        (/^\d+$/.test(g.id) && raIdsMatch(Number(g.id), id)),
    ) ?? null
  );
}

export function resolveMedalGameId(
  t: { ra_achievement_id: number | null; game_id: string | null },
  viewerTrophyGameIdByAch: ReadonlyMap<number, string>,
): string | null {
  const direct = (t.game_id || "").trim();
  if (direct) return direct;
  if (t.ra_achievement_id == null) return null;
  return viewerTrophyGameIdByAch.get(t.ra_achievement_id) ?? null;
}

export function buildViewerTrophyGameIdByAch(
  rows: ReadonlyArray<{
    ra_achievement_id: number | null;
    game_id: string | null;
  }>,
): Map<number, string> {
  const map = new Map<number, string>();
  for (const t of rows) {
    if (t.ra_achievement_id == null || !t.game_id?.trim()) continue;
    map.set(t.ra_achievement_id, t.game_id.trim());
  }
  return map;
}

/**
 * Sync maps for MedalsShowcase `coverByMedalId` / `gameTitleByMedalId`.
 * Optional `enrichedByRaGameId` fills gaps (RA progress peek / Worker metadata).
 */
export function buildMedalGameBadgeMaps(opts: {
  trophies: readonly UserTrophy[];
  catalog: readonly MedalCatalogEntry[];
  shelves: readonly UserGameShelfItem[];
  viewerTrophyGameIdByAch: ReadonlyMap<number, string>;
  enrichedByRaGameId?: ReadonlyMap<number, MedalGameBadgeMeta>;
}): {
  coverByMedalId: Record<string, string>;
  gameTitleByMedalId: Record<string, string>;
  missingRaGameIds: number[];
} {
  const {
    trophies,
    catalog,
    shelves,
    viewerTrophyGameIdByAch,
    enrichedByRaGameId,
  } = opts;

  const coverByMedalId: Record<string, string> = {};
  const gameTitleByMedalId: Record<string, string> = {};
  const seenMissing = new Set<number>();
  const missingRaGameIds: number[] = [];

  const noteMissing = (gameId: string | null) => {
    if (!gameId || !/^\d+$/.test(gameId)) return;
    const canon = canonicalizeRaGameId(Number(gameId));
    if (canon == null || seenMissing.has(canon)) return;
    seenMissing.add(canon);
    missingRaGameIds.push(canon);
  };

  const enrichedFor = (gameId: string | null): MedalGameBadgeMeta | null => {
    if (!gameId || !enrichedByRaGameId || !/^\d+$/.test(gameId)) return null;
    const canon = canonicalizeRaGameId(Number(gameId));
    if (canon == null) return null;
    return enrichedByRaGameId.get(canon) ?? null;
  };

  for (const t of trophies) {
    if (t.ra_achievement_id == null) continue;
    const medalId = `ra-${t.ra_achievement_id}`;
    const gameId = resolveMedalGameId(t, viewerTrophyGameIdByAch);
    const shelf = resolveShelfGameForTrophy(shelves, gameId);
    const enriched = enrichedFor(gameId);

    const shelfCover = httpsOnly(shelf?.cover_art_url);
    const cover = shelfCover || enriched?.cover || null;
    if (cover) coverByMedalId[medalId] = cover;

    const shelfTitle = shelf?.title?.trim()
      ? displayTitle(shelf.title)
      : null;
    const title = shelfTitle || enriched?.title || null;
    if (title) gameTitleByMedalId[medalId] = title;

    if (!title || !cover) noteMissing(gameId);
  }

  for (const m of catalog) {
    if (m.unlock_type !== "game" || !m.game_id) continue;
    if (gameTitleByMedalId[m.id] && coverByMedalId[m.id]) continue;
    const gameId = m.game_id.trim();
    const shelf = resolveShelfGameForTrophy(shelves, gameId);
    const enriched = enrichedFor(gameId);

    if (!coverByMedalId[m.id]) {
      const cover = httpsOnly(shelf?.cover_art_url) || enriched?.cover || null;
      if (cover) coverByMedalId[m.id] = cover;
    }
    if (!gameTitleByMedalId[m.id]) {
      const shelfTitle = shelf?.title?.trim()
        ? displayTitle(shelf.title)
        : null;
      const title = shelfTitle || enriched?.title || null;
      if (title) gameTitleByMedalId[m.id] = title;
    }
    if (!gameTitleByMedalId[m.id] || !coverByMedalId[m.id]) {
      noteMissing(gameId);
    }
  }

  return { coverByMedalId, gameTitleByMedalId, missingRaGameIds };
}
