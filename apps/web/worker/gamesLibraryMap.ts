/**
 * Pure games_library mapping / query builders (no D1 / fetch).
 */

export function gamesAwQuery(
  method: string,
  attribute?: string,
  values?: unknown,
): string {
  const body: {
    method: string;
    attribute?: string;
    values?: unknown[];
  } = { method };
  if (attribute !== undefined) body.attribute = attribute;
  if (values !== undefined) {
    body.values = Array.isArray(values) ? values : [values];
  }
  return JSON.stringify(body);
}

export const GAMES_LIBRARY_PAGE = 100;
export const GAMES_LIBRARY_SNAPSHOT_LIMIT = 2000;

export const GAMES_LIBRARY_SELECT = [
  "title",
  "console_system",
  "cover_art_url",
  "ra_game_id",
] as const;

export type GamesLibraryEntry = {
  id: string;
  title: string;
  title_lower: string;
  console_system: string;
  cover_art_url: string | null;
  ra_game_id: number | null;
};

export type AppwriteGamesLibraryDoc = {
  $id: string;
  title?: string;
  console_system?: string;
  cover_art_url?: string | null;
  ra_game_id?: number | null;
};

export function mapAppwriteGamesLibraryDoc(
  doc: AppwriteGamesLibraryDoc,
): GamesLibraryEntry | null {
  const id = String(doc.$id || "").trim();
  const title = String(doc.title ?? "").trim();
  if (!id || !title) return null;
  const ra = Number(doc.ra_game_id);
  return {
    id,
    title,
    title_lower: title.toLowerCase(),
    console_system: String(doc.console_system ?? "").trim(),
    cover_art_url:
      typeof doc.cover_art_url === "string" && doc.cover_art_url.trim()
        ? doc.cover_art_url.trim()
        : null,
    ra_game_id: Number.isFinite(ra) && ra > 0 ? Math.floor(ra) : null,
  };
}

export function buildGamesLibraryPageQueries(
  limit = GAMES_LIBRARY_PAGE,
  cursorAfterId?: string,
): string[] {
  const queries = [
    gamesAwQuery("select", undefined, [...GAMES_LIBRARY_SELECT]),
    gamesAwQuery("orderAsc", "$id"),
    gamesAwQuery("limit", undefined, limit),
  ];
  if (cursorAfterId) {
    queries.push(gamesAwQuery("cursorAfter", undefined, cursorAfterId));
  }
  return queries;
}

export function matchGamesLibrarySearch(
  entry: GamesLibraryEntry,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return false;
  return entry.title_lower.includes(q);
}
