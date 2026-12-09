"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  useAction,
  useConvexAuth,
  useMutation,
  useQuery,
} from "convex/react";
import {
  MedalBadge,
  MedalToast,
  MedalsShowcase,
  MEDAL_TIER_COLORS,
  MEDAL_TIER_SHORT,
  PIONEER_MEDAL_ID,
  AVATAR_FRAMES,
  VexisAvatar,
  avatarFrameUnlockShortLabel,
  avatarFrameUnlocked,
  computeSyncLevel,
  copyText,
  FAVORITE_SYSTEM_OPTIONS,
  formatFriendTag,
  isVexisFounder,
  isBountyCatalogMedal,
  isRetiredSystemMedal,
  SYSTEM_MEDALS_SEED,
  buildViewedUserMedalCatalog,
  unlockIdsFromMedalsAndTrophies,
  withSystemMedalSeed,
  normalizeAvatarFrame,
  normalizeBannerTheme,
  resolvePersistedAvatarFrame,
  readLocalPlayStreak,
  canonicalPoolAvatarSrc,
  resolveAvatarSrc,
  httpsArtUrl,
  healRaBadgeArtUrl,
  resolvePresence,
  displayPresenceStatus,
  presenceChromeLabel,
  resolveSignatureGameCover,
  formatSocialError,
  reconcilePlayStreakWithCloud,
  shouldSyncPlayStreak,
  writeLocalPlayStreak,
  authSessionFromConvexProfile,
  readDurableJson,
  writeDurableJson,
  readOwnMedalsSwr,
  writeOwnMedalsSwr,
  readOwnProfileSwr,
  writeOwnProfileSwr,
  buildMedalGameBadgeMaps,
  buildViewerTrophyGameIdByAch,
  canonicalizeRaGameId,
  gameDisplayTitle,
  fetchRaProgressCached,
  peekRaProgressTitleByGameId,
  readRaProgressLastGood,
  resolveMedalGameId,
  type AuthSession,
  type AvatarFrameId,
  type ConvexPublicProfile,
  type FriendRow,
  type MedalCatalogEntry,
  type MedalGameBadgeMeta,
  type MedalTier,
  type Profile,
  type ProfileBannerThemeId,
  type ProfileStatus,
  type UserGameShelfItem,
  type UserMedal,
  type UserTrophy,
} from "@retro-gaming/shared";
import { ChevronDown, Flame, Gamepad2, Share2 } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { AVATAR_POOL, type AvatarOption } from "../lib/avatars";
import { enrichShelfCovers } from "../lib/shelf-covers";
import { fetchGameMetadata, workerOrigin } from "../lib/game-metadata";
import { enrichMedalGameBadgeMeta } from "../lib/medalGameBadge";
import {
  mapConvexFriendRow,
  mapConvexShelfRow,
  mapConvexTrophy,
  mapConvexUserMedal,
  profileFromConvex,
} from "../lib/convex-profile-data";
import { DEFAULT_POOL_AVATAR } from "../lib/version";
import SiteChrome from "./SiteChrome";

/**
 * Shelf cover thumb — healed https art, Worker soft-fill, gamepad fallback.
 *
 * History: #283 Image()-preload + permanent blacklist turned aborted loads
 * (Convex re-renders) into forever-gamepad tiles. Prefer painting a healed
 * seed immediately (opacity 0 until onLoad); soft-fill on miss/error without
 * permanent blacklist / abort poisoning.
 */
function ShelfCoverThumb({
  url,
  title,
  consoleSystem,
  raGameId,
  withLetterClass,
  onCoverHealed,
}: {
  url: string | null | undefined;
  title: string;
  consoleSystem?: string | null;
  raGameId?: number | null;
  /** Overview cards use `.profile-shelf-fallback` under the image. */
  withLetterClass?: boolean;
  /** Persist/replace shelf row when Worker soft-fill finds art. */
  onCoverHealed?: (coverUrl: string) => void;
}) {
  const seed = httpsArtUrl(url);
  const [src, setSrc] = useState<string | null>(
    seed && isRaImagesCoverUrl(seed) ? seed : null,
  );
  const [loaded, setLoaded] = useState(false);
  const skippedRef = useRef<Set<string>>(new Set());
  const softFillExhaustedRef = useRef(false);
  const softFillGen = useRef(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const onCoverHealedRef = useRef(onCoverHealed);
  onCoverHealedRef.current = onCoverHealed;
  const titleRef = useRef(title);
  const systemRef = useRef(consoleSystem);
  const raGameIdRef = useRef(raGameId);
  titleRef.current = title;
  systemRef.current = consoleSystem;
  raGameIdRef.current = raGameId;

  // Cached images often fire load before React attaches onLoad — paint them.
  const markLoadedIfComplete = useCallback((node: HTMLImageElement | null) => {
    imgRef.current = node;
    if (node && node.complete && node.naturalWidth > 0) {
      setLoaded(true);
    }
  }, []);

  // Keep displayed src in sync when Convex/enrich updates the shelf URL.
  // Non-RA seeds (SGDB remakes) are treated as misses so soft-fill can replace.
  useEffect(() => {
    const next = httpsArtUrl(url);
    softFillExhaustedRef.current = false;
    if (
      next &&
      isRaImagesCoverUrl(next) &&
      next !== src &&
      !skippedRef.current.has(next)
    ) {
      setLoaded(false);
      setSrc(next);
      return;
    }
    if (!next || !isRaImagesCoverUrl(next)) {
      if (src && (skippedRef.current.has(src) || !isRaImagesCoverUrl(src))) {
        setSrc(null);
        setLoaded(false);
      } else if (!src) {
        setLoaded(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to url
  }, [url]);

  // Soft-fill missing / non-RA covers. Keep running while Overview is mounted
  // even when src is already an RA URL that has not painted yet (opacity race).
  useEffect(() => {
    if (src && loaded && isRaImagesCoverUrl(src)) return;
    // Have an RA candidate waiting onLoad — do not start another Worker fetch.
    if (src && isRaImagesCoverUrl(src) && !skippedRef.current.has(src)) {
      const node = imgRef.current;
      if (node && node.complete && node.naturalWidth > 0) {
        setLoaded(true);
      }
      return;
    }
    if (softFillExhaustedRef.current) return;
    const gen = ++softFillGen.current;
    let cancelled = false;

    const tryMeta = async (opts: {
      withRaId: boolean;
      system?: string;
      bypassCache: boolean;
    }) => {
      const meta = await fetchGameMetadata(
        {
          title: titleRef.current,
          system: opts.system,
          raGameId: opts.withRaId
            ? (raGameIdRef.current ?? undefined)
            : undefined,
        },
        opts.bypassCache ? { bypassCache: true } : undefined,
      );
      return httpsArtUrl(meta.coverUrl);
    };

    void (async () => {
      const system = (systemRef.current || "").trim() || undefined;
      const hasRaId = raGameIdRef.current != null;
      // Prefer hash/system-matched metadata. Title-only is last resort —
      // #286 title-first soft-fill stuck SGDB remake art (MK64 / KI) in Convex.
      // Prefer durable cache first (bypassCache: false) so Overview first paint
      // reuses CF/D1 snapshots without storming; bypass only on miss.
      const attempts: Array<{
        withRaId: boolean;
        system?: string;
        bypassCache: boolean;
      }> = [
        ...(hasRaId
          ? [
              { withRaId: true, system, bypassCache: false },
              { withRaId: true, system, bypassCache: true },
              { withRaId: true, system: undefined, bypassCache: false },
              { withRaId: true, system: undefined, bypassCache: true },
            ]
          : []),
        ...(system
          ? [
              { withRaId: false, system, bypassCache: false },
              { withRaId: false, system, bypassCache: true },
            ]
          : []),
        // Bare title only when we have no system and no raGameId.
        ...(!system && !hasRaId
          ? [
              { withRaId: false, system: undefined, bypassCache: false },
              { withRaId: false, system: undefined, bypassCache: true },
            ]
          : []),
      ];
      for (const attempt of attempts) {
        if (cancelled || softFillGen.current !== gen) return;
        try {
          const cover = await tryMeta(attempt);
          if (!cover || skippedRef.current.has(cover)) continue;
          // When system/ra id is known, only accept RA /Images/ — reject SGDB
          // title collisions that painted wrong remake/reboot box art.
          if ((system || hasRaId) && !isRaImagesCoverUrl(cover)) continue;
          setLoaded(false);
          setSrc(cover);
          if (
            cover !== httpsArtUrl(url) &&
            isRaImagesCoverUrl(cover)
          ) {
            onCoverHealedRef.current?.(cover);
          }
          return;
        } catch {
          /* next */
        }
      }
      if (!cancelled && softFillGen.current === gen) {
        softFillExhaustedRef.current = true;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [src, loaded, url]);

  return (
    <>
      <span
        className={
          withLetterClass
            ? "profile-shelf-fallback"
            : "profile-shelf-fallback is-plain"
        }
        aria-hidden
        style={loaded && src ? { opacity: 0 } : undefined}
      >
        <Gamepad2 className="profile-shelf-fallback-icon" />
      </span>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={markLoadedIfComplete}
          key={src}
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          style={loaded ? undefined : { opacity: 0 }}
          onLoad={() => setLoaded(true)}
          onError={() => {
            skippedRef.current.add(src);
            setLoaded(false);
            setSrc(null);
          }}
        />
      ) : null}
    </>
  );
}

const TIER_ORDER: MedalTier[] = ["standard", "enhanced", "elite", "apex"];

/** Profile Medals omit weekly bounties + retired/unshipped system rows. */
const PROFILE_MEDALS_SEED = SYSTEM_MEDALS_SEED.filter(
  (m) => !isBountyCatalogMedal(m.id) && !isRetiredSystemMedal(m.id),
);

function isRaImagesCoverUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return (
      /(^|\.)retroachievements\.org$/i.test(u.hostname) &&
      /^\/Images\//i.test(u.pathname)
    );
  } catch {
    return false;
  }
}

type TabId = "overview" | "medals" | "games" | "friends";

type Props = {
  /**
   * Public handle from the route (optional). Own profile omits this.
   * When `resolveFromPath`, also read `window.location.pathname` for CF Workers SPA.
   */
  username?: string;
  /**
   * Prefer browser URL `/profile/{user}` over the static-export shell path
   * (Cloudflare 200-rewrites onto `/profile-shell` while keeping the handle in the bar).
   */
  resolveFromPath?: boolean;
  /**
   * Hint that this mount is the signed-in player's card (`/profile`).
   * Still verified against session vs loaded profile id.
   */
  isOwnProfile?: boolean;
};

type PinnedSlot = string | null;

const TABS: { id: TabId; label: string; shortLabel?: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "medals", label: "Medals" },
  { id: "games", label: "Games & Favorites", shortLabel: "Games" },
  { id: "friends", label: "Friends" },
];

/** Local fallback until Appwrite `profiles.pinned_medals` exists on Cloud. */
const PINNED_LOCAL_KEY = "vexis.profile.pinnedMedals";
const BANNER_LOCAL_KEY = "vexis.profile.bannerTheme";
const FAVORITE_LOCAL_KEY = "vexis.profile.favoriteSystem";

function slotsFromPinned(ids: string[] | null | undefined): PinnedSlot[] {
  const cleaned = (ids ?? []).filter(Boolean).slice(0, 3);
  return [cleaned[0] ?? null, cleaned[1] ?? null, cleaned[2] ?? null];
}

function readLocalPinned(userId: string): PinnedSlot[] {
  if (typeof window === "undefined") return [null, null, null];
  try {
    const raw = window.localStorage.getItem(`${PINNED_LOCAL_KEY}.${userId}`);
    if (!raw) return [null, null, null];
    const parsed = JSON.parse(raw) as PinnedSlot[];
    return slotsFromPinned(parsed.filter(Boolean) as string[]);
  } catch {
    return [null, null, null];
  }
}

function writeLocalPinned(userId: string, slots: PinnedSlot[]) {
  if (typeof window === "undefined") return;
  try {
    const ids = slots.filter((id): id is string => Boolean(id)).slice(0, 3);
    window.localStorage.setItem(
      `${PINNED_LOCAL_KEY}.${userId}`,
      JSON.stringify(ids),
    );
  } catch {
    // ignore quota / private mode
  }
}

function resolvePinnedSlots(profile: Profile): PinnedSlot[] {
  if (profile.pinned_medals?.length) {
    return slotsFromPinned(profile.pinned_medals);
  }
  return readLocalPinned(profile.user_id || profile.id);
}

function readLocalBanner(userId: string): ProfileBannerThemeId | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${BANNER_LOCAL_KEY}.${userId}`);
    return raw ? normalizeBannerTheme(raw) : null;
  } catch {
    return null;
  }
}

function writeLocalBanner(userId: string, theme: ProfileBannerThemeId) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${BANNER_LOCAL_KEY}.${userId}`, theme);
  } catch {
    /* ignore */
  }
}

function readLocalFavorite(userId: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(`${FAVORITE_LOCAL_KEY}.${userId}`);
  } catch {
    return null;
  }
}

function writeLocalFavorite(userId: string, system: string | null) {
  if (typeof window === "undefined") return;
  try {
    const key = `${FAVORITE_LOCAL_KEY}.${userId}`;
    if (!system) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, system);
  } catch {
    /* ignore */
  }
}

