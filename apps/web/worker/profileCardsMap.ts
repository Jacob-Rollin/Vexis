/**
 * Pure profile-card mapping / query builders (no D1 / fetch imports).
 */

export function profileAwQuery(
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

/** Public gamer-card fields — mirrors PROFILE_CARD_SELECT; never ra_api_key. */
export const PROFILE_CARD_SELECT = [
  "user_id",
  "username",
  "display_name",
  "avatar_url",
  "bio",
  "status",
  "current_game_title",
  "current_console",
  "ra_username",
  "vx_score",
  "sync_level",
  "pinned_medals",
  "banner_theme",
  "favorite_system",
  "is_founder",
  "avatar_frame",
  "play_streak_days",
  "last_active_date",
  "signature_game_title",
  "signature_game_cover",
] as const;

export const PROFILE_CARD_SNAPSHOT_LIMIT = 500;
export const PROFILE_CARD_PAGE = 100;

export type ProfileCardEntry = {
  user_id: string;
  username: string;
  username_lower: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  status: "online" | "in_game" | "offline";
  current_game_title: string | null;
  current_console: string | null;
  ra_username: string | null;
  vx_score: number;
  sync_level: number;
  pinned_medals: string[];
  banner_theme: string;
  favorite_system: string | null;
  is_founder: boolean;
  avatar_frame: string | null;
  play_streak_days: number;
  last_active_date: string | null;
  signature_game_title: string | null;
  signature_game_cover: string | null;
};

export type AppwriteProfileCardDoc = {
  $id: string;
  user_id?: string;
  username?: string;
  display_name?: string | null;
  avatar_url?: string | null;
  bio?: string | null;
  status?: string | null;
  current_game_title?: string | null;
  current_console?: string | null;
  ra_username?: string | null;
  vx_score?: number | null;
  sync_level?: number | null;
  pinned_medals?: string[] | string | null;
  banner_theme?: string | null;
  favorite_system?: string | null;
  is_founder?: boolean | number | null;
  avatar_frame?: string | null;
  play_streak_days?: number | null;
  last_active_date?: string | null;
  signature_game_title?: string | null;
  signature_game_cover?: string | null;
};

function parsePinned(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((id) => (typeof id === "string" ? id.trim() : ""))
      .filter(Boolean)
      .slice(0, 3);
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed
          .map((id) => (typeof id === "string" ? id.trim() : ""))
          .filter(Boolean)
          .slice(0, 3);
      }
    } catch {
      // ignore
    }
  }
  return [];
}

function normalizeStatus(
  raw: unknown,
): "online" | "in_game" | "offline" {
  if (raw === "online" || raw === "in_game") return raw;
  return "offline";
}

export function mapAppwriteProfileCardDoc(
  doc: AppwriteProfileCardDoc,
): ProfileCardEntry | null {
  const userId = String(doc.user_id ?? doc.$id ?? "").trim();
  const username = String(doc.username ?? "").trim();
  if (!userId || !username) return null;
  return {
    user_id: userId,
    username,
    username_lower: username.toLowerCase(),
    display_name:
      typeof doc.display_name === "string" && doc.display_name.trim()
        ? doc.display_name.trim()
        : null,
    avatar_url:
      typeof doc.avatar_url === "string" && doc.avatar_url.trim()
        ? doc.avatar_url.trim()
        : null,
    bio:
      typeof doc.bio === "string" && doc.bio.trim() ? doc.bio.trim() : null,
    status: normalizeStatus(doc.status),
    current_game_title:
      typeof doc.current_game_title === "string" && doc.current_game_title.trim()
        ? doc.current_game_title.trim()
        : null,
    current_console:
      typeof doc.current_console === "string" && doc.current_console.trim()
        ? doc.current_console.trim()
        : null,
    ra_username:
      typeof doc.ra_username === "string" && doc.ra_username.trim()
        ? doc.ra_username.trim()
        : null,
    vx_score: Math.max(0, Math.floor(Number(doc.vx_score ?? 0))),
    sync_level: Math.max(1, Math.floor(Number(doc.sync_level ?? 1))),
    pinned_medals: parsePinned(doc.pinned_medals),
    banner_theme:
      typeof doc.banner_theme === "string" && doc.banner_theme.trim()
        ? doc.banner_theme.trim()
        : "indigo-horizon",
    favorite_system:
      typeof doc.favorite_system === "string" && doc.favorite_system.trim()
        ? doc.favorite_system.trim()
        : null,
    is_founder: Boolean(doc.is_founder),
    avatar_frame:
      typeof doc.avatar_frame === "string" && doc.avatar_frame.trim()
        ? doc.avatar_frame.trim()
        : null,
    play_streak_days: Math.max(
      0,
      Math.floor(Number(doc.play_streak_days ?? 0)),
    ),
    last_active_date:
      typeof doc.last_active_date === "string" && doc.last_active_date.trim()
        ? doc.last_active_date.trim()
        : null,
    signature_game_title:
      typeof doc.signature_game_title === "string" &&
      doc.signature_game_title.trim()
        ? doc.signature_game_title.trim()
        : null,
    signature_game_cover: (() => {
      const raw =
        typeof doc.signature_game_cover === "string" &&
        doc.signature_game_cover.trim()
          ? doc.signature_game_cover.trim()
          : null;
      if (!raw) return null;
      // Never snapshot local Electron schemes into D1 for peer headers.
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw) && !/^https?:/i.test(raw)) {
        return null;
      }
      return raw.slice(0, 2048);
    })(),
  };
}

export function buildProfileCardPageQueries(
  limit = PROFILE_CARD_PAGE,
  cursorAfterId?: string,
): string[] {
  const queries = [
    profileAwQuery("select", undefined, [...PROFILE_CARD_SELECT]),
    profileAwQuery("orderAsc", "$id"),
    profileAwQuery("limit", undefined, limit),
  ];
  if (cursorAfterId) {
    queries.push(profileAwQuery("cursorAfter", undefined, cursorAfterId));
  }
  return queries;
}

export function matchProfileSearch(
  entry: ProfileCardEntry,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return false;
  return (
    entry.username_lower.includes(q) ||
    (entry.display_name ?? "").toLowerCase().includes(q)
  );
}
