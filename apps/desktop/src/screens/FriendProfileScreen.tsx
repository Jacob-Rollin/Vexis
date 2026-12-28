import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useConvexAuth, useQuery } from "convex/react";
import { useConvexMedalsData } from "../lib/ConvexMedalsDataProvider";
import {
  MedalBadge,
  MedalsShowcase,
  ProfileFriendsRail,
  MEDAL_INDIGO,
  MEDAL_TIER_COLORS,
  VexisAvatar,
  buildMedalGameBadgeMaps,
  buildViewerTrophyGameIdByAch,
  computeSyncLevel,
  displayConsoleSystem,
  displayPresenceStatus,
  formatSocialError,
  gameDisplayTitle,
  canonicalizeRaGameId,
  getProgressSnapshot,
  healRaBadgeArtUrl,
  httpsArtUrl,
  isBountyCatalogMedal,
  isRetiredSystemMedal,
  peekRaGameIdForAchievement,
  peekRaProgressTitleByGameId,
  readRaProgressLastGood,
  resolveAvatarSrc,
  SYSTEM_MEDALS_SEED,
  buildViewedUserMedalCatalog,
  unlockIdsFromMedalsAndTrophies,
  withSystemMedalSeed,
  AVATAR_SILHOUETTE_SRC,
  mapConvexProfile,
  medalById,
  presenceChromeLabel,
  resolvePresence,
  resolveSignatureGameCover,
  type ConvexPublicProfile,
  type MedalCatalogEntry,
  type MedalGameBadgeMeta,
  type MedalTier,
  type Profile,
  type ProfileFriendsRailItem,
  type ProfileStatus,
  type UserGameShelfItem,
  type UserTrophy,
  activePlayStreakDays,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import CoverArtImage from "../components/CoverArtImage";
import ProfileStatsHud from "../components/ProfileStatsHud";
import { friendAvatarSrc } from "../lib/avatars";
import { formatGamertag } from "../lib/identity";
import { getPlayStats } from "../lib/medalProgressLocal";
import { enrichMedalGameBadgeMeta } from "../lib/medalGameBadge";

type DisplayStatus = ProfileStatus | "away";

type LocalCoverGame = {
  id: string;
  title: string;
  consoleSystem: string;
  extension?: string;
  filePath?: string;
  coverArtUrl: string | null;
  coverRemoteUrl?: string | null;
  remoteGameId?: string | null;
  raGameId?: number | null;
};

/** Profile Medals omit weekly bounties + retired/unshipped system rows. */
const PROFILE_MEDALS_SEED = SYSTEM_MEDALS_SEED.filter(
  (m) => !isBountyCatalogMedal(m.id) && !isRetiredSystemMedal(m.id),
);

type Props = {
  peerUserId: string;
  viewerUserId: string;
  fallbackLabel?: string | null;
  localGames?: LocalCoverGame[];
  /** When set, middle pill invites the friend into the viewer's Co-Op session. */
  activeSessionId?: string | null;
  onBack: () => void;
  onMessage: (peerUserId: string, label: string) => void;
  onInviteToSession?: (peerUserId: string, label: string) => Promise<void>;
  /** Join Game — launch a local title matching the friend's current game. */
  onJoinGame?: (game: LocalCoverGame) => void;
  /** Medals Friends rail → Friends tab. */
  onOpenFriends?: () => void;
  /** Medals Friends rail → another Friend Profile. */
  onOpenFriendProfile?: (peerUserId: string, label: string) => void;
};

function formatPlayHours(playSeconds: number | null): string | null {
  if (playSeconds == null || playSeconds <= 0) return null;
  const hours = playSeconds / 3600;
  if (hours < 0.1) return "<0.1h";
  return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
}

/**
 * Compare Playtime chip — floor at 0.1h when unknown/zero/tiny.
 * Friend cloud seconds are not on Convex yet; do not invent from play_count.
 */
function formatComparePlayHours(playSeconds: number | null | undefined): string {
  if (playSeconds == null || playSeconds <= 0) return "0.1h";
  const hours = playSeconds / 3600;
  if (hours < 0.1) return "0.1h";
  return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
}

type CompareWinner = "you" | "friend" | "tie";

type CompareStatRow = {
  id: string;
  label: string;
  youValue: number;
  /** null = no comparable cloud value (do not invent hours from play_count). */
  friendValue: number | null;
  youLabel: string;
  friendLabel: string;
};

function compareWinner(
  you: number,
  friend: number | null,
): CompareWinner {
  if (friend == null) return "tie";
  if (you === friend) return "tie";
  return you > friend ? "you" : "friend";
}

function compareSplitPct(
  you: number,
  friend: number | null,
): { you: number; friend: number } {
  const y = Math.max(0, you);
  const f = friend == null ? 0 : Math.max(0, friend);
  const total = y + f;
  if (total <= 0) return { you: 50, friend: 50 };
  return {
    you: Math.round((y / total) * 1000) / 10,
    friend: Math.round((f / total) * 1000) / 10,
  };
}

/** 3:4 aspect-aware cover — scaled fill + sharp contain; never filter:blur. */
function ShelfCoverArt({
  cover,
  title,
}: {
  cover: string | null;
  title: string;
}) {
  const [failed, setFailed] = useState(false);
  const showCover = Boolean(cover) && !failed;
  return (
    <span className="account-games-cover-art" aria-hidden>
      {showCover ? (
        <CoverArtImage
          src={cover!}
          bleedClassName="account-games-cover-blur cover-letterbox-bleed"
          imgClassName="account-games-cover-contain"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="account-games-cover-fallback">
          {title.slice(0, 1)}
        </span>
      )}
    </span>
  );
}

function normalizeTitleKey(title: string): string {
  return gameDisplayTitle(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function resolveShelfCover(
  g: UserGameShelfItem,
  localGames: LocalCoverGame[],
): string | null {
  const remote = httpsArtUrl(g.cover_art_url);
  if (remote) return remote;
  const titleKey = normalizeTitleKey(g.title);
  if (!titleKey) return null;
  const consoleKey = (g.console_system || "").trim().toLowerCase();
  const match =
    localGames.find((lg) => {
      if (normalizeTitleKey(lg.title) !== titleKey) return false;
      if (!consoleKey) return true;
      return lg.consoleSystem.trim().toLowerCase() === consoleKey;
    }) ??
    localGames.find((lg) => normalizeTitleKey(lg.title) === titleKey);
  return match?.coverRemoteUrl || match?.coverArtUrl || null;
}

function findLocalGameByTitle(
  title: string | null | undefined,
  localGames: LocalCoverGame[],
): LocalCoverGame | null {
  if (!title) return null;
  const key = normalizeTitleKey(title);
  if (!key) return null;
  return localGames.find((lg) => normalizeTitleKey(lg.title) === key) ?? null;
}

/**
 * Read-only in-app profile for a friend (Options → View Profile).
 * 2-col gamer-card hub aligned with AccountScreen Profile polish.
 * Peer card + medals + shelf are Convex-only (Appwrite hard-cut).
 */
export default function FriendProfileScreen({
  peerUserId,
  viewerUserId,
  fallbackLabel,
  localGames = [],
  activeSessionId = null,
  onBack,
  onMessage,
  onInviteToSession,
  onJoinGame,
  onOpenFriends,
  onOpenFriendProfile,
}: Props) {
  const { isAuthenticated } = useConvexAuth();
  const peerId = peerUserId as Id<"users">;
  const viewerId = viewerUserId as Id<"users">;
  const canQuery = Boolean(isAuthenticated && peerUserId && viewerUserId);
  const peerFriendsQuery = useQuery(
    api.friendships.listForUser,
    canQuery ? { userId: peerId } : "skip",
  );
  const [compareOpen, setCompareOpen] = useState(false);
  // Sticky: once Compare opens, paint viewer unlocks for alsoOwned /
  // head-to-head. Shell provider enables with Friend Profile mount.
  const [viewerUnlocksArmed, setViewerUnlocksArmed] = useState(false);
  useEffect(() => {
    if (compareOpen) setViewerUnlocksArmed(true);
  }, [compareOpen]);

  const peerRaw = useQuery(
    api.profiles.getByUserId,
    canQuery ? { userId: peerId } : "skip",
  );
  const viewerRaw = useQuery(
    api.profiles.getByUserId,
    canQuery ? { userId: viewerId } : "skip",
  );
  const {
    catalog: shellCatalog,
    mine: shellMine,
    trophies: shellTrophies,
  } = useConvexMedalsData();
  const catalogQuery = canQuery ? shellCatalog : undefined;
  const peerMedalsQuery = useQuery(
    api.medals.listForUser,
    canQuery ? { userId: peerId } : "skip",
  );
  const peerTrophiesQuery = useQuery(
    api.medals.listTrophiesForUser,
    canQuery ? { userId: peerId } : "skip",
  );
  // Viewer medals still UI-gated until Compare; data comes from shell share.
  const viewerMedalsQuery =
    canQuery && viewerUnlocksArmed ? shellMine : undefined;
  const viewerTrophiesQuery = canQuery ? shellTrophies : undefined;
  const shelfQuery = useQuery(
    api.userGames.listForUser,
    // Wider window so Compare play_seconds sum covers more than top favorites.
    canQuery ? { userId: peerId, limit: 100 } : "skip",
  );

  const profile: Profile | null = useMemo(() => {
    if (peerRaw === undefined || peerRaw === null) return null;
    return mapConvexProfile(peerRaw as ConvexPublicProfile);
  }, [peerRaw]);

  const viewerProfile: Profile | null = useMemo(() => {
    if (viewerRaw === undefined || viewerRaw === null) return null;
    return mapConvexProfile(viewerRaw as ConvexPublicProfile);
  }, [viewerRaw]);

  const trophies: UserTrophy[] = useMemo(() => {
    if (!peerTrophiesQuery) return [];
    return (
      peerTrophiesQuery as Array<{
        id: string;
        user_id: string;
        game_id: string | null;
        ra_achievement_id: number;
        title: string;
        description: string | null;
        badge_url: string | null;
        points: number;
        unlocked_at: string;
        is_hardcore: boolean;
      }>
    ).map((t) => {
      // Peer rows often omit game_id / store loc_* — heal from last-good RA
      // progress so badge maps + Worker soft-fill can resolve the chip.
      let gameId = t.game_id?.trim() || null;
      if (!gameId || !/^\d+$/.test(gameId)) {
        const peeked = peekRaGameIdForAchievement(t.ra_achievement_id);
        if (peeked != null) gameId = String(peeked);
      }
      return {
        id: String(t.id),
        user_id: String(t.user_id),
        game_id: gameId,
        ra_achievement_id: t.ra_achievement_id,
        title: t.title,
        description: t.description,
        badge_url: t.badge_url,
        points: t.points,
        unlocked_at: t.unlocked_at,
        is_hardcore: t.is_hardcore,
      };
    });
  }, [peerTrophiesQuery]);

  const shelfGames: UserGameShelfItem[] = useMemo(() => {
    if (!shelfQuery) return [];
    return (
      shelfQuery as Array<{
        id: string;
        user_id: string;
        game_id: string;
        title: string;
        console_system: string | null;
        cover_art_url: string | null;
        is_favorite: boolean;
        last_played_at: string | null;
        play_count: number;
        play_seconds?: number;
      }>
    ).map((g): UserGameShelfItem => {
      const gameId = String(g.game_id || g.id);
      // Web parity: numeric library ids are RA game ids for badge joins.
      const raNumeric =
        /^\d+$/.test(gameId) && Number(gameId) > 0 ? Number(gameId) : null;
      // When shelf uses loc_*/library ids, inherit viewer's raGameId by title.
      const titleKey = normalizeTitleKey(g.title);
      const localRa =
        raNumeric == null && titleKey
          ? (localGames.find(
              (lg) =>
                normalizeTitleKey(lg.title) === titleKey &&
                lg.raGameId != null &&
                lg.raGameId > 0,
            )?.raGameId ?? null)
          : null;
      const playSeconds =
        typeof g.play_seconds === "number" &&
        Number.isFinite(g.play_seconds) &&
        g.play_seconds > 0
          ? Math.floor(g.play_seconds)
          : null;
      return {
        id: gameId,
        title: g.title,
        console_system: g.console_system ?? "",
        cover_art_url: g.cover_art_url,
        ra_game_id: raNumeric ?? localRa,
        favorite: g.is_favorite,
        last_played_at: g.last_played_at,
        // Real Convex play_seconds when present — never invent from play_count.
        play_seconds: playSeconds,
      };
    });
  }, [shelfQuery, localGames]);

  const unlockedIds = useMemo(() => {
    const owned = ((peerMedalsQuery as Array<{ medal_id: string }> | undefined) ??
      []).map((m) => m.medal_id);
    const ids = unlockIdsFromMedalsAndTrophies(owned, trophies);
    // Friend profile Locked accuracy: peer is an accepted friend, so Linked Up
    // applies; First Light applies when they clearly use the product.
    ids.add("sys_first_friend");
    const booted =
      ids.size > 1 || // more than just the Linked Up inference above
      owned.length > 0 ||
      trophies.length > 0 ||
      shelfGames.length > 0 ||
      (profile?.vx_score ?? 0) > 0 ||
      Boolean(profile?.last_active_date?.trim()) ||
      Boolean(profile?.ra_username?.trim());
    if (booted) ids.add("sys_first_boot");
    return ids;
  }, [peerMedalsQuery, trophies, shelfGames.length, profile]);

  const catalog: MedalCatalogEntry[] = useMemo(() => {
    const catRaw = (catalogQuery as MedalCatalogEntry[] | undefined) ?? [];
    const base = withSystemMedalSeed(catRaw, PROFILE_MEDALS_SEED);
    return buildViewedUserMedalCatalog(
      base,
      unlockedIds,
      trophies,
      PROFILE_MEDALS_SEED,
    );
  }, [catalogQuery, unlockedIds, trophies]);

  const viewerUnlockedIds = useMemo(() => {
    const progress = getProgressSnapshot();
    // null = auth not ready — do not coerce to [] (would drop alsoOwned paint).
    const medalsReady =
      viewerMedalsQuery !== undefined && viewerMedalsQuery !== null;
    const trophiesReady =
      viewerTrophiesQuery !== undefined && viewerTrophiesQuery !== null;
    const owned = (
      medalsReady
        ? (viewerMedalsQuery as Array<{ medal_id: string }>)
        : []
    ).map((m) => m.medal_id);
    const viewerTrophies = (
      (trophiesReady
        ? (viewerTrophiesQuery as Array<{
            ra_achievement_id: number;
            title: string;
            description: string | null;
            badge_url: string | null;
            points: number;
            game_id: string | null;
            unlocked_at: string;
            is_hardcore: boolean;
            id: string;
            user_id: string;
          }>)
        : []) ?? []
    ).map(
      (t): UserTrophy => ({
        id: String(t.id),
        user_id: String(t.user_id),
        game_id: t.game_id,
        ra_achievement_id: t.ra_achievement_id,
        title: t.title,
        description: t.description,
        badge_url: t.badge_url,
        points: t.points,
        unlocked_at: t.unlocked_at,
        is_hardcore: t.is_hardcore,
      }),
    );
    const fromConvex = unlockIdsFromMedalsAndTrophies(owned, viewerTrophies);
    if (progress?.userId === viewerUserId) {
      for (const id of progress.unlockedIds) fromConvex.add(id);
    }
    return fromConvex;
  }, [viewerMedalsQuery, viewerTrophiesQuery, viewerUserId]);

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);

  const loading =
    canQuery &&
    (peerRaw === undefined ||
      peerMedalsQuery === undefined ||
      peerTrophiesQuery === undefined ||
      catalogQuery === undefined ||
      shelfQuery === undefined);

  useEffect(() => {
    if (!viewerUserId || !peerUserId) {
      setError("Sign in to view profiles.");
      return;
    }
    if (!isAuthenticated) {
      setError("Sign in to view profiles.");
      return;
    }
    if (peerRaw === null) {
      setError("Profile not found.");
      return;
    }
    setError(null);
  }, [viewerUserId, peerUserId, isAuthenticated, peerRaw]);

  const display =
    profile?.display_name ||
    profile?.username ||
    fallbackLabel ||
    peerUserId.slice(0, 8);
  const tag = formatGamertag(profile?.username || display, peerUserId);
  const handle = profile?.username
    ? `@${profile.username}`
    : `@${tag.split("#")[0] || "player"}`;
  // Never flash avatar-01 while Convex peer card is still loading — that looked
  // like the wrong pick vs Friends list. Silhouette until avatar_url arrives.
  const avatarSrc = profile?.avatar_url
    ? friendAvatarSrc(profile.avatar_url)
    : loading
      ? AVATAR_SILHOUETTE_SRC
      : friendAvatarSrc(null);
  const presence = profile
    ? resolvePresence(profile)
    : {
        status: "offline" as const,
        current_game_title: null,
        current_console: null,
        stale: false,
      };
  const displayStatus: DisplayStatus = presence.status;
  const presenceLabel = profile
    ? presenceChromeLabel(profile, { density: "long" })
    : "Offline";

  /** https-only wash — never paint vexis-art:// from a peer profile row. */
  /**
   * Signature wash: https first, then viewer-local cached cover for the same
   * title (Electron art protocol). Avoid has-signature without a paintable URL
   * (solid black). Single CSS layer — no blur dual-decode.
   */
  const signatureCover = useMemo(() => {
    const https = resolveSignatureGameCover({
      signatureCover: profile?.signature_game_cover,
      signatureTitle: profile?.signature_game_title,
      shelf: shelfGames,
      localGames,
    });
    if (https) return https;

    const title = (profile?.signature_game_title || "").trim();
    if (!title) return null;

    const local = findLocalGameByTitle(title, localGames);
    const localUrl = (local?.coverRemoteUrl || local?.coverArtUrl || "").trim();
    if (localUrl) return localUrl;

    const key = normalizeTitleKey(title);
    if (!key) return null;
    for (const g of shelfGames) {
      if (normalizeTitleKey(g.title) !== key) continue;
      const shelf = httpsArtUrl(g.cover_art_url);
      if (shelf) return shelf;
    }

    return null;
  }, [
    profile?.signature_game_cover,
    profile?.signature_game_title,
    shelfGames,
    localGames,
  ]);

  const pinnedSlots = useMemo(() => {
    const ids = profile?.pinned_medals ?? [];
    return [0, 1, 2].map((i) => {
      const id = ids[i];
      if (!id || isBountyCatalogMedal(id)) return null;
      const known =
        medalById(id) ?? catalog.find((c) => c.id === id) ?? null;
      if (known && !isBountyCatalogMedal(known.id)) return known;
      if (isBountyCatalogMedal(id)) return null;
      // Pin id present but not in viewer catalog yet — still show the slot.
      const stub: MedalCatalogEntry = {
        id,
        unlock_type: /^ra-\d+$/.test(id) ? "game" : "system",
        game_id: null,
        title: /^ra-\d+$/.test(id)
          ? `Achievement ${id.slice(3)}`
          : id.replace(/^sys_/, "").replace(/_/g, " "),
        description: "",
        tier: "standard",
        vx_value: 0,
        icon_name: /^ra-\d+$/.test(id) ? "ra" : "medal",
        is_secret: false,
      };
      return stub;
    });
  }, [profile?.pinned_medals, catalog]);

  const recentGames = useMemo(() => {
    const ranked = shelfGames
      .filter(
        (g) =>
          g.last_played_at ||
          g.favorite ||
          (g.play_seconds != null && g.play_seconds > 0),
      )
      .sort((a, b) => {
        if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;
        return (b.last_played_at ?? "").localeCompare(a.last_played_at ?? "");
      });
    return ranked.slice(0, 3);
  }, [shelfGames]);

  /** Friend cloud hours from Convex play_seconds (null when none synced yet). */
  const friendPlaySeconds = useMemo(() => {
    let seconds = 0;
    let any = false;
    for (const g of shelfGames) {
      if (g.play_seconds != null && g.play_seconds > 0) {
        seconds += g.play_seconds;
        any = true;
      }
    }
    return any ? seconds : null;
  }, [shelfGames]);

  const friendHoursLabel = useMemo(
    () =>
      friendPlaySeconds != null && friendPlaySeconds > 0
        ? formatPlayHours(friendPlaySeconds)
        : null,
    [friendPlaySeconds],
  );

  /** Viewer Compare/HUD hours — local session elapsed (medalProgressLocal). */
  const viewerPlaySeconds = useMemo(
    () => getPlayStats(viewerUserId).playSeconds,
    // localGames length bumps when library/play sessions change in-shell.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- getPlayStats is localStorage
    [viewerUserId, localGames.length],
  );

  const friendSystemsPlayed = useMemo(() => {
    // Canonical labels keep PS1 and PS2 distinct (never collapse to one).
    const set = new Set(
      shelfGames
        .map((g) => {
          const titleKey = normalizeTitleKey(g.title);
          const local = titleKey
            ? localGames.find((lg) => normalizeTitleKey(lg.title) === titleKey)
            : undefined;
          return displayConsoleSystem({
            extension: local?.extension || "",
            consoleSystem: g.console_system || local?.consoleSystem || "",
            filePath: local?.filePath,
          });
        })
        .filter((label) => label && label !== "Unknown"),
    );
    return set.size;
  }, [shelfGames, localGames]);

  const friendFavoriteConsole = useMemo(() => {
    const picked = profile?.favorite_system?.trim();
    if (picked) return picked;
    if (shelfGames.length === 0) return null;
    const counts = new Map<string, number>();
    for (const g of shelfGames) {
      const titleKey = normalizeTitleKey(g.title);
      const local = titleKey
        ? localGames.find((lg) => normalizeTitleKey(lg.title) === titleKey)
        : undefined;
      const label = displayConsoleSystem({
        extension: local?.extension || "",
        consoleSystem: g.console_system || local?.consoleSystem || "",
        filePath: local?.filePath,
      });
      if (!label || label === "Unknown") continue;
      // Weight favorites higher when inferring peer favorite console.
      const weight = g.favorite ? 3 : 1;
      counts.set(label, (counts.get(label) ?? 0) + weight);
    }
    let best: string | null = null;
    let bestN = 0;
    for (const [label, n] of counts) {
      if (n > bestN) {
        best = label;
        bestN = n;
      }
    }
    return best;
  }, [profile?.favorite_system, shelfGames, localGames]);

  const friendMedalsUnlocked = unlockedIds.size;
  const friendMedalsTotal =
    catalog.length > 0
      ? Math.max(catalog.length, friendMedalsUnlocked)
      : null;

  const sharedMedalCount = useMemo(() => {
    if (!viewerUnlocksArmed || viewerUnlockedIds.size === 0) return 0;
    let n = 0;
    for (const id of unlockedIds) {
      if (viewerUnlockedIds.has(id)) n += 1;
    }
    return n;
  }, [viewerUnlocksArmed, viewerUnlockedIds, unlockedIds]);

  const gamesInCommon = useMemo(() => {
    if (shelfGames.length === 0 || localGames.length === 0) return 0;
    const localKeys = new Set(
      localGames
        .map((g) => normalizeTitleKey(g.title))
        .filter(Boolean),
    );
    const seen = new Set<string>();
    for (const g of shelfGames) {
      const key = normalizeTitleKey(g.title);
      if (!key || !localKeys.has(key)) continue;
      seen.add(key);
    }
    return seen.size;
  }, [shelfGames, localGames]);

  const compareRows = useMemo((): CompareStatRow[] => {
    const youVx = viewerProfile?.vx_score ?? 0;
    const friendVx = profile?.vx_score ?? 0;
    const youSync =
      viewerProfile?.sync_level ?? computeSyncLevel(youVx);
    const friendSync =
      profile?.sync_level ?? computeSyncLevel(friendVx);
    const youStreak = activePlayStreakDays(viewerProfile);
    const friendStreak = activePlayStreakDays(profile);
    return [
      {
        id: "vx",
        label: "Total VX",
        youValue: youVx,
        friendValue: friendVx,
        youLabel: youVx.toLocaleString(),
        friendLabel: friendVx.toLocaleString(),
      },
      {
        id: "sync",
        label: "Sync Level",
        youValue: youSync,
        friendValue: friendSync,
        youLabel: String(youSync),
        friendLabel: String(friendSync),
      },
      {
        id: "medals",
        label: "Medals",
        youValue: viewerUnlockedIds.size,
        friendValue: unlockedIds.size,
        youLabel: String(viewerUnlockedIds.size),
        friendLabel: String(unlockedIds.size),
      },
      {
        id: "streak",
        label: "Play Streak",
        youValue: youStreak,
        friendValue: friendStreak,
        youLabel: `${youStreak}d`,
        friendLabel: `${friendStreak}d`,
      },
      {
        id: "playtime",
        label: "Playtime",
        youValue: viewerPlaySeconds,
        // Friend: Convex play_seconds when synced; else Compare 0.1h floor.
        friendValue: friendPlaySeconds,
        youLabel: formatComparePlayHours(viewerPlaySeconds),
        friendLabel: formatComparePlayHours(friendPlaySeconds),
      },
    ];
  }, [
    viewerProfile,
    profile,
    viewerUnlockedIds.size,
    unlockedIds.size,
    viewerPlaySeconds,
    friendPlaySeconds,
  ]);

  const viewerAvatarSrc = viewerProfile?.avatar_url
    ? friendAvatarSrc(viewerProfile.avatar_url)
    : friendAvatarSrc(null);

  const youSyncLevel =
    viewerProfile?.sync_level ??
    computeSyncLevel(viewerProfile?.vx_score ?? 0);
  const friendSyncLevel =
    profile?.sync_level ?? computeSyncLevel(profile?.vx_score ?? 0);

  const medalImageById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of trophies) {
      if (t.ra_achievement_id == null) continue;
      const healed = healRaBadgeArtUrl(t.badge_url);
      if (healed) map[`ra-${t.ra_achievement_id}`] = healed;
    }
    return map;
  }, [trophies]);

  /** Viewer's own trophies — same achievement often carries the RA game_id
   * when the peer row was imported without one (friend badge gap vs own Profile). */
  const viewerTrophyGameIdByAch = useMemo(() => {
    const rows =
      (viewerTrophiesQuery as Array<{
        ra_achievement_id: number | null;
        game_id: string | null;
      }> | undefined) ?? [];
    return buildViewerTrophyGameIdByAch(rows);
  }, [viewerTrophiesQuery]);

  /** Peer shelf + viewer library as synthetic shelves for RA-id joins. */
  const medalBadgeShelves = useMemo(() => {
    const merged: UserGameShelfItem[] = [...shelfGames];
    const seen = new Set(merged.map((g) => g.id));
    for (const g of localGames) {
      const id = g.id;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const cover =
        httpsArtUrl(g.coverRemoteUrl) ||
        g.coverRemoteUrl ||
        g.coverArtUrl ||
        null;
      merged.push({
        id,
        title: g.title,
        console_system: g.consoleSystem || "",
        cover_art_url: cover,
        ra_game_id: g.raGameId ?? null,
        favorite: false,
        last_played_at: null,
        play_seconds: null,
      });
    }
    return merged;
  }, [shelfGames, localGames]);

  /** Paint-only RA progress titles + local / peer-shelf covers before Worker. */
  const medalBadgePeekByRa = useMemo(() => {
    const map = new Map<number, MedalGameBadgeMeta>();
    const users = [
      profile?.ra_username?.trim(),
      viewerProfile?.ra_username?.trim(),
    ].filter(Boolean) as string[];

    for (const g of localGames) {
      const canon = canonicalizeRaGameId(g.raGameId);
      if (canon == null) continue;
      const cover =
        httpsArtUrl(g.coverRemoteUrl) ||
        g.coverRemoteUrl ||
        g.coverArtUrl ||
        null;
      const prev = map.get(canon);
      map.set(canon, {
        title: prev?.title || gameDisplayTitle(g.title) || null,
        cover: prev?.cover || cover,
      });
    }

    const shelfCoverForTitle = (title: string | null): string | null => {
      if (!title) return null;
      const key = normalizeTitleKey(title);
      if (!key) return null;
      for (const g of shelfGames) {
        if (normalizeTitleKey(g.title) !== key) continue;
        const cover = httpsArtUrl(g.cover_art_url);
        if (cover) return cover;
      }
      return null;
    };

    const consider = (raw: string | null | undefined) => {
      const id = (raw || "").trim();
      if (!/^\d+$/.test(id)) return;
      const canon = canonicalizeRaGameId(Number(id));
      if (canon == null) return;
      const prev = map.get(canon);
      if (prev?.title && prev?.cover) return;
      let title = prev?.title ?? null;
      if (!title) {
        for (const user of users) {
          const last = readRaProgressLastGood({
            username: user,
            raGameId: canon,
          });
          const titled = last?.title?.trim();
          if (titled) {
            title = gameDisplayTitle(titled);
            break;
          }
        }
      }
      if (!title) {
        const any = peekRaProgressTitleByGameId(canon);
        if (any) title = gameDisplayTitle(any);
      }
      const cover =
        prev?.cover || shelfCoverForTitle(title) || null;
      if (title || cover) {
        map.set(canon, {
          title: title || prev?.title || null,
          cover,
        });
      }
    };

    for (const t of trophies) {
      const direct = (t.game_id || "").trim();
      if (direct) consider(direct);
      else if (t.ra_achievement_id != null) {
        consider(viewerTrophyGameIdByAch.get(t.ra_achievement_id) ?? null);
      }
    }
    for (const m of catalog) {
      if (m.unlock_type === "game") consider(m.game_id);
    }
    return map;
  }, [
    localGames,
    shelfGames,
    trophies,
    catalog,
    viewerTrophyGameIdByAch,
    profile?.ra_username,
    viewerProfile?.ra_username,
  ]);

  const [medalBadgeEnrichByRa, setMedalBadgeEnrichByRa] = useState(
    () => new Map<number, MedalGameBadgeMeta>(),
  );

  const medalBadgeEnrichedMerged = useMemo(() => {
    if (medalBadgePeekByRa.size === 0) return medalBadgeEnrichByRa;
    if (medalBadgeEnrichByRa.size === 0) return medalBadgePeekByRa;
    const merged = new Map(medalBadgePeekByRa);
    for (const [k, v] of medalBadgeEnrichByRa) {
      const prev = merged.get(k);
      merged.set(k, {
        title: v.title || prev?.title || null,
        cover: v.cover || prev?.cover || null,
      });
    }
    return merged;
  }, [medalBadgePeekByRa, medalBadgeEnrichByRa]);

  /** Peer's Friends (not Mutual) so the viewer can appear on the rail. */
  const medalsFriendsRail = useMemo((): ProfileFriendsRailItem[] => {
    if (!peerFriendsQuery) return [];
    return (
      peerFriendsQuery as Array<{
        friendship: { id: string; status: string };
        peerUserId: string;
        peer: ConvexPublicProfile | null;
      }>
    )
      .filter((row) => row.friendship.status === "accepted")
      .filter((row) => String(row.peerUserId) !== peerUserId)
      .map((row) => {
        const peer = row.peer ? mapConvexProfile(row.peer) : null;
        const name =
          peer?.display_name ||
          peer?.username ||
          String(row.peerUserId).slice(0, 8);
        const status = displayPresenceStatus(peer);
        const presence = presenceChromeLabel(peer, { density: "compact" });
        const sync =
          peer && typeof peer.vx_score === "number"
            ? `Sync ${computeSyncLevel(peer.vx_score)}`
            : null;
        return {
          id: String(row.friendship.id),
          peerUserId: String(row.peerUserId),
          name,
          username: peer?.username ?? null,
          avatarUrl: peer?.avatar_url
            ? resolveAvatarSrc(peer.avatar_url)
            : null,
          frameId: peer?.avatar_frame ?? null,
          status,
          subtitle: sync ? `${presence} · ${sync}` : presence,
        };
      });
  }, [peerFriendsQuery, peerUserId]);

  const medalGameBadgeMaps = useMemo(
    () =>
      buildMedalGameBadgeMaps({
        trophies,
        catalog,
        shelves: medalBadgeShelves,
        viewerTrophyGameIdByAch,
        enrichedByRaGameId: medalBadgeEnrichedMerged,
      }),
    [
      trophies,
      catalog,
      medalBadgeShelves,
      viewerTrophyGameIdByAch,
      medalBadgeEnrichedMerged,
    ],
  );

  const medalCoverById = medalGameBadgeMaps.coverByMedalId;
  const medalGameTitleById = medalGameBadgeMaps.gameTitleByMedalId;

  // Soft-fill game badge meta for RA ids missing from shelves (web parity).
  const medalBadgeEnrichAttemptedRef = useRef(new Set<number>());
  const medalBadgeProfileKey = peerUserId || "peer";
  useEffect(() => {
    medalBadgeEnrichAttemptedRef.current = new Set();
    setMedalBadgeEnrichByRa(new Map());
  }, [medalBadgeProfileKey]);
  const missingRaGameIdsKey = medalGameBadgeMaps.missingRaGameIds.join(",");
  useEffect(() => {
    const missing = medalGameBadgeMaps.missingRaGameIds.filter(
      (id) => !medalBadgeEnrichAttemptedRef.current.has(id),
    );
    if (missing.length === 0) return;
    for (const id of missing) medalBadgeEnrichAttemptedRef.current.add(id);
    const ac = new AbortController();
    void enrichMedalGameBadgeMeta(missing, {
      signal: ac.signal,
      limit: 40,
    }).then((next) => {
      if (ac.signal.aborted || next.size === 0) return;
      setMedalBadgeEnrichByRa((prev) => {
        const merged = new Map(prev);
        for (const [k, v] of next) merged.set(k, v);
        return merged;
      });
    });
    return () => ac.abort();
    // missingRaGameIdsKey is the stable dep for the id list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missingRaGameIdsKey, medalBadgeProfileKey]);

  const vxScore = profile?.vx_score ?? 0;
  const syncLevel = profile?.sync_level ?? 1;
  const intoLevel = ((vxScore % 250) + 250) % 250;
  const nextLevelThreshold = (Math.floor(vxScore / 250) + 1) * 250;
  const syncPct = Math.min(100, (intoLevel / 250) * 100);

  const joinableGame = useMemo(
    () =>
      presence.status === "in_game"
        ? findLocalGameByTitle(presence.current_game_title, localGames)
        : null,
    [presence.status, presence.current_game_title, localGames],
  );

  const showJoinGame = presence.status === "in_game";
  const canInvite = Boolean(activeSessionId && onInviteToSession);

  async function handleInvite() {
    if (!onInviteToSession) {
      setNotice("Start a Co-Op session first, then invite.");
      return;
    }
    if (!activeSessionId) {
      setNotice("Start a Co-Op session first, then invite.");
      return;
    }
    setInviteBusy(true);
    setNotice(null);
    try {
      await onInviteToSession(peerUserId, display);
      setNotice(`Invited ${display}`);
    } catch (err) {
      setNotice(formatSocialError(err, "Could not send invite."));
    } finally {
      setInviteBusy(false);
    }
  }

  function handleJoinGame() {
    setNotice(null);
    if (!joinableGame) {
      setNotice(
        presence.current_game_title
          ? `Add “${presence.current_game_title}” to your Library to join.`
          : "No matching local game to join.",
      );
      return;
    }
    onJoinGame?.(joinableGame);
  }

  return (
    <div
      className="screen-pad animate-fade-up account-profile-screen friend-profile-screen"
      data-friend-profile="true"
      data-console-scroll-y
      style={{ "--medal-indigo": MEDAL_INDIGO } as CSSProperties}
    >
      <div className="account-profile-hub friend-profile-hub">
        <div className="account-profile-hub-left">
          <header
            className={`account-gamer-hero${
              signatureCover ? " has-signature" : ""
            }`}
            style={
              signatureCover
                ? ({
                    "--vx-signature-cover": `url(${JSON.stringify(signatureCover)})`,
                  } as CSSProperties)
                : undefined
            }
          >
            <div className="account-gamer-identity">
              <VexisAvatar // pragma: allowlist secret
                src={avatarSrc}
                name={display || "Player"}
                size="lg"
                frameId={profile?.avatar_frame}
                status={displayStatus}
                showStatus
                className="vx-profile-avatar account-gamer-avatar"
              />
              <div className="account-gamer-stack">
                {/* 1) Display name + streak */}
                <div className="account-gamer-name-row">
                  <p className="vx-profile-name">{display}</p>
                  {activePlayStreakDays(profile) > 0 ? (
                    <span className="vx-streak" title="Play streak" aria-hidden>
                      🔥 {activePlayStreakDays(profile)}-Day Streak
                    </span>
                  ) : null}
                </div>
                <p className="account-gamer-meta">
                  <span className="account-gamer-handle">{handle}</span>
                  <span
                    className={`account-gamer-status-pill status-${displayStatus}${
                      displayStatus === "in_game" ? " is-pulse" : ""
                    }`}
                  >
                    {presenceLabel}
                  </span>
                </p>

                {profile?.signature_game_title ? (
                  <p className="account-gamer-signature" title="Signature game">
                    Signature · {profile.signature_game_title}
                  </p>
                ) : null}

                {profile?.bio ? (
                  <p className="account-gamer-bio">{profile.bio}</p>
                ) : !loading && profile ? (
                  <p className="account-gamer-bio is-empty">No bio yet.</p>
                ) : null}
              </div>
            </div>

            {/* Full-width Sync between bio and action row */}
            <section
              className="account-sync-progress"
              aria-label="Sync Level progress"
            >
              <div className="account-sync-progress-head">
                <span className="account-sync-level-chip">
                  Sync {syncLevel}
                </span>
                <span className="account-sync-vx-meta">
                  {vxScore} / {nextLevelThreshold} VX
                </span>
              </div>
              <div className="account-sync-bar" aria-hidden>
                <div
                  className="account-sync-bar-fill"
                  style={{ width: `${syncPct}%` }}
                />
              </div>
            </section>

            <div
              className="account-profile-action-row"
              role="group"
              aria-label="Friend profile actions"
            >
              <button
                type="button"
                className="account-profile-action is-primary"
                data-console-focus="friend-profile-message"
                onClick={() => onMessage(peerUserId, display)}
              >
                Message
              </button>
              {showJoinGame ? (
                <button
                  type="button"
                  className="account-profile-action"
                  data-console-focus="friend-profile-join"
                  disabled={!onJoinGame}
                  onClick={() => handleJoinGame()}
                >
                  Join Game
                </button>
              ) : (
                <button
                  type="button"
                  className="account-profile-action"
                  data-console-focus="friend-profile-invite"
                  disabled={inviteBusy || !canInvite}
                  onClick={() => void handleInvite()}
                >
                  Invite to Co-Op
                </button>
              )}
              <button
                type="button"
                className="account-profile-action"
                data-console-focus="friend-profile-compare"
                onClick={() => setCompareOpen(true)}
              >
                Compare
              </button>
              <button
                type="button"
                className="account-profile-action"
                data-console-focus="friend-profile-back"
                onClick={onBack}
              >
                Back
              </button>
            </div>
          </header>

          {notice ? (
            <p className="friend-profile-notice" role="status">
              {notice}
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-console-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="account-profile-hub-right">
          <section
            className="account-showcase-rail"
            aria-label="Showcase and recent games"
          >
            {loading ? (
              <div
                className="profile-cold-skeleton"
                role="status"
                aria-label="Loading profile showcase"
              >
                <div className="console-skeleton-block is-title" />
                <div className="profile-cold-skeleton-rail" aria-hidden>
                  <div className="console-skeleton-card" />
                  <div className="console-skeleton-card" />
                  <div className="console-skeleton-card" />
                </div>
                <div className="console-skeleton-block is-title" />
                <div className="profile-cold-skeleton-rail" aria-hidden>
                  <div className="console-skeleton-card" />
                  <div className="console-skeleton-card" />
                  <div className="console-skeleton-card" />
                </div>
              </div>
            ) : (
              <>
                <div className="account-showcase-rail-section account-pinned-block">
                  <h2 className="account-showcase-rail-title">Showcase</h2>
                  <ul className="account-pinned-medals account-pinned-medals--showcase">
                    {pinnedSlots.map((medal, i) =>
                      medal ? (
                        <li
                          key={medal.id}
                          className="account-pinned-medal"
                          data-tier={medal.tier}
                          style={
                            {
                              "--medal-tier":
                                MEDAL_TIER_COLORS[medal.tier as MedalTier] ??
                                MEDAL_TIER_COLORS.standard,
                            } as CSSProperties
                          }
                        >
                          <MedalBadge
                            medalId={medal.id}
                            iconName={medal.icon_name}
                            tier={medal.tier}
                            size={28}
                            imageSrc={medalImageById[medal.id]}
                            fallbackImageSrc={medalCoverById[medal.id]}
                          />
                          <p className="account-pinned-title">{medal.title}</p>
                        </li>
                      ) : (
                        <li
                          key={`empty-${i}`}
                          className="friend-profile-pinned-empty"
                          aria-label={`Empty pinned medal slot ${i + 1}`}
                        >
                          Empty slot
                        </li>
                      ),
                    )}
                  </ul>
                </div>

                <div
                  className="account-showcase-rail-section account-games-strip friend-profile-recent"
                  aria-label="Recent games"
                >
                  <h2 className="account-showcase-rail-title">Recent Games</h2>
                  {recentGames.length === 0 ? (
                    <p className="text-sm text-console-muted">
                      No favorites or recent plays synced yet.
                    </p>
                  ) : (
                    <ul className="friend-profile-cover-grid">
                      {recentGames.map((g) => {
                        const cover = resolveShelfCover(g, localGames);
                        const title = gameDisplayTitle(g.title);
                        return (
                          <li
                            key={g.id}
                            className="friend-profile-cover-card"
                            title={
                              g.favorite
                                ? `${title} · Favorite`
                                : `${title} · Recent`
                            }
                          >
                            <ShelfCoverArt cover={cover} title={title} />
                            <span className="account-games-cover-label">
                              {title}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </>
            )}
          </section>
        </div>

        {!loading ? (
          <ProfileStatsHud
            label={`${display} profile stats`}
            hoursLabel={friendHoursLabel}
            medalsUnlocked={
              friendMedalsTotal != null ? friendMedalsUnlocked : null
            }
            medalsTotal={friendMedalsTotal}
            gameCount={shelfGames.length > 0 ? shelfGames.length : null}
            systemCount={
              friendSystemsPlayed > 0 ? friendSystemsPlayed : null
            }
            favoriteConsole={friendFavoriteConsole}
          />
        ) : (
          <div
            className="profile-cold-skeleton"
            role="status"
            aria-label="Loading profile stats"
          >
            <div className="console-skeleton-block is-line" />
            <div className="console-skeleton-block is-line is-line-short" />
          </div>
        )}
      </div>

      {loading ? (
        <div
          className="mt-10 profile-cold-skeleton-medals"
          role="status"
          aria-label="Loading medals"
        >
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="console-skeleton-card" aria-hidden />
          ))}
        </div>
      ) : catalog.length > 0 ? (
        <div className="mt-10 profile-medals-with-friends">
          <MedalsShowcase
            catalog={catalog}
            unlockedIds={unlockedIds}
            alsoOwnedIds={viewerUnlockedIds}
            hideUnlockSummary
            initialFilter="unlocked"
            imageByMedalId={medalImageById}
            coverByMedalId={medalCoverById}
            gameTitleByMedalId={medalGameTitleById}
          />
          <ProfileFriendsRail
            title={`Friends (${medalsFriendsRail.length})`}
            friends={medalsFriendsRail}
            emptyLabel="No friends yet."
            onViewAll={onOpenFriends}
            onSelect={(item) => {
              if (item.peerUserId === peerUserId) return;
              onOpenFriendProfile?.(item.peerUserId, item.name);
            }}
          />
        </div>
      ) : profile ? (
        <section className="mt-8">
          <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
            Unlocked Medals
          </h2>
          <p className="text-sm text-console-muted">No medals unlocked yet.</p>
        </section>
      ) : null}

      {compareOpen && profile && typeof document !== "undefined"
        ? createPortal(
            <div
              className="friend-profile-compare-backdrop"
              role="presentation"
              data-friend-profile-compare="true"
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Head-to-Head"
                className="friend-profile-compare-modal w-[540px] max-w-[92vw] p-6 rounded-2xl"
              >
                <div className="friend-profile-compare-head">
                  <div className="friend-profile-compare-titles">
                    <h2>Head-to-Head</h2>
                    <p className="friend-profile-compare-hint">
                      Quick VX / Sync / Medals compare
                    </p>
                  </div>
                  <button
                    type="button"
                    className="friend-profile-compare-close account-profile-action"
                    data-console-focus="friend-profile-compare-close"
                    onClick={() => setCompareOpen(false)}
                  >
                    <span
                      className="friend-profile-compare-b"
                      aria-hidden
                    >
                      B
                    </span>
                    Close
                  </button>
                </div>

                <div
                  className="friend-profile-compare-strip"
                  aria-label="You versus friend"
                >
                  <div className="friend-profile-compare-player is-you">
                    <VexisAvatar // pragma: allowlist secret
                      src={viewerAvatarSrc}
                      name={
                        viewerProfile?.display_name ||
                        viewerProfile?.username ||
                        "You"
                      }
                      size={72}
                      frameId={viewerProfile?.avatar_frame}
                      className="friend-profile-compare-avatar"
                    />
                    <div className="friend-profile-compare-player-meta">
                      <span className="friend-profile-compare-player-label">
                        You
                      </span>
                      <span className="friend-profile-compare-player-sync">
                        Sync {youSyncLevel}
                      </span>
                    </div>
                  </div>
                  <div className="friend-profile-compare-vs" aria-hidden>
                    VS
                  </div>
                  <div className="friend-profile-compare-player is-friend">
                    <div className="friend-profile-compare-player-meta">
                      <span className="friend-profile-compare-player-label">
                        {display}
                      </span>
                      <span className="friend-profile-compare-player-sync">
                        Sync {friendSyncLevel}
                      </span>
                    </div>
                    <VexisAvatar // pragma: allowlist secret
                      src={avatarSrc}
                      name={display || "Friend"}
                      size={72}
                      frameId={profile.avatar_frame}
                      className="friend-profile-compare-avatar"
                    />
                  </div>
                </div>

                <ul className="friend-profile-compare-rows">
                  {compareRows.map((row) => {
                    const winner = compareWinner(
                      row.youValue,
                      row.friendValue,
                    );
                    const split = compareSplitPct(
                      row.youValue,
                      row.friendValue,
                    );
                    return (
                      <li
                        key={row.id}
                        className={`friend-profile-compare-row is-winner-${winner}`}
                      >
                        <span className="friend-profile-compare-row-label">
                          {row.label}
                        </span>
                        <div className="friend-profile-compare-track">
                          <div className="friend-profile-compare-row-values">
                            <span
                              className={`friend-profile-compare-val is-you${
                                winner === "you" ? " is-win" : ""
                              }`}
                            >
                              {row.youLabel}
                            </span>
                            <span
                              className={`friend-profile-compare-val is-friend${
                                winner === "friend" ? " is-ahead" : ""
                              }`}
                            >
                              {row.friendLabel}
                            </span>
                          </div>
                          <div
                            className="friend-profile-compare-bar"
                            aria-hidden
                          >
                            <span
                              className="friend-profile-compare-bar-you"
                              style={{
                                flexGrow:
                                  row.friendValue == null
                                    ? 1
                                    : Math.max(split.you, 0.01),
                              }}
                            />
                            <span
                              className={`friend-profile-compare-bar-friend${
                                row.friendValue == null ? " is-unknown" : ""
                              }`}
                              style={{
                                flexGrow:
                                  row.friendValue == null
                                    ? 0
                                    : Math.max(split.friend, 0.01),
                              }}
                            />
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <footer className="friend-profile-compare-common">
                  <h3 className="sr-only">Common Ground</h3>
                  <div
                    className="friend-profile-compare-common-pill"
                    aria-label={`Common Ground: ${sharedMedalCount} Shared Medals, ${gamesInCommon} Games in Common`}
                  >
                    <span className="friend-profile-compare-common-chip">
                      <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.25"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                      >
                        <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                        <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                        <path d="M4 22h16" />
                        <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                        <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                        <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                      </svg>
                      {sharedMedalCount} Shared Medals
                    </span>
                    <span
                      className="friend-profile-compare-common-dot"
                      aria-hidden
                    >
                      •
                    </span>
                    <span className="friend-profile-compare-common-chip">
                      <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.25"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden
                      >
                        <line x1="6" x2="10" y1="12" y2="12" />
                        <line x1="8" x2="8" y1="10" y2="14" />
                        <line x1="15" x2="15.01" y1="13" y2="13" />
                        <line x1="18" x2="18.01" y1="11" y2="11" />
                        <rect width="20" height="12" x="2" y="6" rx="2" />
                      </svg>
                      {gamesInCommon} Games in Common
                    </span>
                  </div>
                </footer>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