function formatPlayHours(playSeconds: number | null): string | null {
  if (playSeconds == null || playSeconds <= 0) return null;
  const hours = playSeconds / 3600;
  if (hours < 0.1) return "<0.1h played";
  return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h played`;
}

function formatLastPlayed(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return `Last played ${new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    })}`;
  } catch {
    return null;
  }
}

function shortConsoleBadge(system: string): string {
  const s = system.trim();
  if (!s) return "SYS";
  if (s.length <= 8) return s.toUpperCase();
  return s
    .split(/\s+/)
    .map((w) => w[0] ?? "")
    .join("")
    .slice(0, 4)
    .toUpperCase();
}

function formatMemberSince(iso?: string): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}

function formatActivityWhen(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "";
  }
}

function syncProgress(vx: number): { intoLevel: number; pct: number } {
  const intoLevel = ((vx % 250) + 250) % 250;
  return { intoLevel, pct: Math.min(100, (intoLevel / 250) * 100) };
}

function tierCounts(
  catalog: MedalCatalogEntry[],
  unlocked: Set<string>,
): Record<MedalTier, number> {
  const counts: Record<MedalTier, number> = {
    standard: 0,
    enhanced: 0,
    elite: 0,
    apex: 0,
  };
  for (const m of catalog) {
    if (unlocked.has(m.id)) counts[m.tier] += 1;
  }
  return counts;
}

function usernameFromBrowserPath(): string {
  if (typeof window === "undefined") return "";
  let raw = "";
  try {
    raw = decodeURIComponent(
      window.location.pathname.split("/profile/")[1]?.replace(/\/$/, "") || "",
    );
  } catch {
    raw =
      window.location.pathname.split("/profile/")[1]?.replace(/\/$/, "") || "";
  }
  const trimmed = raw.trim().split(/[?#]/)[0]!.trim();
  if (
    !trimmed ||
    trimmed === "_" ||
    trimmed === "profile-shell" ||
    trimmed === "shell"
  ) {
    return "";
  }
  return trimmed;
}

/**
 * Appwrite-era profile chrome (banner, stat strip, tabs, pinned showcase).
 * Data layer is Convex after the Appwrite hard-cut — JSX/layout unchanged.
 */
export default function ProfileView({
  username: usernameProp,
  resolveFromPath = false,
  isOwnProfile: isOwnProfileHint = false,
}: Props) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const updateMine = useMutation(api.profiles.updateMine);
  const setStatus = useMutation(api.profiles.setStatus);
  const linkRa = useMutation(api.profiles.linkRa);
  const unlinkRa = useMutation(api.profiles.unlinkRa);
  const syncRa = useAction(api.raSync.syncHardcoreOnLink);
  const syncRecentRa = useAction(api.raSync.syncRecentHardcore);
  const sendFriendReq = useMutation(api.friendships.sendRequest);
  const respondFriend = useMutation(api.friendships.respond);
  const cancelFriend = useMutation(api.friendships.cancel);
  const awardMedal = useMutation(api.medals.awardMedal);
  // Explicit seed only (RA link) — listCatalog already unions SYSTEM_MEDALS_SEED.
  const seedCatalog = useMutation(api.medals.seedCatalog);
  const upsertShelfGame = useMutation(api.userGames.upsert);

  const liveMe = useQuery(
    api.profiles.getMyProfile,
    isAuthenticated ? {} : "skip",
  );

  const [load, setLoad] = useState<"loading" | "ready" | "missing">("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [compareOpen, setCompareOpen] = useState(false);
  const [myMedalCount, setMyMedalCount] = useState<number | null>(null);
  const [routeUsername, setRouteUsername] = useState(() => {
    if (resolveFromPath && typeof window !== "undefined") {
      return usernameFromBrowserPath() || (usernameProp ?? "").trim();
    }
    return (usernameProp ?? "").trim();
  });
  const livePeerHandle = routeUsername.trim() || (usernameProp ?? "").trim();
  const livePeer = useQuery(
    api.profiles.getByUsername,
    isAuthenticated && livePeerHandle
      ? { username: livePeerHandle }
      : "skip",
  );

  const ownUserId = liveMe?.user_id ? String(liveMe.user_id) : null;
  const peerUserId = livePeer?.user_id ? String(livePeer.user_id) : null;
  /** Own card when no public handle; peer card once getByUsername resolves. */
  const viewingOwnData = Boolean(
    isAuthenticated &&
      ((!livePeerHandle && (isOwnProfileHint || ownUserId)) ||
        (ownUserId && peerUserId && ownUserId === peerUserId)),
  );
  const targetUserId = viewingOwnData
    ? ownUserId
    : livePeerHandle
      ? peerUserId
      : ownUserId;
  const profileQueriesReady = Boolean(
    isAuthenticated &&
      (viewingOwnData
        ? ownUserId
        : livePeerHandle
          ? livePeer !== undefined
          : ownUserId),
  );

  // Mount-scoped Convex subscriptions (live friends/requests/medals/shelf).
  // Friends stay reactive — never durable-cached (Jacob: keep social live).
  const catalogQuery = useQuery(
    api.medals.listCatalog,
    isAuthenticated ? {} : "skip",
  );
  // Always subscribe while signed in — avoid viewingOwnData race on
  // `/profile/{self}` that skipped listMine and painted empty SWR unlocks.
  const myMedalsQuery = useQuery(
    api.medals.listMine,
    isAuthenticated ? {} : "skip",
  );
  const peerMedalsQuery = useQuery(
    api.medals.listForUser,
    isAuthenticated && !viewingOwnData && targetUserId
      ? { userId: targetUserId as never }
      : "skip",
  );
  /** Own trophies always — friend medal badges fall back to viewer game_id (#262). */
  const myTrophiesQuery = useQuery(
    api.medals.listMyTrophies,
    isAuthenticated ? {} : "skip",
  );
  const peerTrophiesQuery = useQuery(
    api.medals.listTrophiesForUser,
    isAuthenticated && !viewingOwnData && targetUserId
      ? { userId: targetUserId as never }
      : "skip",
  );
  const friendsMineQuery = useQuery(
    api.friendships.listMine,
    isAuthenticated ? {} : "skip",
  );
  const friendsPeerQuery = useQuery(
    api.friendships.listForUser,
    isAuthenticated && !viewingOwnData && targetUserId
      ? { userId: targetUserId as never }
      : "skip",
  );
  /** Own shelf always — friend badges reuse shared covers/titles when peer shelf misses. */
  const shelfMineQuery = useQuery(
    api.userGames.listMine,
    isAuthenticated ? { limit: 24 } : "skip",
  );
  const shelfPeerQuery = useQuery(
    api.userGames.listForUser,
    isAuthenticated && !viewingOwnData && targetUserId
      ? { userId: targetUserId as never, limit: 24 }
      : "skip",
  );
  /** Public routes wait one tick for window.location (CF Workers SPA). */
  const [pathReady, setPathReady] = useState(
    () => !resolveFromPath || typeof window !== "undefined",
  );
  const [tab, setTab] = useState<TabId>("overview");
  const [catalog, setCatalog] = useState<MedalCatalogEntry[]>([]);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => new Set());
  const [unlockCounts, setUnlockCounts] = useState<Map<string, number>>(
    () => new Map(),
  );
  const [userMedals, setUserMedals] = useState<UserMedal[]>([]);
  /** RA trophies — badge_url drives MedalBadge art (desktop parity). */
  const [trophies, setTrophies] = useState<UserTrophy[]>([]);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  /** Incoming pending requests addressed to the signed-in user (own profile). */
  const [incomingRequests, setIncomingRequests] = useState<FriendRow[]>([]);
  const [outgoingPending, setOutgoingPending] = useState<FriendRow[]>([]);
  const [shelfGames, setShelfGames] = useState<UserGameShelfItem[]>([]);
  /** Viewer shelf while on a friend Profile (cover/title fallback for badges). */
  const [viewerShelfGames, setViewerShelfGames] = useState<UserGameShelfItem[]>(
    [],
  );
  /** Worker durable-cache enrich for RA game ids missing from shelves. */
  const [medalBadgeEnrichByRa, setMedalBadgeEnrichByRa] = useState(
    () => new Map<number, MedalGameBadgeMeta>(),
  );
  const [friendSearch, setFriendSearch] = useState("");
  const [inviteUsername, setInviteUsername] = useState("");
  const [pinned, setPinned] = useState<PinnedSlot[]>([null, null, null]);
  const [editShowcase, setEditShowcase] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editBanner, setEditBanner] =
    useState<ProfileBannerThemeId>("indigo-horizon");
  const [editFavorite, setEditFavorite] = useState("");
  const [editFrame, setEditFrame] = useState<AvatarFrameId>("default");
  const [editSigTitle, setEditSigTitle] = useState("");
  const [editSigCover, setEditSigCover] = useState("");
  const [editAvatar, setEditAvatar] = useState<AvatarOption | null>(null);
  const [raUsername, setRaUsername] = useState("");
  const [raApiKey, setRaApiKey] = useState("");
  const [raHint, setRaHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState(false);
  const [friendTagHint, setFriendTagHint] = useState<string | null>(null);
  const [friendAction, setFriendAction] = useState<string | null>(null);
  const [bannerTheme, setBannerTheme] =
    useState<ProfileBannerThemeId>("indigo-horizon");
  const [favoriteSystem, setFavoriteSystem] = useState<string | null>(null);
  const [viewerFriends, setViewerFriends] = useState<FriendRow[]>([]);

  const username = routeUsername.trim() || undefined;
  const isOwn = Boolean(
    (isOwnProfileHint && !username) ||
      (session?.profile &&
        profile &&
        (session.profile.user_id === profile.user_id ||
          session.profile.id === profile.id)),
  );

  /** Stub for Appwrite useMedalUnlock toast chrome (Convex awards are fire-and-forget). */
  const medals = useMemo(
    () => ({
      catalog,
      unlockedIds,
      currentToast: null as null | {
        medal: MedalCatalogEntry;
        vx_score: number;
        sync_level: number;
      },
      refresh: async () => undefined,
      dismissToast: () => undefined,
    }),
    [catalog, unlockedIds],
  );

  // Keep CF Workers SPA handle in sync (pathname prop can be /profile-shell).
  useEffect(() => {
    if (!resolveFromPath) {
      setRouteUsername((usernameProp ?? "").trim());
      setPathReady(true);
      return;
    }
    const fromBrowser = usernameFromBrowserPath();
    setRouteUsername(fromBrowser || (usernameProp ?? "").trim());
    setPathReady(true);
  }, [resolveFromPath, usernameProp]);

  const applyFriendRows = useCallback(
    (rows: FriendRow[], ownId: string | null, viewingOwn: boolean) => {
      setFriends(rows.filter((f) => f.friendship.status === "accepted"));
      if (viewingOwn && ownId) {
        setIncomingRequests(
          rows.filter(
            (f) =>
              f.friendship.status === "pending" &&
              f.friendship.addressee_id === ownId,
          ),
        );
        setOutgoingPending(
          rows.filter(
            (f) =>
              f.friendship.status === "pending" &&
              f.friendship.requester_id === ownId,
          ),
        );
        setViewerFriends(rows);
      } else {
        setIncomingRequests([]);
        setOutgoingPending([]);
      }
    },
    [],
  );

  // Cache catalog when present — no auto-seed; listCatalog unions system seed.
  useEffect(() => {
    if (!isAuthenticated || catalogQuery === undefined) return;
    if (catalogQuery.length > 0) {
      writeDurableJson("medalCatalog", catalogQuery as MedalCatalogEntry[]);
    }
  }, [isAuthenticated, catalogQuery]);

  // Own-profile SWR first paint (keyed by userId — never cross-user).
  useEffect(() => {
    if (!ownUserId || !viewingOwnData) return;
    if (profile) return;
    const cached = readOwnProfileSwr<Profile>(ownUserId);
    if (!cached || cached.user_id !== ownUserId) return;
    setProfile(cached);
    setPinned(resolvePinnedSlots(cached));
    setBannerTheme(
      normalizeBannerTheme(
        cached.banner_theme || readLocalBanner(cached.user_id),
      ),
    );
    setFavoriteSystem(
      cached.favorite_system || readLocalFavorite(cached.user_id),
    );
    const medalsCached = readOwnMedalsSwr<{
      catalog: MedalCatalogEntry[];
      unlocked: string[];
      medals: UserMedal[];
      trophies: UserTrophy[];
    }>(ownUserId);
    if (medalsCached?.catalog?.length) {
      // Prefer catalog paint from SWR; only apply unlock ids when non-empty so
      // a prior auth-race empty write cannot flash every Medal as locked.
      setCatalog(medalsCached.catalog);
      const unlocked = new Set(medalsCached.unlocked ?? []);
      if (unlocked.size > 0) {
        setUnlockedIds(unlocked);
        setUserMedals(medalsCached.medals ?? []);
        setTrophies(medalsCached.trophies ?? []);
      }
    } else {
      const durableCat = readDurableJson<MedalCatalogEntry[]>("medalCatalog");
      if (durableCat?.length) setCatalog(durableCat);
    }
  }, [ownUserId, viewingOwnData, profile]);

  // Live medals/catalog from mount-scoped useQuery (overwrites SWR).
  // null = Convex auth not ready — never paint that as zero unlocks.
  useEffect(() => {
    if (!isAuthenticated || !profileQueriesReady) return;
    const catRaw =
      (catalogQuery as MedalCatalogEntry[] | undefined) ??
      readDurableJson<MedalCatalogEntry[]>("medalCatalog") ??
      [];
    const ownedRaw = viewingOwnData ? myMedalsQuery : peerMedalsQuery;
    const trophyRaw = viewingOwnData ? myTrophiesQuery : peerTrophiesQuery;
    if (
      ownedRaw === undefined ||
      ownedRaw === null ||
      trophyRaw === undefined ||
      trophyRaw === null
    ) {
      return;
    }
    const owned = (
      ownedRaw as Array<Parameters<typeof mapConvexUserMedal>[0]>
    ).map(mapConvexUserMedal);
    const peerTrophies = (
      trophyRaw as Array<Parameters<typeof mapConvexTrophy>[0]>
    ).map(mapConvexTrophy);
    const unlocked = unlockIdsFromMedalsAndTrophies(
      owned.map((m) => m.medal_id),
      peerTrophies,
    );
    for (const id of [...unlocked]) {
      if (isBountyCatalogMedal(id)) unlocked.delete(id);
    }
    // Same catalog union as desktop AccountScreen — system OS rows never drop
    // out of Unlocked/Locked when Convex medals_catalog is RA-heavy.
    const base = withSystemMedalSeed(
      catRaw.length ? catRaw : [],
      PROFILE_MEDALS_SEED,
    );
    const nextCatalog = buildViewedUserMedalCatalog(
      base,
      unlocked,
      peerTrophies,
      PROFILE_MEDALS_SEED,
    );
    const vx = Number(
      (liveMe as { vx_score?: number } | null | undefined)?.vx_score ?? 0,
    );
    // Auth flake / empty listMine while profile still has VX — keep prior unlock
    // paint and skip empty SWR write (never flash cloud awards as locked).
    if (unlocked.size === 0 && vx > 0) {
      setCatalog(nextCatalog);
      setTrophies(peerTrophies);
      return;
    }
    setCatalog(nextCatalog);
    setUserMedals(owned);
    setTrophies(peerTrophies);
    setUnlockedIds(unlocked);
    if (viewingOwnData && ownUserId) {
      writeOwnMedalsSwr(ownUserId, {
        catalog: nextCatalog,
        unlocked: [...unlocked],
        medals: owned,
        trophies: peerTrophies,
      });
    }
  }, [
    isAuthenticated,
    profileQueriesReady,
    viewingOwnData,
    ownUserId,
    catalogQuery,
    myMedalsQuery,
    peerMedalsQuery,
    myTrophiesQuery,
    peerTrophiesQuery,
    liveMe,
  ]);

  // Live friends / requests — Convex subscription only (no local durable cache).
  useEffect(() => {
    if (!isAuthenticated) {
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingPending([]);
      setViewerFriends([]);
      return;
    }
    if (friendsMineQuery === undefined) return;
    const viewerRows = (
      friendsMineQuery as Array<Parameters<typeof mapConvexFriendRow>[0]>
    ).map(mapConvexFriendRow);
    if (viewingOwnData) {
      applyFriendRows(viewerRows, ownUserId, true);
      return;
    }
    setViewerFriends(viewerRows);
    if (friendsPeerQuery === undefined) return;
    const peerRows = (
      friendsPeerQuery as Array<Parameters<typeof mapConvexFriendRow>[0]>
    ).map(mapConvexFriendRow);
    applyFriendRows(peerRows, ownUserId, false);
  }, [
    isAuthenticated,
    viewingOwnData,
    ownUserId,
    friendsMineQuery,
    friendsPeerQuery,
    applyFriendRows,
  ]);

  // Shelf — mount-scoped useQuery (covers enriched locally, not re-fetched from Convex).
  useEffect(() => {
    if (!isAuthenticated) {
      setShelfGames([]);
      setViewerShelfGames([]);
      return;
    }
    let cancelled = false;

    const mapRows = (raw: unknown) =>
      (raw as Array<Parameters<typeof mapConvexShelfRow>[0]>).map(
        mapConvexShelfRow,
      );

    const persistOwnCovers = (
      before: UserGameShelfItem[],
      after: UserGameShelfItem[],
    ) => {
      if (!viewingOwnData || !ownUserId) return;
      for (let i = 0; i < after.length; i++) {
        const prev = before[i];
        const next = after[i];
        if (!prev || !next) continue;
        const cover = httpsArtUrl(next.cover_art_url);
        if (!cover || !isRaImagesCoverUrl(cover)) continue;
        const prevCover = httpsArtUrl(prev.cover_art_url);
        // Skip only when Convex already holds the same RA /Images/ URL.
        if (prevCover && isRaImagesCoverUrl(prevCover) && prevCover === cover) {
          continue;
        }
        void upsertShelfGame({
          gameId: next.id,
          title: next.title,
          consoleSystem: next.console_system,
          coverArtUrl: cover,
        }).catch(() => {
          /* display still works; Convex write is best-effort */
        });
      }
    };

    /** Keep Overview soft-filled RA covers across Convex shelf re-emits. */
    const mergeKeptCovers = (
      incoming: UserGameShelfItem[],
      prev: UserGameShelfItem[],
    ) => {
      if (!prev.length) return incoming;
      const kept = new Map(
        prev
          .map((g) => {
            const cover = httpsArtUrl(g.cover_art_url);
            return cover && isRaImagesCoverUrl(cover)
              ? ([g.id, cover] as const)
              : null;
          })
          .filter((row): row is readonly [string, string] => row != null),
      );
      if (!kept.size) return incoming;
      return incoming.map((g) => {
        const fresh = httpsArtUrl(g.cover_art_url);
        if (fresh && isRaImagesCoverUrl(fresh)) return g;
        const prior = kept.get(g.id);
        return prior ? { ...g, cover_art_url: prior } : g;
      });
    };

    if (viewingOwnData) {
      if (shelfMineQuery === undefined) return;
      const shelf = mapRows(shelfMineQuery);
      setShelfGames((prev) => mergeKeptCovers(shelf, prev));
      setViewerShelfGames([]);
      void enrichShelfCovers(shelf, {
        clients: null,
        userId: ownUserId,
        persist: false,
      }).then((filled) => {
        if (cancelled) return;
        setShelfGames((prev) => mergeKeptCovers(filled, prev));
        persistOwnCovers(shelf, filled);
      });
    } else {
      if (shelfPeerQuery === undefined) return;
      const peerShelf = mapRows(shelfPeerQuery);
      setShelfGames((prev) => mergeKeptCovers(peerShelf, prev));
      void enrichShelfCovers(peerShelf, {
        clients: null,
        userId: null,
        persist: false,
      }).then((filled) => {
        if (!cancelled) setShelfGames((prev) => mergeKeptCovers(filled, prev));
      });
      if (shelfMineQuery !== undefined) {
        const mine = mapRows(shelfMineQuery);
        setViewerShelfGames((prev) => mergeKeptCovers(mine, prev));
        void enrichShelfCovers(mine, {
          clients: null,
          userId: ownUserId,
          persist: false,
        }).then((filled) => {
          if (cancelled) return;
          setViewerShelfGames((prev) => mergeKeptCovers(filled, prev));
          persistOwnCovers(mine, filled);
        });
      }
    }

    return () => {
      cancelled = true;
    };
  }, [
    isAuthenticated,
    viewingOwnData,
    ownUserId,
    shelfMineQuery,
    shelfPeerQuery,
    upsertShelfGame,
  ]);

  // Head-to-head: reuse live mine count (no imperative listMine).
  useEffect(() => {
    if (!compareOpen || !session?.user.$id || isOwn) {
      if (isOwn) setMyMedalCount(unlockedIds.size);
      return;
    }
    if (myMedalsQuery === undefined || myMedalsQuery === null) {
      // Auth not ready — leave null rather than flash 0.
      setMyMedalCount(null);
      return;
    }
    setMyMedalCount(
      (myMedalsQuery as Array<{ medal_id: string }>).length,
    );
  }, [compareOpen, session?.user?.$id, isOwn, unlockedIds.size, myMedalsQuery]);

  // Profile card from liveMe / livePeer — no imperative getMyProfile / getByUsername.
  useEffect(() => {
    if (!pathReady || authLoading) return;

    if (!isAuthenticated) {
      setSession(null);
      setProfile(null);
      setFriends([]);
      setIncomingRequests([]);
      setOutgoingPending([]);
      setViewerFriends([]);
      setShelfGames([]);
      setCatalog([]);
      setUserMedals([]);
      setTrophies([]);
      setUnlockedIds(new Set());
      setLoad("ready");
      return;
    }

    if (liveMe === undefined) return;
    const me = profileFromConvex(liveMe as ConvexPublicProfile | null);
    const sess = me ? authSessionFromConvexProfile(me) : null;
    setSession(sess);

    const handle =
      (resolveFromPath ? usernameFromBrowserPath() : "") ||
      routeUsername.trim() ||
      (usernameProp ?? "").trim();

    if (handle) {
      if (livePeer === undefined) return;
      const found = profileFromConvex(livePeer as ConvexPublicProfile | null);
      if (!found) {
        setLoad("missing");
        return;
      }
      setProfile(found);
      setPinned(resolvePinnedSlots(found));
      setBannerTheme(
        normalizeBannerTheme(
          found.banner_theme || readLocalBanner(found.user_id),
        ),
      );
      setFavoriteSystem(
        found.favorite_system || readLocalFavorite(found.user_id),
      );
      if (sess?.user.$id && found.user_id === sess.user.$id) {
        writeOwnProfileSwr(found.user_id, found);
      }
      setLoad("ready");
      return;
    }

    if (!sess?.profile) {
      setProfile(null);
      setLoad("ready");
      return;
    }

    setProfile(sess.profile);
    setPinned(resolvePinnedSlots(sess.profile));
    setBannerTheme(
      normalizeBannerTheme(
        sess.profile.banner_theme || readLocalBanner(sess.profile.user_id),
      ),
    );
    setFavoriteSystem(
      sess.profile.favorite_system || readLocalFavorite(sess.profile.user_id),
    );
    writeOwnProfileSwr(sess.profile.user_id, sess.profile);
    setLoad("ready");
  }, [
    pathReady,
    authLoading,
    isAuthenticated,
    liveMe,
    livePeer,
    routeUsername,
    resolveFromPath,
    usernameProp,
  ]);

  // Unlock rarity counts optional (D1 snapshot may be empty post-cutover).
  useEffect(() => {
    setUnlockCounts(new Map());
  }, [profile?.user_id]);

  const display =
    profile?.display_name || profile?.username || session?.user.name || "Player";
  const handle = profile?.username ? `@${profile.username}` : null;

  // Convex profiles.vx_score is SoT (includes bounty awards). Do not recompute
  // from Profile Medals — that set strips bounty-* and drifted under the navbar.
  const vx = Math.max(
    0,
    Number(
      (isOwn
        ? (liveMe as { vx_score?: number } | null | undefined)?.vx_score
        : (livePeer as { vx_score?: number } | null | undefined)?.vx_score) ??
        profile?.vx_score ??
        0,
    ),
  );
  const sync = Math.max(
    1,
    Number(
      (isOwn
        ? (liveMe as { sync_level?: number } | null | undefined)?.sync_level
        : (livePeer as { sync_level?: number } | null | undefined)?.sync_level) ??
        profile?.sync_level ??
        computeSyncLevel(vx),
    ),
  );
  const progress = syncProgress(vx);

  const tiers = useMemo(
    () => tierCounts(catalog, unlockedIds),
    [catalog, unlockedIds],
  );

  const presence = useMemo(
    () =>
      profile
        ? resolvePresence(profile)
        : {
            status: "offline" as ProfileStatus,
            current_game_title: null,
            current_console: null,
            stale: false,
          },
    [profile],
  );

  // Merge live Convex presence (and light fields) into the one-shot profile card.
  // Must include updated_at (last_seen) — resolvePresence ages Online→Away→Offline from it.
  useEffect(() => {
    const raw = isOwn ? liveMe : livePeer;
    if (!raw || !profile) return;
    const live = profileFromConvex(raw as ConvexPublicProfile);
    if (!live || live.user_id !== profile.user_id) return;
    if (
      live.status === profile.status &&
      live.current_game_title === profile.current_game_title &&
      live.current_console === profile.current_console &&
      live.updated_at === profile.updated_at &&
      live.ra_username === profile.ra_username &&
      live.vx_score === profile.vx_score &&
      live.sync_level === profile.sync_level
    ) {
      return;
    }
    setProfile((p) =>
      p && p.user_id === live.user_id
        ? {
            ...p,
            status: live.status,
            current_game_title: live.current_game_title,
            current_console: live.current_console,
            updated_at: live.updated_at,
            ra_username: live.ra_username,
            vx_score: live.vx_score,
            sync_level: live.sync_level,
          }
        : p,
    );
    if (isOwn) {
      setSession((s) =>
        s?.profile && s.profile.user_id === live.user_id
          ? {
              ...s,
              profile: {
                ...s.profile,
                status: live.status,
                current_game_title: live.current_game_title,
                current_console: live.current_console,
                updated_at: live.updated_at,
                ra_username: live.ra_username,
                vx_score: live.vx_score,
                sync_level: live.sync_level,
              },
            }
          : s,
      );
    }
  }, [isOwn, liveMe, livePeer, profile]);

  // Own profile: clear sticky in_game when display considers it stale.
  useEffect(() => {
    if (!profile || !isOwn || !presence.stale) return;
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        await setStatus({
          status: "online",
          currentGameTitle: null,
          currentConsole: null,
        });
        if (cancelled) return;
        setProfile((p) =>
          p
            ? {
                ...p,
                status: "online",
                current_game_title: null,
                current_console: null,
              }
            : p,
        );
        setSession((s) =>
          s?.profile
            ? {
                ...s,
                profile: {
                  ...s.profile,
                  status: "online",
                  current_game_title: null,
                  current_console: null,
                },
              }
            : s,
        );
      } catch {
        /* best-effort — layout ConvexCompanionPresence also writes */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile, isOwn, presence.stale, setStatus]);

  const recentActivity = useMemo(() => {
    const rows = [...userMedals]
      .sort((a, b) => {
        const ta = Date.parse(a.unlocked_at || "") || 0;
        const tb = Date.parse(b.unlocked_at || "") || 0;
        return tb - ta;
      })
      .slice(0, 8)
      .map((um) => {
        const medal = catalog.find((c) => c.id === um.medal_id);
        return { um, medal };
      })
      .filter((row) => row.medal);
    return rows;
  }, [userMedals, catalog]);

  /**
   * Soft-fill badge PNGs when Convex `badge_url` is null and this browser has
   * no RA progress last-good (common on a fresh desktop PC). Idle Worker fetch
   * only — no `fresh=1`. Cap games to protect Free-tier.
   */
  const [raBadgeHealByMedalId, setRaBadgeHealByMedalId] = useState<
    Record<string, string>
  >({});
  const raBadgeHealAttemptedRef = useRef(new Set<number>());
  const raBadgeHealProfileKey = viewingOwnData
    ? ownUserId || "own"
    : targetUserId || livePeerHandle || "peer";
  useEffect(() => {
    raBadgeHealAttemptedRef.current = new Set();
    setRaBadgeHealByMedalId({});
  }, [raBadgeHealProfileKey]);

  /** Viewer trophy game_id by RA achievement — friend rows often omit game_id. */
  const viewerTrophyGameIdByAch = useMemo(() => {
    if (viewingOwnData) {
      return buildViewerTrophyGameIdByAch(trophies);
    }
    const rows =
      (myTrophiesQuery as Array<{
        ra_achievement_id: number;
        game_id: string | null;
      }> | undefined) ?? [];
    return buildViewerTrophyGameIdByAch(rows);
  }, [viewingOwnData, trophies, myTrophiesQuery]);

  useEffect(() => {
    const raUser =
      profile?.ra_username?.trim() ||
      session?.profile?.ra_username?.trim() ||
      "";
    if (!raUser || trophies.length === 0) return;
    const origin = workerOrigin();
    if (!origin) return;

    const preferUnlockedBadge = (raw: string | null | undefined) => {
      const healed = healRaBadgeArtUrl(raw);
      if (!healed) return null;
      // Unlocked medals should paint the earned PNG, not the grey `_lock` art.
      return healed.replace(/_lock(\.png)(?=$|\?)/i, "$1");
    };

    /** Shelf RA ids — when Convex trophies omit game_id, still soft-fill badges. */
    const shelfRaIds: number[] = [];
    const seenShelf = new Set<number>();
    const shelfPool = viewingOwnData
      ? shelfGames
      : [...shelfGames, ...viewerShelfGames];
    for (const g of shelfPool) {
      const raw =
        g.ra_game_id != null
          ? g.ra_game_id
          : /^\d+$/.test(g.id)
            ? Number(g.id)
            : null;
      const canon = canonicalizeRaGameId(raw);
      if (canon == null || seenShelf.has(canon)) continue;
      seenShelf.add(canon);
      shelfRaIds.push(canon);
    }

    const missingByGame = new Map<number, number[]>();
    const orphanAchIds: number[] = [];
    const seedFromLast: Record<string, string> = {};

    const considerGame = (raGameId: number, achId: number) => {
      const last = readRaProgressLastGood({
        username: raUser,
        raGameId,
      });
      const fromLast = preferUnlockedBadge(
        (last?.badges || []).find((b) => Math.floor(Number(b.id)) === achId)
          ?.badgeUrl,
      );
      if (fromLast) {
        seedFromLast[`ra-${achId}`] = fromLast;
        return true;
      }
      if (raBadgeHealAttemptedRef.current.has(raGameId)) return false;
      const list = missingByGame.get(raGameId) ?? [];
      list.push(achId);
      missingByGame.set(raGameId, list);
      return false;
    };

    for (const t of trophies) {
      if (t.ra_achievement_id == null) continue;
      const medalId = `ra-${t.ra_achievement_id}`;
      if (preferUnlockedBadge(t.badge_url) || raBadgeHealByMedalId[medalId]) {
        continue;
      }
      // Peer rows / older imports often omit game_id — join via viewer map.
      const gameId = (
        resolveMedalGameId(t, viewerTrophyGameIdByAch) ||
        ""
      ).trim();
      if (/^\d+$/.test(gameId)) {
        const raGameId = canonicalizeRaGameId(Number(gameId));
        if (raGameId != null) {
          considerGame(raGameId, t.ra_achievement_id);
          continue;
        }
      }
      // No game_id: try last-good across shelf games, else queue orphan scan.
      let seeded = false;
      for (const raGameId of shelfRaIds) {
        const last = readRaProgressLastGood({
          username: raUser,
          raGameId,
        });
        const fromLast = preferUnlockedBadge(
          (last?.badges || []).find(
            (b) => Math.floor(Number(b.id)) === t.ra_achievement_id,
          )?.badgeUrl,
        );
        if (fromLast) {
          seedFromLast[medalId] = fromLast;
          seeded = true;
          break;
        }
      }
      if (!seeded) orphanAchIds.push(t.ra_achievement_id);
    }

    if (Object.keys(seedFromLast).length > 0) {
      setRaBadgeHealByMedalId((prev) => ({ ...seedFromLast, ...prev }));
    }

    // Prefer known missing games; fill remaining cap with shelf RA ids for orphans.
    const gameIds: number[] = [];
    for (const id of missingByGame.keys()) {
      if (gameIds.length >= 5) break;
      gameIds.push(id);
    }
    if (orphanAchIds.length > 0) {
      for (const id of shelfRaIds) {
        if (gameIds.length >= 5) break;
        if (gameIds.includes(id) || raBadgeHealAttemptedRef.current.has(id)) {
          continue;
        }
        gameIds.push(id);
        missingByGame.set(id, [
          ...(missingByGame.get(id) ?? []),
          ...orphanAchIds,
        ]);
      }
    }
    if (gameIds.length === 0) return;
    for (const id of gameIds) raBadgeHealAttemptedRef.current.add(id);

    let cancelled = false;
    void (async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        gameIds.map(async (raGameId) => {
          try {
            const progress = await fetchRaProgressCached(origin, {
              username: raUser,
              raGameId,
              // Idle / display heal only — never storm fresh=1.
              fresh: false,
            });
            if (cancelled || !progress?.badges?.length) return;
            const wanted = new Set(missingByGame.get(raGameId) ?? []);
            for (const badge of progress.badges) {
              const achId = Math.floor(Number(badge.id));
              if (!wanted.has(achId)) continue;
              const healed = preferUnlockedBadge(badge.badgeUrl);
              if (healed) next[`ra-${achId}`] = healed;
            }
          } catch {
            /* paint-only */
          }
        }),
      );
      if (cancelled || Object.keys(next).length === 0) return;
      setRaBadgeHealByMedalId((prev) => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
    // raBadgeHealByMedalId intentionally omitted — attempted set is the guard.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    trophies,
    viewerTrophyGameIdByAch,
    shelfGames,
    viewerShelfGames,
    viewingOwnData,
    profile?.ra_username,
    session?.profile?.ra_username,
    raBadgeHealProfileKey,
  ]);

  /** `ra-{id}` → RetroAchievements badge CDN URL (same map as desktop Profile). */
  const medalImageById = useMemo(() => {
    const preferUnlockedBadge = (raw: string | null | undefined) => {
      const healed = healRaBadgeArtUrl(raw);
      if (!healed) return null;
      return healed.replace(/_lock(\.png)(?=$|\?)/i, "$1");
    };
    const users = [
      profile?.ra_username?.trim(),
      session?.profile?.ra_username?.trim(),
    ].filter(Boolean) as string[];
    const shelfRaIds: number[] = [];
    const seenShelf = new Set<number>();
    const shelfPool = viewingOwnData
      ? shelfGames
      : [...shelfGames, ...viewerShelfGames];
    for (const g of shelfPool) {
      const raw =
        g.ra_game_id != null
          ? g.ra_game_id
          : /^\d+$/.test(g.id)
            ? Number(g.id)
            : null;
      const canon = canonicalizeRaGameId(raw);
      if (canon == null || seenShelf.has(canon)) continue;
      seenShelf.add(canon);
      shelfRaIds.push(canon);
    }
    // Soft-fill first; Convex trophy badge_url always wins (desktop parity).
    const map: Record<string, string> = { ...raBadgeHealByMedalId };
    for (const t of trophies) {
      if (t.ra_achievement_id == null) continue;
      const medalId = `ra-${t.ra_achievement_id}`;
      const healed = preferUnlockedBadge(t.badge_url);
      if (healed) {
        map[medalId] = healed;
        continue;
      }
      if (map[medalId]) continue;
      // Paint-only: last-good RA progress when Convex trophy lacks badge_url.
      const gameId = (
        resolveMedalGameId(t, viewerTrophyGameIdByAch) ||
        ""
      ).trim();
      const candidateGames: number[] = [];
      if (/^\d+$/.test(gameId)) {
        const raGameId = canonicalizeRaGameId(Number(gameId));
        if (raGameId != null) candidateGames.push(raGameId);
      } else {
        candidateGames.push(...shelfRaIds);
      }
      outer: for (const raGameId of candidateGames) {
        for (const user of users) {
          const last = readRaProgressLastGood({
            username: user,
            raGameId,
          });
          const badge = (last?.badges || []).find(
            (b) => Math.floor(Number(b.id)) === t.ra_achievement_id,
          );
          const fromProgress = preferUnlockedBadge(badge?.badgeUrl);
          if (fromProgress) {
            map[medalId] = fromProgress;
            break outer;
          }
        }
      }
    }
    return map;
  }, [
    trophies,
    viewerTrophyGameIdByAch,
    shelfGames,
    viewerShelfGames,
    viewingOwnData,
    profile?.ra_username,
    session?.profile?.ra_username,
    raBadgeHealByMedalId,
  ]);

  /** Peer shelf first, then viewer shelf — same join order as desktop friend Profile. */
  const medalBadgeShelves = useMemo(() => {
    if (viewingOwnData || viewerShelfGames.length === 0) return shelfGames;
    const seen = new Set(shelfGames.map((g) => g.id));
    const merged = shelfGames.slice();
    for (const g of viewerShelfGames) {
      if (seen.has(g.id)) continue;
      seen.add(g.id);
      merged.push(g);
    }
    return merged;
  }, [viewingOwnData, shelfGames, viewerShelfGames]);

  /** Paint-only RA progress titles (localStorage last-good / peek) before Worker. */
  const medalBadgePeekByRa = useMemo(() => {
    const map = new Map<number, MedalGameBadgeMeta>();
    const users = [
      profile?.ra_username?.trim(),
      session?.profile?.ra_username?.trim(),
    ].filter(Boolean) as string[];
    const consider = (raw: string | null | undefined) => {
      const id = (raw || "").trim();
      if (!/^\d+$/.test(id)) return;
      const canon = canonicalizeRaGameId(Number(id));
      if (canon == null || map.has(canon)) return;
      let title: string | null = null;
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
      if (!title) {
        const any = peekRaProgressTitleByGameId(canon);
        if (any) title = gameDisplayTitle(any);
      }
      if (title) map.set(canon, { title, cover: null });
    };
    for (const t of trophies) {
      consider(resolveMedalGameId(t, viewerTrophyGameIdByAch));
    }
    for (const m of catalog) {
      if (m.unlock_type === "game") consider(m.game_id);
    }
    return map;
  }, [
    trophies,
    catalog,
    viewerTrophyGameIdByAch,
    profile?.ra_username,
    session?.profile?.ra_username,
  ]);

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

  // Soft-fill game badge meta for RA ids missing from shelves (durable Worker cache).
  const medalBadgeEnrichAttemptedRef = useRef(new Set<number>());
  const medalBadgeProfileKey = viewingOwnData
    ? ownUserId || "own"
    : targetUserId || livePeerHandle || "peer";
  useEffect(() => {
    medalBadgeEnrichAttemptedRef.current = new Set();
    setMedalBadgeEnrichByRa(new Map());
  }, [medalBadgeProfileKey]);
  const missingRaGameIdsKey = medalGameBadgeMaps.missingRaGameIds.join(",");
  useEffect(() => {
    if (tab !== "medals") return;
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
  }, [tab, missingRaGameIdsKey, medalBadgeProfileKey]);

  const relation = useMemo(() => {
    if (!profile || !session) return null;
    const uid = profile.user_id;
    return viewerFriends.find(
      (f) =>
        f.peerUserId === uid ||
        f.friendship.addressee_id === uid ||
        f.friendship.requester_id === uid,
    );
  }, [viewerFriends, profile, session]);

  function openEdit() {
    if (!profile) return;
    setEditName(profile.display_name || profile.username || "");
    setEditBio(profile.bio || "");
    setEditBanner(bannerTheme);
    setEditFavorite(favoriteSystem || "");
    const nextFrame = normalizeAvatarFrame(profile.avatar_frame);
    const level = profile.sync_level ?? 1;
    setEditFrame(
      avatarFrameUnlocked(nextFrame, level, {
        hasApexMedal: unlockedIds.has(PIONEER_MEDAL_ID),
      })
        ? nextFrame
        : "default",
    );
    setEditSigTitle(profile.signature_game_title || "");
    setEditSigCover(profile.signature_game_cover || "");
    setEditAvatar(null);
    setRaUsername(profile.ra_username || "");
    setRaApiKey("");
    setRaHint(null);
    setError(null);
    setEditOpen(true);
  }

  async function onLinkRa(e: FormEvent) {
    e.preventDefault();
    if (!profile || !isOwn) return;
    const name = raUsername.trim() || profile.ra_username || "";
    if (!name) {
      setRaHint("Enter a RetroAchievements username.");
      return;
    }
    const existing = (profile.ra_username || "").trim();
    if (
      existing &&
      existing.toLowerCase() !== name.toLowerCase()
    ) {
      setRaHint(
        "Unlink your current RetroAchievements account before linking a different one.",
      );
      return;
    }
    setBusy(true);
    setRaHint(null);
    setError(null);
    try {
      await seedCatalog({}).catch(() => undefined);
      const linkedRaw = await linkRa({
        raUsername: name,
        raApiKey: raApiKey.trim() || undefined,
      });
      const linked = profileFromConvex(linkedRaw as ConvexPublicProfile);
      if (linked) {
        setProfile(linked);
        setSession((s) => (s ? { ...s, profile: linked } : s));
        setRaUsername(linked.ra_username || name);
      }
      const sync = await syncRa({});
      if (!sync.ok) {
        setRaHint(
          sync.error || "RA linked but no hardcore unlocks imported yet",
        );
      } else {
        setRaHint(
          `RA linked. Imported ${sync.scanned} hardcore unlocks ` +
            `(${sync.awarded} new, ${sync.alreadyHad} already had) → ${sync.vx_score} VX`,
        );
        if (linked) {
          setProfile({
            ...linked,
            vx_score: sync.vx_score,
            sync_level: sync.sync_level,
          });
          setSession((s) =>
            s
              ? {
                  ...s,
                  profile: {
                    ...linked,
                    vx_score: sync.vx_score,
                    sync_level: sync.sync_level,
                  },
                }
              : s,
          );
        }
        // Medals/trophies refresh via mount-scoped useQuery invalidation.
      }
      setRaApiKey("");
    } catch (err) {
      setRaHint(formatSocialError(err, "Could not link RetroAchievements"));
    } finally {
      setBusy(false);
    }
  }

  async function onUnlinkRa() {
    if (!profile || !isOwn) return;
    setBusy(true);
    setRaHint(null);
    setError(null);
    try {
      const clearedRaw = await unlinkRa({});
      const cleared = profileFromConvex(clearedRaw as ConvexPublicProfile);
      if (cleared) {
        setProfile(cleared);
        setSession((s) => (s ? { ...s, profile: cleared } : s));
      }
      setRaUsername("");
      setRaApiKey("");
      setRaHint("RetroAchievements unlinked.");
    } catch (err) {
      setRaHint(formatSocialError(err, "Could not unlink RetroAchievements"));
    } finally {
      setBusy(false);
    }
  }

  // Own profile: reconcile local with cloud first (never flash 1 over cloud 5),
  // then bump; sync ≤1/day when cloud is stale or local is ahead.
  useEffect(() => {
    if (!isOwn || !session?.user?.$id || !profile) return;
    const local = reconcilePlayStreakWithCloud(
      readLocalPlayStreak(session.user.$id),
      profile,
    );
    writeLocalPlayStreak(session.user.$id, local);
    const cloudDays = Math.max(0, Math.floor(Number(profile.play_streak_days ?? 0)));
    const needsDateSync = shouldSyncPlayStreak(
      profile.last_active_date,
      local.last_active_date,
    );
    const needsLift = local.play_streak_days > cloudDays;
    if (!needsDateSync && !needsLift) {
      return;
    }
    if (local.play_streak_days < cloudDays) {
      return;
    }
    let cancelled = false;
    void updateMine({
      playStreakDays: local.play_streak_days,
      lastActiveDate: local.last_active_date,
    })
      .then((raw) => {
        if (cancelled) return;
        const next = profileFromConvex(raw as ConvexPublicProfile);
        if (!next) return;
        setProfile(next);
        setSession((s) => (s ? { ...s, profile: next } : s));
      })
      .catch(() => {
        /* ignore */
      });
    return () => {
      cancelled = true;
    };
    // Re-run when cloud streak hydrates so cold local cannot stick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isOwn,
    session?.user?.$id,
    profile?.user_id,
    profile?.play_streak_days,
    profile?.last_active_date,
  ]);

  // Light hardcore re-sync so web-only linkers pick up new unlocks without re-Link.
  useEffect(() => {
    if (!isOwn || !profile?.ra_username?.trim() || !session?.user?.$id) return;
    const storageKey = `vexis:ra-recent-sync:${session.user.$id}`;
    const minGapMs = 6 * 60 * 60 * 1000;
    try {
      const last = Number(localStorage.getItem(storageKey) || "0");
      if (Number.isFinite(last) && Date.now() - last < minGapMs) return;
    } catch {
      /* ignore quota / private mode */
    }
    let cancelled = false;
    void syncRecentRa({ recentDays: 14 })
      .then((sync) => {
        if (cancelled || !sync.ok) return;
        try {
          localStorage.setItem(storageKey, String(Date.now()));
        } catch {
          /* ignore */
        }
        if (sync.awarded > 0) {
          setProfile((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              vx_score: sync.vx_score,
              sync_level: sync.sync_level,
            };
          });
          setSession((s) => {
            if (!s?.profile) return s;
            return {
              user: s.user,
              profile: {
                ...s.profile,
                vx_score: sync.vx_score,
                sync_level: sync.sync_level,
              },
            };
          });
          // Medals refresh via useQuery invalidation after syncRecent.
        }
      })
      .catch(() => {
        /* ignore — soft catch-up */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- throttle per own profile visit
  }, [isOwn, profile?.ra_username, session?.user?.$id]);

  // Lock page scroll while Edit Profile modal is open (drawer owns the only scroll).
  useEffect(() => {
    if (!editOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [editOpen]);

  async function saveEdit() {
    if (!profile || !session) return;
    setBusy(true);
    setError(null);
    try {
      const name = editName.trim();
      const bio = editBio.trim().slice(0, 280);
      const fav = editFavorite.trim() || null;
      const theme = normalizeBannerTheme(editBanner);

      const retentionPatch = {
        avatar_frame: resolvePersistedAvatarFrame(
          editFrame,
          profile.sync_level ?? 1,
          { hasApexMedal: unlockedIds.has(PIONEER_MEDAL_ID) },
        ),
        signature_game_title: editSigTitle.trim() || null,
        signature_game_cover: editSigCover.trim() || null,
      };

      let avatarUrl: string | undefined;
      if (editAvatar) {
        avatarUrl = canonicalPoolAvatarSrc(editAvatar.id);
      }

      const raw = await updateMine({
        displayName: name || profile.display_name,
        bio: bio || null,
        bannerTheme: theme,
        favoriteSystem: fav,
        avatarFrame: retentionPatch.avatar_frame,
        signatureGameTitle: retentionPatch.signature_game_title,
        signatureGameCover: retentionPatch.signature_game_cover,
        ...(avatarUrl !== undefined ? { avatarUrl } : {}),
      });
      const next = profileFromConvex(raw as ConvexPublicProfile);
      if (!next) throw new Error("Could not save profile");

      writeLocalBanner(profile.user_id, theme);
      writeLocalFavorite(profile.user_id, fav);
      setBannerTheme(theme);
      setFavoriteSystem(fav);

      if (avatarUrl) {
        try {
          await awardMedal({ medalId: "sys_set_avatar" });
        } catch {
          /* non-blocking */
        }
      }
      if (name || bio) {
        try {
          await awardMedal({ medalId: "sys_profile_bio" });
        } catch {
          /* non-blocking */
        }
      }

      setProfile({
        ...next,
        banner_theme: theme,
        favorite_system: fav,
        avatar_frame: retentionPatch.avatar_frame,
        signature_game_title: retentionPatch.signature_game_title,
        signature_game_cover: retentionPatch.signature_game_cover,
      });
      setSession({
        user: session.user,
        profile: {
          ...next,
          banner_theme: theme,
          favorite_system: fav,
          avatar_frame: retentionPatch.avatar_frame,
          signature_game_title: retentionPatch.signature_game_title,
          signature_game_cover: retentionPatch.signature_game_cover,
        },
      });
      // Medals refresh via mount-scoped useQuery.
      setEditOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setBusy(false);
    }
  }

  async function shareLink() {
    if (!profile?.username) return;
    const url = `${window.location.origin}/profile/${encodeURIComponent(profile.username)}`;
    try {
      await copyText(url);
      setShareHint("Profile link copied to clipboard");
      setShareToast(true);
    } catch {
      setShareHint(url);
      setShareToast(false);
    }
    window.setTimeout(() => {
      setShareHint(null);
      setShareToast(false);
    }, 2800);
  }

  async function copyFriendTag() {
    if (!profile) return;
    const tag = formatFriendTag(profile.username, profile.user_id);
    try {
      await copyText(tag);
      setFriendTagHint("Friend Tag copied");
    } catch {
      setFriendTagHint(tag);
    }
    window.setTimeout(() => setFriendTagHint(null), 2400);
  }

  async function handleAddFriend() {
    if (!session?.user.$id || !profile?.username) return;
    setBusy(true);
    setFriendAction(null);
    try {
      await sendFriendReq({ addresseeUsername: profile.username });
      setFriendAction("Request sent");
      // Friends/requests stay live via friendships.listMine useQuery.
      try {
        await awardMedal({ medalId: "sys_first_friend" });
      } catch {
        /* non-blocking */
      }
    } catch (err) {
      setFriendAction(formatSocialError(err, "Could not send friend request"));
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondFriend(
    friendshipId: string,
    status: "accepted" | "blocked",
  ) {
    if (!session?.user.$id) return;
    setBusy(true);
    setFriendAction(null);
    try {
      await respondFriend({
        friendshipId: friendshipId as never,
        status,
      });
      setFriendAction(
        status === "accepted" ? "Friend request accepted" : "Request declined",
      );
      if (status === "accepted") {
        try {
          await awardMedal({ medalId: "sys_first_friend" });
        } catch {
          /* non-blocking */
        }
      }
    } catch (err) {
      setFriendAction(
        formatSocialError(err, "Could not update friend request"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelFriend(friendshipId: string) {
    if (!session?.user.$id) return;
    setBusy(true);
    setFriendAction(null);
    try {
      await cancelFriend({ friendshipId: friendshipId as never });
      setFriendAction("Friend request cancelled");
    } catch (err) {
      setFriendAction(
        formatSocialError(err, "Could not cancel friend request"),
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleInviteByUsername(e: FormEvent) {
    e.preventDefault();
    if (!session?.user.$id || !isOwn) return;
    const name = inviteUsername.trim();
    if (name.length < 3) return;
    setBusy(true);
    setFriendAction(null);
    try {
      await sendFriendReq({ addresseeUsername: name });
      setInviteUsername("");
      setFriendAction("Friend request sent");
      try {
        await awardMedal({ medalId: "sys_first_friend" });
      } catch {
        /* non-blocking */
      }
    } catch (err) {
      setFriendAction(formatSocialError(err, "Could not send friend request"));
    } finally {
      setBusy(false);
    }
  }

  const incomingOnThisProfile =
    relation?.friendship.status === "pending" &&
    session &&
    relation.friendship.addressee_id === session.user.$id;

  async function setPinnedSlot(index: number, medalId: string | null) {
    if (!profile || !isOwn || !session) return;
    const next = [...pinned] as PinnedSlot[];
    next[index] = medalId;
    // Avoid duplicates across slots
    for (let i = 0; i < next.length; i++) {
      if (i !== index && next[i] && next[i] === medalId) next[i] = null;
    }
    setPinned(next);
    const ids = next.filter((id): id is string => Boolean(id)).slice(0, 3);
    setPinBusy(true);
    try {
      const raw = await updateMine({ pinnedMedals: ids });
      const updated = profileFromConvex(raw as ConvexPublicProfile);
      if (updated) {
        setProfile(updated);
        setSession({ user: session.user, profile: updated });
      }
      writeLocalPinned(profile.user_id, next);
    } catch {
      writeLocalPinned(profile.user_id, next);
    } finally {
      setPinBusy(false);
    }
  }

  const filteredFriends = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    if (!q) return friends;
    return friends.filter((f) => {
      const name =
        f.peer?.display_name || f.peer?.username || f.peerUserId || "";
      return name.toLowerCase().includes(q);
    });
  }, [friends, friendSearch]);

  const squadPreview = friends.slice(0, 6);

  const overviewShelf = useMemo(
    () => shelfGames.slice(0, 4),
    [shelfGames],
  );
  const favoriteShelf = useMemo(
    () => shelfGames.filter((g) => g.favorite),
    [shelfGames],
  );
  const recentShelf = useMemo(
    () =>
      shelfGames
        .filter((g) => g.last_played_at)
        .sort((a, b) =>
          (b.last_played_at ?? "").localeCompare(a.last_played_at ?? ""),
        ),
    [shelfGames],
  );

  const friendTag = profile
    ? formatFriendTag(profile.username, profile.user_id)
    : "";
  const showFounder = profile ? isVexisFounder(profile) : false;
  const avatarSrc = profile?.avatar_url
    ? resolveAvatarSrc(profile.avatar_url)
    : null;
  const signatureCover = useMemo(() => {
    // Heal mangled RA covers so the wash layer never 404s (same /Images/ path as shelf).
    const raw = resolveSignatureGameCover({
      signatureCover: profile?.signature_game_cover,
      signatureTitle: profile?.signature_game_title,
      shelf: shelfGames,
    });
    return httpsArtUrl(raw);
  }, [
    profile?.signature_game_cover,
    profile?.signature_game_title,
    shelfGames,
  ]);

  if (!pathReady || load === "loading") {
    return (
      <SiteChrome active="profile">
        <div className="profile-page flex flex-1 items-center justify-center px-5 py-24 text-[#94A3B8]">
          Loading profile…
        </div>
      </SiteChrome>
    );
  }

  if (load === "missing") {
    return (
      <SiteChrome active="profile">
        <div className="profile-page mx-auto max-w-lg px-5 py-24 text-center">
          <h1
            className="text-2xl font-bold text-[#F8FAFC]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Player not found
          </h1>
          <p className="mt-3 text-sm text-[#94A3B8]">
            That username isn’t on Vexis yet.
          </p>
          <Link href="/" className="vx-cta mt-8 inline-flex">
            Back home
          </Link>
        </div>
      </SiteChrome>
    );
  }

  if (!session) {
    const returnPath =
      username
        ? `/profile/${encodeURIComponent(username)}`
        : "/profile";
    const loginHref = `/login?next=${encodeURIComponent(returnPath)}`;
    return (
      <SiteChrome active="profile">
        <div className="profile-page mx-auto max-w-lg px-5 py-24 text-center">
          <h1
            className="text-2xl font-bold text-[#F8FAFC]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {username
              ? "Sign in to view this profile"
              : "Sign in to view your profile"}
          </h1>
          <p className="mt-3 text-sm text-[#94A3B8]">
            {username
              ? "Profiles, Medals, and presence are for signed-in players."
              : "Your gamer card, Medals, and Sync Level live here."}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href={loginHref} className="vx-cta inline-flex">
              Sign in
            </Link>
            <Link href="/signup" className="vx-ghost inline-flex">
              Create account
            </Link>
          </div>
        </div>
      </SiteChrome>
    );
  }

  if (!profile) {
    return (
      <SiteChrome active="profile">
        <div className="profile-page mx-auto max-w-lg px-5 py-24 text-center">
          <h1
            className="text-2xl font-bold text-[#F8FAFC]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Profile not ready
          </h1>
          <p className="mt-3 text-sm text-[#94A3B8]">
            No profile document yet. Sign up creates one; existing accounts may
            need a one-time create from desktop.
          </p>
        </div>
      </SiteChrome>
    );
  }

  const status = presence.status;
  const statusLine = presenceChromeLabel(profile, { density: "long" });

  const tabCount = (id: TabId): number | null => {
    if (id === "medals") return unlockedIds.size;
    if (id === "games") return shelfGames.length;
    if (id === "friends") return friends.length;
    return null;
  };

  return (
    <SiteChrome active="profile">
      <div className="profile-page">
        {/* Full-bleed Signature stage — cover sits under avatar + entire hero. */}
        <div
          className={`profile-hero-stage theme-indigo-horizon${signatureCover ? " has-signature" : ""}`}
          data-theme="indigo-horizon"
        >
          <div className="profile-banner" aria-hidden>
            {signatureCover ? (
              <div
                className="profile-banner-signature"
                style={{
                  backgroundImage: `url(${JSON.stringify(signatureCover)})`,
                }}
              />
            ) : null}
            <div className="profile-banner-pattern" />
            <div className="profile-banner-wash" />
            <div className="profile-banner-glow" />
          </div>

          <div className="profile-hero-inner mx-auto max-w-5xl px-4 sm:px-5 md:px-8">
            <div className="profile-hero">
              <div className="profile-avatar-wrap">
                {/* Tight circle for status perimeter — glow lives on the wrap. */}
                <div className="profile-avatar-core">
                  <VexisAvatar /* pragma: allowlist secret */
                    src={avatarSrc}
                    fallbackSrc={DEFAULT_POOL_AVATAR}
                    name={display}
                    size={96}
                    glow
                    frameId={profile.avatar_frame}
                    className="profile-avatar"
                    alt={`${display} avatar`}
                    showStatus
                    status={status}
                  />
                </div>
              </div>

              <div className="profile-hero-identity min-w-0 flex-1">
                <h1
                  className="profile-hero-name text-2xl font-bold text-white leading-tight"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {display}
                </h1>
                <div className="profile-hero-subrow" title={statusLine}>
                  {handle ? (
                    <span className="profile-hero-handle font-mono text-sm text-[#A5B4FC]">
                      {handle}
                    </span>
                  ) : null}
                  {handle ? (
                    <span className="profile-hero-subsep" aria-hidden>
                      ·
                    </span>
                  ) : null}
                  <span className="profile-hero-presence text-sm text-[#94A3B8]">
                    {statusLine}
                  </span>
                </div>
                <p className="profile-hero-bio max-w-xl text-sm leading-relaxed text-[#94A3B8]">
                  {profile.bio?.trim() ||
                    (isOwn
                      ? "Add a short bio so friends know your vibe."
                      : "No bio yet.")}
                </p>
                {(showFounder ||
                  favoriteSystem ||
                  profile.created_at ||
                  (profile.play_streak_days ?? 0) > 0) && (
                  <div className="profile-flair-row" aria-label="Profile flair">
                    {showFounder ? (
                      <span className="profile-flair-chip is-founder">
                        {"Vexis Founder" /* pragma: allowlist secret */}
                      </span>
                    ) : null}
                    <span className="profile-flair-chip is-system">
                      {favoriteSystem
                        ? `${favoriteSystem} • Member since ${formatMemberSince(profile.created_at)}`
                        : `Member since ${formatMemberSince(profile.created_at)}`}
                    </span>
                    {(profile.play_streak_days ?? 0) > 0 ? (
                      <span
                        className="profile-flair-chip is-streak"
                        aria-label={`${profile.play_streak_days}-day play streak`}
                      >
                        <Flame
                          className="profile-flair-streak-icon"
                          aria-hidden
                        />
                        {profile.play_streak_days}-Day Streak
                      </span>
                    ) : null}
                  </div>
                )}
                {(shareHint || friendAction || error) && (
                  <p className="profile-hero-status text-sm text-[#A5B4FC]" role="status">
                    {error ? (
                      <span className="text-[#FF4D6A]">{error}</span>
                    ) : null}
                    {!shareToast ? shareHint : null}
                    {friendAction}
                  </p>
                )}
              </div>

              <div className="profile-hero-actions">
                <div className="profile-hero-actions-primary">
                  {isOwn ? (
                    <button
                      type="button"
                      className="vx-cta"
                      onClick={openEdit}
                    >
                      Edit Profile & Avatar
                    </button>
                  ) : session ? (
                    <>
                      {relation?.friendship.status === "accepted" ? (
                        <details className="profile-friends-menu">
                          <summary className="profile-ghost-btn">
                            Friends
                            <ChevronDown
                              className="profile-friends-chevron"
                              aria-hidden
                            />
                          </summary>
                          <div className="profile-friends-menu-panel">
                            <button
                              type="button"
                              className="profile-friends-menu-item"
                              disabled={busy}
                              onClick={() =>
                                void handleRespondFriend(
                                  relation.friendship.id,
                                  "blocked",
                                )
                              }
                            >
                              Remove friend
                            </button>
                          </div>
                        </details>
                      ) : incomingOnThisProfile && relation ? (
                        <>
                          <button
                            type="button"
                            className="vx-cta"
                            disabled={busy}
                            onClick={() =>
                              void handleRespondFriend(
                                relation.friendship.id,
                                "accepted",
                              )
                            }
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="profile-ghost-btn"
                            disabled={busy}
                            onClick={() =>
                              void handleRespondFriend(
                                relation.friendship.id,
                                "blocked",
                              )
                            }
                          >
                            Decline
                          </button>
                        </>
                      ) : relation?.friendship.status === "pending" &&
                        relation.friendship.requester_id ===
                          session.user.$id ? (
                        <button
                          type="button"
                          className="profile-ghost-btn"
                          disabled={busy}
                          onClick={() =>
                            void handleCancelFriend(relation.friendship.id)
                          }
                        >
                          Cancel request
                        </button>
                      ) : relation?.friendship.status === "pending" ? (
                        <span className="profile-ghost-btn is-static">
                          Request pending
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="vx-cta"
                          onClick={handleAddFriend}
                          disabled={busy}
                        >
                          Add Friend
                        </button>
                      )}
                      <Link
                        href={`/messages?peer=${encodeURIComponent(profile.user_id)}`}
                        className="vx-cta"
                      >
                        Message
                      </Link>
                      <button
                        type="button"
                        className="profile-ghost-btn"
                        onClick={() => setCompareOpen(true)}
                      >
                        Compare
                      </button>
                    </>
                  ) : (
                    <Link href="/" className="vx-cta">
                      Sign in to connect
                    </Link>
                  )}
                  <button
                    type="button"
                    className="profile-share-btn"
                    onClick={() => void shareLink()}
                    disabled={!profile.username}
                    aria-label="Share profile link"
                    title="Share profile link"
                  >
                    <Share2 className="h-4 w-4" aria-hidden />
                    <span className="profile-share-btn-label">Share</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-5 md:px-8">
          {/* Stat HUD — uniform cards matching mock */}
          <div
            className="profile-stat-strip profile-stat-strip--cards"
            role="group"
            aria-label="Player stats"
          >
            <div className="profile-stat-cell profile-stat-vx">
              <p className="profile-stat-label !m-0">Total VX</p>
              <p className="profile-stat-value tabular-nums">{vx}</p>
            </div>

            <div className="profile-stat-cell profile-stat-sync">
              <p className="profile-stat-label !m-0">
                Sync Level{" "}
                <span className="profile-stat-sync-lv">LV. {sync}</span>
              </p>
              <div className="profile-stat-sync-bar" aria-hidden>
                <div
                  className="profile-stat-sync-bar-fill"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
              <p className="profile-stat-sync-meta tabular-nums">
                {progress.intoLevel} / 250 VX
              </p>
            </div>

            <button
              type="button"
              className="profile-stat-cell profile-stat-tiers text-left transition hover:bg-white/[0.03] cursor-pointer"
              onClick={() => setTab("medals")}
              aria-label="View Medal tiers"
            >
              <p className="profile-stat-label !m-0">Medal Tiers</p>
              <div className="profile-stat-tier-row">
                {TIER_ORDER.map((t) => (
                  <span
                    key={t}
                    className={`profile-stat-tier-box is-tier-${t}`}
                    title={`${tiers[t]} ${t}`}
                  >
                    <span className="profile-stat-tier-name">
                      {MEDAL_TIER_SHORT[t]}
                    </span>
                    <span className="profile-stat-tier-count tabular-nums">
                      {tiers[t]}
                    </span>
                  </span>
                ))}
              </div>
            </button>

            <button
              type="button"
              className="profile-stat-cell profile-stat-friends text-left transition hover:bg-white/[0.03] cursor-pointer"
              onClick={() => setTab("friends")}
              aria-label="View Friends"
            >
              <p className="profile-stat-label !m-0">Friends</p>
              <p className="profile-stat-value tabular-nums">{friends.length}</p>
            </button>

            <button
              type="button"
              className="profile-stat-cell profile-stat-games text-left transition hover:bg-white/[0.03] cursor-pointer"
              onClick={() => setTab("games")}
              aria-label="View Games and Favorites"
            >
              <p className="profile-stat-label !m-0">Synced Games</p>
              <p className="profile-stat-value tabular-nums">
                {shelfGames.length}
              </p>
            </button>
          </div>

          {/* Tabs — shared track + raised active pill */}
          <div className="profile-tabs-track">
            <div
              className="profile-tabs"
              role="tablist"
              aria-label="Profile sections"
            >
            {TABS.map((t) => {
              const count = tabCount(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  aria-label={t.label}
                  className={`profile-tab${tab === t.id ? " is-active" : ""}`}
                  onClick={() => setTab(t.id)}
                >
                  {t.shortLabel ? (
                    <>
                      <span className="profile-tab-label-long">{t.label}</span>
                      <span className="profile-tab-label-short">
                        {t.shortLabel}
                      </span>
                    </>
                  ) : (
                    t.label
                  )}
                  {count != null ? (
                    <span
                      className="profile-tab-count"
                      aria-label={`${count} ${t.label}`}
                    >
                      {count}
                    </span>
                  ) : null}
                  {t.id === "friends" &&
                  isOwn &&
                  incomingRequests.length > 0 ? (
                    <span
                      className="profile-tab-badge"
                      aria-label={`${incomingRequests.length} incoming friend requests`}
                    >
                      {incomingRequests.length}
                    </span>
                  ) : null}
                </button>
              );
            })}
            </div>
          </div>

          <div className="profile-tab-panel" role="tabpanel">
            {tab === "overview" && (
              <section>
                <div className="profile-pinned-header">
                  <h2
                    className="text-lg font-bold text-[#F8FAFC]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Pinned showcase
                  </h2>
                  {isOwn ? (
                    <button
                      type="button"
                      className="profile-ghost-btn"
                      onClick={() => setEditShowcase((v) => !v)}
                      disabled={pinBusy}
                    >
                      {editShowcase ? "Done" : "Edit Showcase"}
                    </button>
                  ) : null}
                </div>
                <div className="profile-pinned-grid">
                  {pinned.map((medalId, i) => {
                    const medal =
                      medalId && !isBountyCatalogMedal(medalId)
                        ? catalog.find((m) => m.id === medalId)
                        : null;
                    const empty = !medal;
                    const tierColor = medal
                      ? MEDAL_TIER_COLORS[medal.tier]
                      : undefined;
                    return (
                      <div
                        key={i}
                        className={`profile-pinned-slot${empty ? " is-empty" : ""}${
                          medal ? ` is-tier-${medal.tier}` : ""
                        }`}
                        style={
                          tierColor
                            ? ({
                                "--medal-tier": tierColor,
                              } as CSSProperties)
                            : undefined
                        }
                      >
                        {medal ? (
                          <>
                            <MedalBadge
                              medalId={medal.id}
                              iconName={medal.icon_name}
                              tier={medal.tier}
                              size={22}
                              className="profile-pinned-icon"
                              imageSrc={medalImageById[medal.id]}
                              fallbackImageSrc={medalCoverById[medal.id]}
                            />
                            <div className="profile-pinned-copy">
                              <p className="profile-pinned-title">
                                {medal.title}
                              </p>
                              <p className="profile-pinned-meta">
                                {medal.vx_value} VX • {medal.tier}
                              </p>
                            </div>
                          </>
                        ) : isOwn ? (
                          <button
                            type="button"
                            className="profile-pinned-add"
                            onClick={() => setEditShowcase(true)}
                            aria-label={`Add pinned Medal to slot ${i + 1}`}
                          >
                            <span className="profile-pinned-plus" aria-hidden>
                              +
                            </span>
                            <span>Add Medal</span>
                          </button>
                        ) : (
                          <p className="text-sm text-[#94A3B8]">Empty slot</p>
                        )}
                        {isOwn && editShowcase && (
                          <select
                            className="profile-pinned-select"
                            value={medalId ?? ""}
                            onChange={(e) =>
                              void setPinnedSlot(i, e.target.value || null)
                            }
                            aria-label={`Pinned Medal slot ${i + 1}`}
                            disabled={pinBusy}
                          >
                            <option value="">— empty —</option>
                            {[...unlockedIds].map((id) => {
                              const m = catalog.find((c) => c.id === id);
                              if (!m) return null;
                              return (
                                <option key={id} value={id}>
                                  {m.title}
                                </option>
                              );
                            })}
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="profile-shelf-block">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2
                        className="text-lg font-bold text-[#F8FAFC]"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        Games & Favorites
                      </h2>
                    </div>
                    {isOwn && (
                      <button
                        type="button"
                        className="profile-ghost-btn"
                        onClick={() => setTab("games")}
                      >
                        View all
                      </button>
                    )}
                  </div>
                  {overviewShelf.length === 0 ? (
                    <div className="profile-empty mt-4 profile-shelf-empty">
                      <p className="font-semibold text-[#F8FAFC]">
                        No favorites or recent plays yet
                      </p>
                      <p className="mt-1 text-sm text-[#94A3B8]">
                        {isOwn
                          ? "Favorite or launch any game in your Vexis Windows console to showcase it here."
                          : "This player has not synced favorites or recent plays."}
                      </p>
                      {isOwn && (
                        <Link
                          href="/setup"
                          className="vx-cta mt-4 inline-flex !px-3.5 !py-2 !text-[0.78rem]"
                        >
                          Open Setup Guide
                        </Link>
                      )}
                    </div>
                  ) : (
                    <ul className="profile-shelf-row">
                      {overviewShelf.map((g) => {
                        const hours = formatPlayHours(g.play_seconds);
                        const last = formatLastPlayed(g.last_played_at);
                        return (
                          <li key={g.id} className="profile-shelf-card">
                            <div className="profile-shelf-cover" aria-hidden>
                              <ShelfCoverThumb
                                url={g.cover_art_url}
                                title={g.title}
                                consoleSystem={g.console_system}
                                raGameId={g.ra_game_id}
                                withLetterClass
                                onCoverHealed={(cover) => {
                                  setShelfGames((prev) =>
                                    prev.map((row) =>
                                      row.id === g.id
                                        ? { ...row, cover_art_url: cover }
                                        : row,
                                    ),
                                  );
                                  if (isOwn) {
                                    void upsertShelfGame({
                                      gameId: g.id,
                                      title: g.title,
                                      consoleSystem: g.console_system,
                                      coverArtUrl: cover,
                                    }).catch(() => undefined);
                                  }
                                }}
                              />
                              <span className="profile-shelf-console">
                                {shortConsoleBadge(g.console_system)}
                              </span>
                            </div>
                            <p className="profile-shelf-title">{g.title}</p>
                            <p className="profile-shelf-hours">
                              {g.favorite
                                ? hours || last || "Favorite"
                                : hours || last || "Recently played"}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="profile-overview-grid">
                  <div className="profile-overview-activity">
                    <h3
                      className="text-base font-bold text-[#F8FAFC]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Recent Activity
                    </h3>
                    <p className="mt-1 text-sm text-[#94A3B8]">
                      Latest Medal unlocks and milestones.
                    </p>
                    {recentActivity.length === 0 ? (
                      <div className="profile-empty mt-4">
                        No unlocks yet
                        {isOwn ? " — boot the console or set an avatar." : "."}
                      </div>
                    ) : (
                      <ul className="profile-activity-list">
                        {recentActivity.map(({ um, medal }) => (
                          <li key={um.id} className="profile-activity-row">
                            <MedalBadge
                              medalId={medal!.id}
                              iconName={medal!.icon_name}
                              tier={medal!.tier}
                              size={16}
                              className="profile-activity-badge"
                              imageSrc={medalImageById[medal!.id]}
                              fallbackImageSrc={medalCoverById[medal!.id]}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold text-[#F8FAFC]">
                                Unlocked {medal!.title}
                              </span>
                              <span className="font-mono text-xs text-[#94A3B8]">
                                +{medal!.vx_value} VX
                                {um.unlocked_at
                                  ? ` · ${formatActivityWhen(um.unlocked_at)}`
                                  : ""}
                              </span>
                            </span>
                          </li>
                        ))}
                        {profile.created_at && (
                          <li className="profile-activity-row is-milestone">
                            <span className="profile-activity-milestone" aria-hidden>
                              ◆
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block font-semibold text-[#F8FAFC]">
                                Joined Vexis
                              </span>
                              <span className="font-mono text-xs text-[#94A3B8]">
                                {formatActivityWhen(profile.created_at)}
                              </span>
                            </span>
                          </li>
                        )}
                      </ul>
                    )}
                  </div>

                  <div className="profile-overview-squad">
                    <h3
                      className="text-base font-bold text-[#F8FAFC]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Squad
                    </h3>
                    <p className="mt-1 text-sm text-[#94A3B8]">
                      Friends on this card.
                    </p>
                    {squadPreview.length === 0 ? (
                      <div className="profile-empty mt-4 profile-squad-empty">
                        <p className="font-semibold text-[#F8FAFC]">
                          Build Your Squad
                        </p>
                        <p className="mt-1 text-sm text-[#94A3B8]">
                          Share your Friend Tag so others can add you.
                        </p>
                        {isOwn && friendTag ? (
                          <div className="profile-friend-tag-block">
                            <button
                              type="button"
                              className="profile-friend-tag"
                              onClick={() => void copyFriendTag()}
                              title="Copy Friend Tag"
                            >
                              {friendTag}
                            </button>
                            {friendTagHint && (
                              <p className="profile-friend-tag-hint" role="status">
                                {friendTagHint}
                              </p>
                            )}
                            <button
                              type="button"
                              className="vx-cta mt-3 !px-3.5 !py-2 !text-[0.78rem]"
                              onClick={() => setTab("friends")}
                            >
                              Find Friends
                            </button>
                          </div>
                        ) : isOwn ? (
                          <button
                            type="button"
                            className="vx-cta mt-4 !px-3.5 !py-2 !text-[0.78rem]"
                            onClick={() => setTab("friends")}
                          >
                            Find Friends
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <ul className="profile-squad-list">
                        {squadPreview.map((f) => {
                          const peer = f.peer;
                          const name =
                            peer?.display_name || peer?.username || "Player";
                          const href = peer?.username
                            ? `/profile/${encodeURIComponent(peer.username)}`
                            : undefined;
                          const squadStatus = displayPresenceStatus(peer);
                          const row = (
                            <>
                              <VexisAvatar
                                src={peer?.avatar_url ? resolveAvatarSrc(peer.avatar_url) : null}
                                name={name}
                                size="md"
                                status={squadStatus}
                                showStatus
                                frameId={peer?.avatar_frame}
                                className="profile-friend-avatar"
                              />
                              <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#F8FAFC]">
                                {name}
                              </span>
                            </>
                          );
                          return (
                            <li key={f.friendship.id}>
                              {href ? (
                                <Link href={href} className="profile-squad-row">
                                  {row}
                                </Link>
                              ) : (
                                <div className="profile-squad-row">{row}</div>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {isOwn && squadPreview.length > 0 && (
                      <button
                        type="button"
                        className="profile-ghost-btn mt-3 w-full"
                        onClick={() => setTab("friends")}
                      >
                        Find Friends
                      </button>
                    )}
                  </div>
                </div>
              </section>
            )}

            {tab === "medals" && (
              <MedalsShowcase
                catalog={catalog}
                unlockedIds={unlockedIds}
                unlockCountsByMedalId={unlockCounts}
                imageByMedalId={medalImageById}
                coverByMedalId={medalCoverById}
                gameTitleByMedalId={medalGameTitleById}
              />
            )}

            {tab === "games" && (
              <section>
                <h2
                  className="text-lg font-bold text-[#F8FAFC]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Games & Favorites
                </h2>
                <p className="mt-1 text-sm text-[#94A3B8]">
                  Cloud favorites and recent plays from desktop, with scraped
                  covers when available. Personal ROM files stay on desktop.
                </p>
                {shelfGames.length === 0 ? (
                  <div className="profile-empty mt-6 profile-shelf-empty">
                    <p className="font-semibold text-[#F8FAFC]">
                      {isOwn
                        ? "Nothing synced yet"
                        : "No favorites or recent plays"}
                    </p>
                    <p className="mt-1 text-sm text-[#94A3B8]">
                      {isOwn
                        ? "Favorite or launch any game in your Vexis Windows console to showcase it here."
                        : "This player has not synced favorites or recent plays."}
                    </p>
                    {isOwn && (
                      <Link
                        href="/setup"
                        className="vx-cta mt-4 inline-flex !px-3.5 !py-2 !text-[0.78rem]"
                      >
                        Open Setup Guide
                      </Link>
                    )}
                  </div>
                ) : (
                  <div className="mt-6 space-y-8">
                    <div>
                      <h3
                        className="text-base font-bold text-[#F8FAFC]"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        Favorites
                      </h3>
                      {favoriteShelf.length === 0 ? (
                        <div className="profile-empty mt-3">
                          {isOwn
                            ? "No favorites synced yet."
                            : "No favorites on this profile."}
                        </div>
                      ) : (
                        <ul className="profile-games-grid mt-3">
                          {favoriteShelf.map((g) => (
                            <li key={`fav-${g.id}`} className="profile-game-card">
                              <div className="profile-game-cover" aria-hidden>
                                <ShelfCoverThumb
                                  url={g.cover_art_url}
                                  title={g.title}
                                  consoleSystem={g.console_system}
                                  raGameId={g.ra_game_id}
                                  onCoverHealed={(cover) => {
                                    setShelfGames((prev) =>
                                      prev.map((row) =>
                                        row.id === g.id
                                          ? { ...row, cover_art_url: cover }
                                          : row,
                                      ),
                                    );
                                    if (isOwn) {
                                      void upsertShelfGame({
                                        gameId: g.id,
                                        title: g.title,
                                        consoleSystem: g.console_system,
                                        coverArtUrl: cover,
                                      }).catch(() => undefined);
                                    }
                                  }}
                                />
                              </div>
                              <div>
                                <p className="profile-game-title">{g.title}</p>
                                <p className="profile-game-sys">
                                  {g.console_system}
                                  {formatPlayHours(g.play_seconds)
                                    ? ` · ${formatPlayHours(g.play_seconds)}`
                                    : ""}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <h3
                        className="text-base font-bold text-[#F8FAFC]"
                        style={{ fontFamily: "var(--font-display)" }}
                      >
                        Recent
                      </h3>
                      {recentShelf.length === 0 ? (
                        <div className="profile-empty mt-3">
                          {isOwn
                            ? "No recent plays synced yet."
                            : "No recent plays on this profile."}
                        </div>
                      ) : (
                        <ul className="profile-games-grid mt-3">
                          {recentShelf.map((g) => (
                            <li
                              key={`recent-${g.id}`}
                              className="profile-game-card"
                            >
                              <div className="profile-game-cover" aria-hidden>
                                <ShelfCoverThumb
                                  url={g.cover_art_url}
                                  title={g.title}
                                  consoleSystem={g.console_system}
                                  raGameId={g.ra_game_id}
                                  onCoverHealed={(cover) => {
                                    setShelfGames((prev) =>
                                      prev.map((row) =>
                                        row.id === g.id
                                          ? { ...row, cover_art_url: cover }
                                          : row,
                                      ),
                                    );
                                    if (isOwn) {
                                      void upsertShelfGame({
                                        gameId: g.id,
                                        title: g.title,
                                        consoleSystem: g.console_system,
                                        coverArtUrl: cover,
                                      }).catch(() => undefined);
                                    }
                                  }}
                                />
                              </div>
                              <div>
                                <p className="profile-game-title">{g.title}</p>
                                <p className="profile-game-sys">
                                  {g.console_system}
                                  {formatLastPlayed(g.last_played_at)
                                    ? ` · ${formatLastPlayed(g.last_played_at)}`
                                    : ""}
                                </p>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {tab === "friends" && (
              <section>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      className="text-lg font-bold text-[#F8FAFC]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Friends
                    </h2>
                    <p className="mt-1 text-sm text-[#94A3B8]">
                      {isOwn
                        ? "Incoming requests, invite by username, and your friends list."
                        : "Public friend count; list shown when readable."}
                    </p>
                  </div>
                  <label className="block">
                    <span className="sr-only">Search friends</span>
                    <input
                      type="search"
                      value={friendSearch}
                      onChange={(e) => setFriendSearch(e.target.value)}
                      placeholder="Search friends"
                      className="profile-search"
                    />
                  </label>
                </div>

                {isOwn && (
                  <form
                    className="profile-friend-invite"
                    onSubmit={(e) => void handleInviteByUsername(e)}
                  >
                    <label className="block min-w-0 flex-1">
                      <span className="profile-friend-invite-label">
                        Invite by username
                      </span>
                      <input
                        type="text"
                        value={inviteUsername}
                        onChange={(e) => setInviteUsername(e.target.value)}
                        placeholder="player_two"
                        minLength={3}
                        required
                        className="profile-search"
                        autoComplete="off"
                      />
                    </label>
                    <button
                      type="submit"
                      className="vx-cta"
                      disabled={busy || inviteUsername.trim().length < 3}
                    >
                      Send request
                    </button>
                  </form>
                )}

                {isOwn && incomingRequests.length > 0 && (
                  <div className="mt-8">
                    <h3
                      className="text-base font-bold text-[#F8FAFC]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Incoming requests
                      <span className="profile-friend-count">
                        {incomingRequests.length}
                      </span>
                    </h3>
                    <ul className="profile-friends-list">
                      {incomingRequests.map((f) => {
                        const peer = f.peer;
                        const name =
                          peer?.display_name || peer?.username || "Player";
                        return (
                          <li key={f.friendship.id}>
                            <div className="profile-friend-row is-request">
                              <VexisAvatar
                                src={peer?.avatar_url ? resolveAvatarSrc(peer.avatar_url) : null}
                                name={name}
                                size="md"
                                status={displayPresenceStatus(peer)}
                                showStatus
                                frameId={peer?.avatar_frame}
                                className="profile-friend-avatar"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-semibold text-[#F8FAFC]">
                                  {name}
                                </span>
                                {peer?.username && (
                                  <span className="font-mono text-xs text-[#94A3B8]">
                                    @{peer.username}
                                  </span>
                                )}
                              </span>
                              <div className="profile-friend-actions">
                                <button
                                  type="button"
                                  className="vx-cta"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleRespondFriend(
                                      f.friendship.id,
                                      "accepted",
                                    )
                                  }
                                >
                                  Accept
                                </button>
                                <button
                                  type="button"
                                  className="profile-ghost-btn"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleRespondFriend(
                                      f.friendship.id,
                                      "blocked",
                                    )
                                  }
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {isOwn && outgoingPending.length > 0 && (
                  <div className="mt-8">
                    <h3
                      className="text-base font-bold text-[#F8FAFC]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Outgoing
                    </h3>
                    <ul className="profile-friends-list">
                      {outgoingPending.map((f) => {
                        const peer = f.peer;
                        const name =
                          peer?.display_name || peer?.username || "Player";
                        return (
                          <li key={f.friendship.id}>
                            <div className="profile-friend-row is-request">
                              <VexisAvatar
                                src={peer?.avatar_url ? resolveAvatarSrc(peer.avatar_url) : null}
                                name={name}
                                size="md"
                                status={displayPresenceStatus(peer)}
                                showStatus
                                frameId={peer?.avatar_frame}
                                className="profile-friend-avatar"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-semibold text-[#F8FAFC]">
                                  {name}
                                </span>
                                {peer?.username && (
                                  <span className="font-mono text-xs text-[#94A3B8]">
                                    @{peer.username}
                                  </span>
                                )}
                              </span>
                              <div className="profile-friend-actions">
                                <span className="profile-friend-status">
                                  Pending
                                </span>
                                <button
                                  type="button"
                                  className="profile-ghost-btn"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleCancelFriend(f.friendship.id)
                                  }
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                <div className={isOwn ? "mt-8" : "mt-6"}>
                  {isOwn && (
                    <h3
                      className="text-base font-bold text-[#F8FAFC]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Friends
                      <span className="profile-friend-count">
                        {friends.length}
                      </span>
                    </h3>
                  )}
                  {filteredFriends.length === 0 ? (
                    <div className="profile-empty mt-4">
                      {friends.length === 0
                        ? isOwn && incomingRequests.length > 0
                          ? "No accepted friends yet — respond to requests above."
                          : "No friends listed yet."
                        : "No matches."}
                    </div>
                  ) : (
                    <ul className="profile-friends-list">
                      {filteredFriends.map((f) => {
                        const peer = f.peer;
                        const name =
                          peer?.display_name || peer?.username || "Player";
                        const href = peer?.username
                          ? `/profile/${encodeURIComponent(peer.username)}`
                          : undefined;
                        const peerPresence = peer
                          ? resolvePresence(peer)
                          : {
                              status: "offline" as ProfileStatus,
                              current_game_title: null,
                              current_console: null,
                              stale: false,
                            };
                        const messageHref = `/messages?peer=${encodeURIComponent(f.peerUserId)}`;
                        const row = (
                          <>
                            <VexisAvatar
                              src={peer?.avatar_url ? resolveAvatarSrc(peer.avatar_url) : null}
                              name={name}
                              size="md"
                              status={peerPresence.status}
                              showStatus
                              frameId={peer?.avatar_frame}
                              className="profile-friend-avatar"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold text-[#F8FAFC]">
                                {name}
                              </span>
                              {peer?.username && (
                                <span className="font-mono text-xs text-[#94A3B8]">
                                  @{peer.username}
                                </span>
                              )}
                            </span>
                            <span
                              className={`profile-friend-status status-${peerPresence.status}`}
                            >
                              {peer
                                ? presenceChromeLabel(peer, {
                                    density: "compact",
                                  })
                                : "Offline"}
                            </span>
                          </>
                        );
                        return (
                          <li key={f.friendship.id}>
                            <div className="profile-friend-row-wrap">
                              {href ? (
                                <Link href={href} className="profile-friend-row">
                                  {row}
                                </Link>
                              ) : (
                                <div className="profile-friend-row">{row}</div>
                              )}
                              {isOwn ? (
                                <Link
                                  href={messageHref}
                                  className="profile-friend-message"
                                >
                                  Message
                                </Link>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center overflow-x-hidden bg-black/60 p-4 sm:items-center"
          role="presentation"
          onClick={() => !busy && setEditOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit profile"
            className="profile-edit-drawer max-h-[90vh] w-full max-w-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <h2
                className="text-xl font-bold text-[#F8FAFC]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Edit Profile & Avatar
              </h2>
              <button
                type="button"
                className="profile-ghost-btn !px-2.5 !py-1.5"
                onClick={() => setEditOpen(false)}
                disabled={busy}
              >
                Close
              </button>
            </div>

            <label className="vx-field !text-[#94A3B8]">
              Display name
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={64}
                className="!border-white/10 !bg-[#09090B] !text-[#F8FAFC]"
              />
            </label>
            <label className="vx-field mt-4 !text-[#94A3B8]">
              Bio
              <textarea
                value={editBio}
                onChange={(e) => setEditBio(e.target.value.slice(0, 280))}
                rows={3}
                maxLength={280}
                className="rounded-[10px] border border-white/10 bg-[#09090B] px-3 py-2 text-[#F8FAFC] outline-none focus:border-[#6366F1]"
              />
              <span className="text-xs text-[#94A3B8]">
                {editBio.length}/280
              </span>
            </label>

            {/* Banner theme picker hidden in Phase A — field stays, default indigo. */}

            <label className="vx-field mt-4 !text-[#94A3B8]">
              Favorite system
              <select
                value={editFavorite}
                onChange={(e) => setEditFavorite(e.target.value)}
                className="!border-white/10 !bg-[#09090B] !text-[#F8FAFC]"
              >
                <option value="">— none —</option>
                {FAVORITE_SYSTEM_OPTIONS.map((sys) => (
                  <option key={sys} value={sys}>
                    {sys}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="mt-5">
              <legend className="profile-banner-picker-label">
                Avatar frame
              </legend>
              <p className="mb-1 text-xs text-[#94A3B8]">
                Sync {profile.sync_level ?? 1} — locked frames stay visible,
                not selectable. Save applies.
              </p>
              <div className="profile-edit-frame-preview-web">
                <VexisAvatar
                  src={editAvatar ? resolveAvatarSrc(editAvatar.id) : avatarSrc}
                  fallbackSrc={DEFAULT_POOL_AVATAR}
                  name={editName || display}
                  size={72}
                  frameId={editFrame}
                  glow={editFrame === "default"}
                />
              </div>
              <div className="profile-edit-frames-web" role="listbox" aria-label="Avatar frames">
                {AVATAR_FRAMES.map((frame) => {
                  const unlocked = avatarFrameUnlocked(
                    frame.id,
                    profile.sync_level ?? 1,
                    { hasApexMedal: unlockedIds.has(PIONEER_MEDAL_ID) },
                  );
                  const selected = unlocked && editFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      aria-disabled={!unlocked}
                      title={
                        unlocked
                          ? frame.description
                          : avatarFrameUnlockShortLabel(frame)
                      }
                      className={`profile-edit-frame-web${selected ? " is-selected" : ""}${!unlocked ? " is-locked" : ""}`}
                      onClick={() => {
                        if (!unlocked) return;
                        setEditFrame(frame.id);
                      }}
                    >
                      <span className="profile-edit-frame-swatch" aria-hidden>
                        <VexisAvatar
                          src={
                            editAvatar
                              ? resolveAvatarSrc(editAvatar.id)
                              : avatarSrc
                          }
                          fallbackSrc={DEFAULT_POOL_AVATAR}
                          size={44}
                          frameId={frame.id}
                        />
                        {!unlocked ? (
                          <span className="profile-edit-frame-lock-web">
                            <svg
                              viewBox="0 0 16 16"
                              width="12"
                              height="12"
                              fill="currentColor"
                              aria-hidden
                            >
                              <path d="M8 1.5A2.75 2.75 0 0 0 5.25 4.25V6H4.5A1.5 1.5 0 0 0 3 7.5v5A1.5 1.5 0 0 0 4.5 14h7A1.5 1.5 0 0 0 13 12.5v-5A1.5 1.5 0 0 0 11.5 6h-.75V4.25A2.75 2.75 0 0 0 8 1.5Zm1.25 4.5h-2.5V4.25a1.25 1.25 0 1 1 2.5 0V6Z" />
                            </svg>
                          </span>
                        ) : null}
                        {selected ? (
                          <span className="profile-edit-frame-check-web">
                            Equipped
                          </span>
                        ) : null}
                      </span>
                      <strong>{frame.label}</strong>
                      <span>
                        {unlocked
                          ? selected
                            ? "Equipped"
                            : frame.description
                          : avatarFrameUnlockShortLabel(frame)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="mt-5">
              <legend className="profile-banner-picker-label">
                Signature game
              </legend>
              <div
                className="profile-edit-frames-web"
                role="listbox"
                aria-label="Signature game"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={!editSigTitle}
                  className={`profile-edit-frame-web${!editSigTitle ? " is-selected" : ""}`}
                  onClick={() => {
                    setEditSigTitle("");
                    setEditSigCover("");
                  }}
                >
                  <strong>None</strong>
                  <span>Clear signature backdrop</span>
                </button>
                {shelfGames
                  .filter((g) => g.cover_art_url)
                  .slice(0, 12)
                  .map((g) => {
                    const selected = editSigTitle === g.title;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`profile-edit-frame-web${selected ? " is-selected" : ""}`}
                        onClick={() => {
                          setEditSigTitle(g.title);
                          setEditSigCover(g.cover_art_url || "");
                        }}
                      >
                        <strong>{g.title}</strong>
                        <span>{g.console_system || "Game"}</span>
                      </button>
                    );
                  })}
              </div>
            </fieldset>

            <p className="profile-banner-picker-label mb-2">
              Avatar pool ({AVATAR_POOL.length})
            </p>
            <div
              className="avatar-pool-grid"
              role="listbox"
              aria-label="Avatar pool"
            >
              {AVATAR_POOL.map((opt) => {
                const selected = editAvatar?.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    title={opt.name}
                    className={`avatar-pool-item${selected ? " is-selected" : ""}`}
                    onClick={() => {
                      setEditAvatar(opt);
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={opt.src} alt={opt.name} />
                  </button>
                );
              })}
            </div>
            {editAvatar ? (
              <p className="mt-2 text-sm text-[#A5B4FC]">
                Selected: {editAvatar.name}
              </p>
            ) : null}

            <fieldset className="mt-5">
              <legend className="profile-banner-picker-label">
                RetroAchievements
              </legend>
              <p className="mb-2 text-xs text-[#94A3B8]">
                Link your RA username (optional API key) to import hardcore
                unlocks into VX. Same cloud link as the desktop app — desktop
                also needs your RA password once for RetroArch hardcore.
                {profile.ra_username
                  ? ` Currently linked as @${profile.ra_username}. Unlink before linking a different account.`
                  : ""}
              </p>
              {profile.ra_username ? (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="vx-ghost"
                    disabled={busy}
                    onClick={() => void onUnlinkRa()}
                  >
                    {busy ? "Working…" : "Unlink RA"}
                  </button>
                </div>
              ) : null}
              <form
                onSubmit={(e) => void onLinkRa(e)}
                className="flex flex-col gap-3"
              >
                <label className="vx-field !text-[#94A3B8]">
                  RA username
                  <input
                    type="text"
                    value={raUsername}
                    onChange={(e) => setRaUsername(e.target.value)}
                    maxLength={64}
                    disabled={busy || Boolean(profile.ra_username)}
                    placeholder="Your RA username"
                    autoComplete="username"
                    spellCheck={false}
                    className="!border-white/10 !bg-[#09090B] !text-[#F8FAFC]"
                  />
                </label>
                <label className="vx-field !text-[#94A3B8]">
                  RA API key (optional — helps import hardcore)
                  <input
                    type="password"
                    value={raApiKey}
                    onChange={(e) => setRaApiKey(e.target.value)}
                    disabled={busy}
                    placeholder="RA API key"
                    autoComplete="off"
                    className="!border-white/10 !bg-[#09090B] !text-[#F8FAFC]"
                  />
                </label>
                <button
                  type="submit"
                  className="vx-cta w-full"
                  disabled={
                    busy ||
                    (!profile.ra_username && !raUsername.trim())
                  }
                >
                  {busy
                    ? "Working…"
                    : profile.ra_username
                      ? "Re-import hardcore / update API key"
                      : "Link RA & import hardcore"}
                </button>
              </form>
              {raHint ? (
                <p className="mt-2 text-sm text-[#A5B4FC]" role="status">
                  {raHint}
                </p>
              ) : null}
            </fieldset>

            {error && (
              <p className="mt-4 text-sm text-[#FF4D6A]" role="alert">
                {error}
              </p>
            )}

            <button
              type="button"
              className="vx-cta mt-6 w-full"
              onClick={saveEdit}
              disabled={busy}
            >
              {busy ? "Saving…" : "Save changes"}
            </button>
            <p className="mt-3 text-xs text-[#94A3B8]">
              Saving a name or bio unlocks Identity Sync. Choosing an avatar
              unlocks Face Forward.
            </p>
          </div>
        </div>
      )}

      {compareOpen && session?.profile && profile && !isOwn ? (
        <div
          className="profile-compare-backdrop"
          role="presentation"
          onClick={() => setCompareOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Compare profiles"
            className="profile-compare-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-start justify-between gap-3">
              <h2
                className="text-lg font-bold text-[#F8FAFC]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Head-to-head
              </h2>
              <button
                type="button"
                className="profile-ghost-btn !px-2.5 !py-1.5"
                onClick={() => setCompareOpen(false)}
              >
                Close
              </button>
            </div>
            <p className="text-sm text-[#94A3B8]">
              Quick VX / Sync / Medals compare. Full Friend Compare ships in a
              later pass.
            </p>
            <table className="profile-compare-table">
              <thead>
                <tr>
                  <th>Stat</th>
                  <th>You</th>
                  <th>{display}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Total VX</td>
                  <td className="is-num">{session.profile.vx_score ?? 0}</td>
                  <td className="is-num">{vx}</td>
                </tr>
                <tr>
                  <td>Sync Level</td>
                  <td className="is-num">
                    {session.profile.sync_level ??
                      computeSyncLevel(session.profile.vx_score ?? 0)}
                  </td>
                  <td className="is-num">{sync}</td>
                </tr>
                <tr>
                  <td>Medals</td>
                  <td className="is-num">
                    {myMedalCount ?? "—"}
                  </td>
                  <td className="is-num">{unlockedIds.size}</td>
                </tr>
                <tr>
                  <td>Play streak</td>
                  <td className="is-num">
                    {session.profile.play_streak_days ?? 0}
                  </td>
                  <td className="is-num">
                    {profile.play_streak_days ?? 0}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {shareToast && (
        <div className="profile-share-toast" role="status">
          Profile link copied to clipboard
        </div>
      )}

      {isOwn && medals.currentToast && (
        <div className="medal-toast-host">
          <MedalToast
            medal={medals.currentToast.medal}
            vxScore={medals.currentToast.vx_score}
            syncLevel={medals.currentToast.sync_level}
            onDismiss={medals.dismissToast}
          />
        </div>
      )}
    </SiteChrome>
  );
}
