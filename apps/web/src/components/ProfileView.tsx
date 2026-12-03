"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import Link from "next/link";
import {
  MedalBadge,
  MedalToast,
  MedalsShowcase,
  MEDAL_TIER_COLORS,
  MEDAL_TIER_SHORT,
  PIONEER_MEDAL_ID,
  AVATAR_FRAMES,
  PROFILE_BANNER_THEMES,
  VexisAvatar,
  avatarFrameUnlockLabel,
  avatarFrameUnlocked,
  bumpPlayStreak,
  computeSyncLevel,
  computeVxFromMedals,
  copyText,
  FAVORITE_SYSTEM_OPTIONS,
  ensureProgressLoaded,
  fetchMedalUnlockCounts,
  findProfileByUsername,
  formatFriendTag,
  getProgressSnapshot,
  getSession,
  isVexisFounder,
  listFriends,
  listFriendsForProfile,
  listMedalsCatalog,
  listUserGameShelf,
  listUserMedals,
  listUserTrophies,
  normalizeAvatarFrame,
  normalizeBannerTheme,
  readLocalPlayStreak,
  requestMedalAward,
  canonicalPoolAvatarSrc,
  resolveAvatarSrc,
  httpsArtUrl,
  resolvePresence,
  resolveSignatureGameCover,
  cancelFriendRequest,
  respondToFriendRequest,
  formatSocialError,
  sendFriendRequest,
  shouldSyncPlayStreak,
  updateProfile,
  uploadAvatar,
  useMedalUnlock,
  writeLocalPlayStreak,
  type AuthSession,
  type AvatarFrameId,
  type FriendRow,
  type MedalCatalogEntry,
  type MedalTier,
  type Profile,
  type ProfileBannerThemeId,
  type ProfileStatus,
  type UserGameShelfItem,
  type UserMedal,
  type UserTrophy,
} from "@retro-gaming/shared";
import { Gamepad2, Gem, Share2, Users } from "lucide-react";
import { getAppwrite } from "../lib/appwrite";
import { AVATAR_POOL, type AvatarOption } from "../lib/avatars";
import { enrichShelfCovers } from "../lib/shelf-covers";
import { DEFAULT_POOL_AVATAR } from "../lib/version";
import AvatarCropUpload from "./AvatarCropUpload";
import SiteChrome from "./SiteChrome";

/** Letter fallback + healed https cover (RA-relative paths → media CDN). */
function ShelfCoverThumb({
  url,
  title,
  withLetterClass,
}: {
  url: string | null | undefined;
  title: string;
  /** Overview cards use `.profile-shelf-letter` under the image. */
  withLetterClass?: boolean;
}) {
  const src = httpsArtUrl(url);
  return (
    <>
      <span className={withLetterClass ? "profile-shelf-letter" : undefined}>
        {title.slice(0, 1)}
      </span>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : null}
    </>
  );
}

const TIER_ORDER: MedalTier[] = ["standard", "enhanced", "elite", "apex"];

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

const STATUS_LABEL: Record<ProfileStatus, string> = {
  online: "Online",
  in_game: "In Game",
  offline: "Offline",
};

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
  return readLocalPinned(profile.id);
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

export default function ProfileView({
  username: usernameProp,
  resolveFromPath = false,
  isOwnProfile: isOwnProfileHint = false,
}: Props) {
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
  const [friends, setFriends] = useState<FriendRow[]>([]);
  /** Incoming pending requests addressed to the signed-in user (own profile). */
  const [incomingRequests, setIncomingRequests] = useState<FriendRow[]>([]);
  const [outgoingPending, setOutgoingPending] = useState<FriendRow[]>([]);
  const [shelfGames, setShelfGames] = useState<UserGameShelfItem[]>([]);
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
  const [customAvatarFile, setCustomAvatarFile] = useState<File | null>(null);
  const [avatarTab, setAvatarTab] = useState<"pool" | "upload">("pool");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState(false);
  const [friendTagHint, setFriendTagHint] = useState<string | null>(null);
  const [friendAction, setFriendAction] = useState<string | null>(null);
  const [bannerTheme, setBannerTheme] =
    useState<ProfileBannerThemeId>("indigo-horizon");
  const [favoriteSystem, setFavoriteSystem] = useState<string | null>(null);

  const clients = getAppwrite();
  const username = routeUsername.trim() || undefined;
  const isOwn = Boolean(
    (isOwnProfileHint && !username) ||
      (session?.profile && profile && session.profile.id === profile.id),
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

  // Head-to-head needs the signed-in player's medal count while viewing a friend.
  useEffect(() => {
    if (!compareOpen || !clients || !session?.user.$id || isOwn) {
      if (isOwn) setMyMedalCount(unlockedIds.size);
      return;
    }
    const progress = getProgressSnapshot();
    if (progress?.userId === session.user.$id) {
      setMyMedalCount(progress.unlockedIds.size);
      return;
    }
    let cancelled = false;
    void listUserMedals(clients, session.user.$id)
      .then((owned) => {
        if (!cancelled) setMyMedalCount(owned.length);
      })
      .catch(() => {
        if (!cancelled) setMyMedalCount(null);
      });
    return () => {
      cancelled = true;
    };
  }, [compareOpen, clients, session?.user?.$id, isOwn, unlockedIds.size]);

  const medals = useMedalUnlock({
    clients,
    userId: isOwn ? session?.user.$id ?? null : null,
    enabled: Boolean(clients && isOwn),
    onProfileProgress: (vx, sync) => {
      setProfile((p) => (p ? { ...p, vx_score: vx, sync_level: sync } : p));
      setSession((s) =>
        s?.profile
          ? { ...s, profile: { ...s.profile, vx_score: vx, sync_level: sync } }
          : s,
      );
    },
  });

  const refreshMedals = useCallback(
    async (userId: string) => {
      if (!clients) return;
      try {
        const ownId = session?.user.$id;
        if (ownId && userId === ownId) {
          const progress = await ensureProgressLoaded(clients, userId);
          if (progress) {
            setCatalog(progress.catalog);
            setUserMedals(progress.userMedals);
            setUnlockedIds(new Set(progress.unlockedIds));
            return;
          }
        }
        const [ownedRaw, trophyRaw, cat] = await Promise.all([
          listUserMedals(clients, userId),
          listUserTrophies(clients, userId).catch(() => [] as UserTrophy[]),
          listMedalsCatalog(clients).catch(() => [] as MedalCatalogEntry[]),
        ]);
        const owned = ownedRaw.filter((m) => m.user_id === userId);
        const peerTrophies = trophyRaw.filter((t) => t.user_id === userId);
        const unlocked = new Set(owned.map((m) => m.medal_id));
        for (const t of peerTrophies) {
          if (t.ra_achievement_id == null) continue;
          unlocked.add(`ra-${t.ra_achievement_id}`);
        }
        // Never reuse the signed-in progress catalog for another profile —
        // that leaks viewer RA game medals into Games.
        const byId = new Map<string, MedalCatalogEntry>();
        for (const m of cat) {
          if (!m?.id) continue;
          if (m.unlock_type === "system" || unlocked.has(m.id)) {
            byId.set(m.id, m);
          }
        }
        for (const t of peerTrophies) {
          if (t.ra_achievement_id == null) continue;
          const id = `ra-${t.ra_achievement_id}`;
          if (byId.has(id)) continue;
          byId.set(id, {
            id,
            unlock_type: "game",
            game_id: t.game_id,
            title: t.title || `Achievement ${t.ra_achievement_id}`,
            description: t.description || "RetroAchievements hardcore unlock",
            tier: "standard",
            vx_value: t.points || 0,
            icon_name: "ra",
            is_secret: false,
          });
        }
        for (const id of unlocked) {
          if (byId.has(id) || !/^ra-\d+$/.test(id)) continue;
          byId.set(id, {
            id,
            unlock_type: "game",
            game_id: null,
            title: `Achievement ${id.slice(3)}`,
            description: "RetroAchievements hardcore unlock",
            tier: "standard",
            vx_value: 0,
            icon_name: "ra",
            is_secret: false,
          });
        }
        setCatalog(Array.from(byId.values()));
        setUserMedals(owned);
        setUnlockedIds(unlocked);
      } catch {
        setCatalog([]);
      }
    },
    [clients, session?.user?.$id],
  );

  useEffect(() => {
    if (!pathReady) return;
    let cancelled = false;
    let settled: "ready" | "missing" | null = null;
    setLoad("loading");

    (async () => {
      const aw = getAppwrite();
      let sess: AuthSession | null = null;
      try {
        if (aw) {
          try {
            sess = await getSession(aw);
          } catch {
            sess = null;
          }
        }
        if (cancelled) return;
        setSession(sess);

        // Prefer live browser path on public routes (CF Workers SPA).
        const handle =
          (resolveFromPath ? usernameFromBrowserPath() : "") ||
          routeUsername.trim() ||
          (usernameProp ?? "").trim();

        if (handle) {
          if (!aw) {
            settled = "missing";
            return;
          }
          // Case-insensitive public username lookup (logged-out OK).
          const found = await findProfileByUsername(aw, handle);
          if (cancelled) return;
          if (!found) {
            settled = "missing";
            return;
          }
          setProfile(found);
          setPinned(resolvePinnedSlots(found));
          setBannerTheme(
            normalizeBannerTheme(
              found.banner_theme || readLocalBanner(found.id),
            ),
          );
          setFavoriteSystem(
            found.favorite_system || readLocalFavorite(found.id),
          );
          // Paint the card immediately; medals/friends/shelf hydrate after.
          settled = "ready";
          setLoad("ready");
          void refreshMedals(found.id);
          try {
            const [fr, shelf] = await Promise.all([
              // Peer graph uses per-userId cache — never thrash the viewer's slot.
              listFriendsForProfile(aw, found.id).catch(() => [] as FriendRow[]),
              listUserGameShelf(aw, found.id, 24).catch(
                () => [] as UserGameShelfItem[],
              ),
            ]);
            if (!cancelled) {
              const ownId = sess?.user.$id;
              const viewingOwn = Boolean(ownId && found.id === ownId);
              setFriends(fr.filter((f) => f.friendship.status === "accepted"));
              if (viewingOwn && ownId) {
                setIncomingRequests(
                  fr.filter(
                    (f) =>
                      f.friendship.status === "pending" &&
                      f.friendship.addressee_id === ownId,
                  ),
                );
                setOutgoingPending(
                  fr.filter(
                    (f) =>
                      f.friendship.status === "pending" &&
                      f.friendship.requester_id === ownId,
                  ),
                );
              } else {
                setIncomingRequests([]);
                setOutgoingPending([]);
              }
              setShelfGames(shelf);
              void enrichShelfCovers(shelf, {
                clients: aw,
                userId: viewingOwn ? ownId : null,
                persist: viewingOwn,
              }).then((filled) => {
                if (!cancelled) setShelfGames(filled);
              });
            }
          } catch {
            /* empty ok */
          }
          return;
        }

        if (!sess?.profile) {
          settled = "ready";
          setProfile(null);
          return;
        }

        setProfile(sess.profile);
        setPinned(resolvePinnedSlots(sess.profile));
        setBannerTheme(
          normalizeBannerTheme(
            sess.profile.banner_theme || readLocalBanner(sess.profile.id),
          ),
        );
        setFavoriteSystem(
          sess.profile.favorite_system || readLocalFavorite(sess.profile.id),
        );
        settled = "ready";
        setLoad("ready");
        const ownUserId = sess.user.$id;
        void refreshMedals(ownUserId);
        try {
          const [fr, shelf] = await Promise.all([
            listFriends(aw!, ownUserId).catch(() => [] as FriendRow[]),
            listUserGameShelf(aw!, ownUserId, 24).catch(
              () => [] as UserGameShelfItem[],
            ),
          ]);
          if (!cancelled) {
            setFriends(fr.filter((f) => f.friendship.status === "accepted"));
            setIncomingRequests(
              fr.filter(
                (f) =>
                  f.friendship.status === "pending" &&
                  f.friendship.addressee_id === ownUserId,
              ),
            );
            setOutgoingPending(
              fr.filter(
                (f) =>
                  f.friendship.status === "pending" &&
                  f.friendship.requester_id === ownUserId,
              ),
            );
            setShelfGames(shelf);
            void enrichShelfCovers(shelf, {
              clients: aw,
              userId: ownUserId,
              persist: true,
            }).then((filled) => {
              if (!cancelled) setShelfGames(filled);
            });
          }
        } catch {
          /* empty ok */
        }
      } catch {
        settled = "missing";
      } finally {
        // Never leave the UI stuck on "Loading profile…"
        if (!cancelled) {
          setLoad(settled ?? "missing");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathReady, routeUsername, usernameProp, resolveFromPath, refreshMedals]);

  useEffect(() => {
    if (isOwn && medals.catalog.length) {
      setCatalog(medals.catalog);
      setUnlockedIds(medals.unlockedIds);
    }
  }, [isOwn, medals.catalog, medals.unlockedIds]);

  useEffect(() => {
    let cancelled = false;
    void fetchMedalUnlockCounts()
      .then((map) => {
        if (!cancelled) setUnlockCounts(map);
      })
      .catch(() => {
        /* cold D1 — omit rarity chrome */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const display =
    profile?.display_name || profile?.username || session?.user.name || "Player";
  const handle = profile?.username ? `@${profile.username}` : null;

  // Prefer sum of unlocked medal VX so TOTAL VX + Sync match Recent Activity
  // even when profiles.vx_score is stale (awardMedal now also recalculates).
  const vxFromMedals = useMemo(() => {
    if (!catalog.length) return null;
    return computeVxFromMedals(catalog, unlockedIds);
  }, [catalog, unlockedIds]);
  const vx = vxFromMedals ?? profile?.vx_score ?? 0;
  const sync = computeSyncLevel(vx);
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

  // Own profile: clear sticky in_game when display considers it stale.
  useEffect(() => {
    if (!clients || !profile || !isOwn || !presence.stale) return;
    let cancelled = false;
    (async () => {
      try {
        const next = await updateProfile(
          clients,
          profile.id,
          {
            status: "online",
            current_game_title: null,
            current_console: null,
          },
          { current: profile },
        );
        if (cancelled) return;
        setProfile(next);
        setSession((s) =>
          s?.profile ? { ...s, profile: { ...s.profile, ...next } } : s,
        );
      } catch {
        /* best-effort */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clients, profile, isOwn, presence.stale]);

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

  // Friendship relative to the signed-in viewer (for Add Friend / Friends ✓).
  const [viewerFriends, setViewerFriends] = useState<FriendRow[]>([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!clients || !session?.user.$id || isOwn) return;
      try {
        const rows = await listFriends(clients, session.user.$id);
        if (!cancelled) setViewerFriends(rows);
      } catch {
        if (!cancelled) setViewerFriends([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clients, session, isOwn]);

  const relation = useMemo(() => {
    if (!profile || !session) return null;
    return viewerFriends.find(
      (f) =>
        f.peerUserId === profile.id ||
        f.friendship.addressee_id === profile.id ||
        f.friendship.requester_id === profile.id,
    );
  }, [viewerFriends, profile, session]);

  function openEdit() {
    if (!profile) return;
    setEditName(profile.display_name || profile.username || "");
    setEditBio(profile.bio || "");
    setEditBanner(bannerTheme);
    setEditFavorite(favoriteSystem || "");
    setEditFrame(normalizeAvatarFrame(profile.avatar_frame));
    setEditSigTitle(profile.signature_game_title || "");
    setEditSigCover(profile.signature_game_cover || "");
    setEditAvatar(null);
    setCustomAvatarFile(null);
    setAvatarTab("pool");
    setError(null);
    setEditOpen(true);
  }

  // Own profile: bump local streak on visit; sync ≤1/day when cloud is stale.
  useEffect(() => {
    if (!isOwn || !session?.user?.$id || !profile || !clients) return;
    const local = bumpPlayStreak(
      readLocalPlayStreak(session.user.$id) ?? {
        play_streak_days: profile.play_streak_days ?? 0,
        last_active_date: profile.last_active_date ?? "",
      },
    );
    writeLocalPlayStreak(session.user.$id, local);
    if (!shouldSyncPlayStreak(profile.last_active_date, local.last_active_date)) {
      return;
    }
    let cancelled = false;
    void updateProfile(clients, profile.id, {
      play_streak_days: local.play_streak_days,
      last_active_date: local.last_active_date,
    })
      .then((next) => {
        if (cancelled) return;
        setProfile(next);
        setSession((s) => (s ? { ...s, profile: next } : s));
      })
      .catch(() => {
        /* attrs may be missing until migrate */
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per own profile load
  }, [isOwn, session?.user?.$id, profile?.id]);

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
    if (!clients || !profile || !session) return;
    setBusy(true);
    setError(null);
    try {
      let next = profile;
      const name = editName.trim();
      const bio = editBio.trim().slice(0, 280);
      const fav = editFavorite.trim() || null;
      const theme = normalizeBannerTheme(editBanner);

      const frameUnlocked = avatarFrameUnlocked(editFrame, profile.sync_level ?? 1, {
        hasApexMedal: unlockedIds.has(PIONEER_MEDAL_ID),
      });
      const frameToSave = frameUnlocked ? editFrame : "default";
      const retentionPatch = {
        avatar_frame: frameToSave === "default" ? null : frameToSave,
        signature_game_title: editSigTitle.trim() || null,
        signature_game_cover: editSigCover.trim() || null,
      };
      try {
        next = await updateProfile(clients, profile.id, {
          display_name: name || profile.display_name,
          bio: bio || null,
          banner_theme: theme,
          favorite_system: fav,
          ...retentionPatch,
        });
      } catch {
        // Save core fields, then retry flair alone so banner_theme still persists
        // once Cloud attrs exist (partial Unknown attribute failures).
        next = await updateProfile(clients, profile.id, {
          display_name: name || profile.display_name,
          bio: bio || null,
        });
        try {
          next = await updateProfile(clients, profile.id, {
            banner_theme: theme,
            favorite_system: fav,
            ...retentionPatch,
          });
        } catch {
          try {
            next = await updateProfile(clients, profile.id, {
              banner_theme: theme,
              favorite_system: fav,
            });
          } catch {
            /* ignore */
          }
          next = {
            ...next,
            banner_theme: theme,
            favorite_system: fav,
            ...retentionPatch,
          };
        }
      }
      writeLocalBanner(profile.id, theme);
      writeLocalFavorite(profile.id, fav);
      setBannerTheme(theme);
      setFavoriteSystem(fav);

      let avatarChanged = false;
      if (customAvatarFile) {
        // Custom photos → Appwrite Storage with public read (see uploadAvatar).
        next = await uploadAvatar(clients, profile.id, customAvatarFile);
        avatarChanged = true;
      } else if (editAvatar) {
        // Pool picks stay on the canonical `/avatars/avatar-NN.png` path — do
        // not re-upload to Storage. Uploaded pool files used to 401 on mobile
        // <img> (no Appwrite cookies) and VexisAvatar fell back to avatar-01.
        next = await updateProfile(clients, profile.id, {
          avatar_url: canonicalPoolAvatarSrc(editAvatar.id),
        });
        avatarChanged = true;
      }

      if (avatarChanged) {
        // Catalog has Face Forward (`sys_set_avatar`); no `sys_new_identity` yet.
        try {
          await requestMedalAward(clients, "sys_set_avatar");
        } catch {
          /* non-blocking */
        }
      }

      if (name || bio) {
        try {
          await requestMedalAward(clients, "sys_profile_bio");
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
      await medals.refresh();
      await refreshMedals(session.user.$id);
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
    const tag = formatFriendTag(profile.username, profile.id);
    try {
      await copyText(tag);
      setFriendTagHint("Friend Tag copied");
    } catch {
      setFriendTagHint(tag);
    }
    window.setTimeout(() => setFriendTagHint(null), 2400);
  }

  async function refreshOwnFriendLists(userId: string) {
    if (!clients) return;
    const rows = await listFriends(clients, userId);
    setFriends(rows.filter((f) => f.friendship.status === "accepted"));
    setIncomingRequests(
      rows.filter(
        (f) =>
          f.friendship.status === "pending" &&
          f.friendship.addressee_id === userId,
      ),
    );
    setOutgoingPending(
      rows.filter(
        (f) =>
          f.friendship.status === "pending" &&
          f.friendship.requester_id === userId,
      ),
    );
    setViewerFriends(rows);
  }

  async function handleAddFriend() {
    if (!clients || !session?.user.$id || !profile?.username) return;
    setBusy(true);
    setFriendAction(null);
    try {
      await sendFriendRequest(clients, session.user.$id, profile.username);
      setFriendAction("Request sent");
      const rows = await listFriends(clients, session.user.$id);
      setViewerFriends(rows);
      try {
        await requestMedalAward(clients, "sys_first_friend");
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
    if (!clients || !session?.user.$id) return;
    setBusy(true);
    setFriendAction(null);
    try {
      await respondToFriendRequest(clients, friendshipId, status);
      setFriendAction(
        status === "accepted" ? "Friend request accepted" : "Request declined",
      );
      await refreshOwnFriendLists(session.user.$id);
      if (status === "accepted") {
        try {
          await requestMedalAward(clients, "sys_first_friend");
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
    if (!clients || !session?.user.$id) return;
    setBusy(true);
    setFriendAction(null);
    try {
      await cancelFriendRequest(clients, friendshipId, session.user.$id);
      setFriendAction("Friend request cancelled");
      await refreshOwnFriendLists(session.user.$id);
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
    if (!clients || !session?.user.$id || !isOwn) return;
    const name = inviteUsername.trim();
    if (name.length < 3) return;
    setBusy(true);
    setFriendAction(null);
    try {
      await sendFriendRequest(clients, session.user.$id, name);
      setInviteUsername("");
      setFriendAction("Friend request sent");
      await refreshOwnFriendLists(session.user.$id);
      try {
        await requestMedalAward(clients, "sys_first_friend");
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
    if (!profile || !isOwn || !clients || !session) return;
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
      const updated = await updateProfile(clients, profile.id, {
        pinned_medals: ids,
      });
      setProfile(updated);
      setSession({ user: session.user, profile: updated });
      writeLocalPinned(profile.id, next);
    } catch {
      // Cloud may not have `pinned_medals` yet — keep optimistic UI + localStorage.
      // Never surface Appwrite "Unknown attribute" as a red banner.
      writeLocalPinned(profile.id, next);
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
    ? formatFriendTag(profile.username, profile.id)
    : "";
  const showFounder = profile ? isVexisFounder(profile) : false;
  const avatarSrc = profile?.avatar_url
    ? resolveAvatarSrc(profile.avatar_url)
    : null;
  const signatureCover = useMemo(
    () =>
      resolveSignatureGameCover({
        signatureCover: profile?.signature_game_cover,
        signatureTitle: profile?.signature_game_title,
        shelf: shelfGames,
      }),
    [
      profile?.signature_game_cover,
      profile?.signature_game_title,
      shelfGames,
    ],
  );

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

  if (!username && !session) {
    return (
      <SiteChrome active="profile">
        <div className="profile-page mx-auto max-w-lg px-5 py-24 text-center">
          <h1
            className="text-2xl font-bold text-[#F8FAFC]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Sign in to view your profile
          </h1>
          <p className="mt-3 text-sm text-[#94A3B8]">
            Your gamer card, Medals, and Sync Level live here.
          </p>
          <Link href="/login" className="vx-cta mt-8 inline-flex">
            Sign in
          </Link>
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

  return (
    <SiteChrome active="profile">
      <div className="profile-page">
        {/* Banner */}
        <div
          className={`profile-banner theme-${bannerTheme}${signatureCover ? " has-signature" : ""}`}
          data-theme={bannerTheme}
          aria-hidden
          style={
            signatureCover
              ? ({
                  "--vx-signature-cover": `url(${JSON.stringify(signatureCover)})`,
                } as CSSProperties)
              : undefined
          }
        >
          <div className="profile-banner-pattern" />
          <div className="profile-banner-glow" />
        </div>

        <div className="mx-auto max-w-5xl px-4 pb-16 sm:px-5 md:px-8">
          <div className="profile-hero">
            <div className="profile-avatar-wrap">
              <VexisAvatar
                src={avatarSrc}
                fallbackSrc={DEFAULT_POOL_AVATAR}
                name={display}
                size="lg"
                glow
                frameId={profile.avatar_frame}
                className="profile-avatar"
                alt={`${display} avatar`}
              />
            </div>

            {/* Name + @handle/status sit inside the lower banner beside the avatar. */}
            <div className="profile-hero-identity min-w-0 flex-1">
              <h1
                className="profile-hero-name text-2xl font-bold text-white leading-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {display}
              </h1>
              <div className="profile-hero-subrow">
                {handle ? (
                  <span className="profile-hero-handle font-mono text-sm text-[#A5B4FC]">
                    {handle}
                  </span>
                ) : null}
                <span
                  className={`profile-status-badge is-inline status-${status}`}
                  title={
                    status === "in_game" && presence.current_game_title
                      ? `${STATUS_LABEL[status]} · ${presence.current_game_title}`
                      : STATUS_LABEL[status]
                  }
                >
                  <span className="profile-status-dot" />
                  {STATUS_LABEL[status]}
                  {status === "in_game" && presence.current_game_title
                    ? ` · ${presence.current_game_title}`
                    : ""}
                </span>
              </div>
            </div>

            <div className="profile-hero-meta space-y-2.5">
              <p className="profile-hero-bio max-w-xl text-sm leading-relaxed text-[#94A3B8]">
                {profile.bio?.trim() ||
                  (isOwn
                    ? "Add a short bio so friends know your vibe."
                    : "No bio yet.")}
              </p>

              {(showFounder || favoriteSystem) && (
                <div className="profile-flair-row" aria-label="Hardware flair">
                  {showFounder && (
                    <span className="profile-flair-chip is-founder">
                      Vexis Founder
                    </span>
                  )}
                  {favoriteSystem && (
                    <span className="profile-flair-chip is-system">
                      {favoriteSystem}
                    </span>
                  )}
                </div>
              )}

              <p className="profile-member-since font-mono text-[0.7rem] uppercase tracking-[0.14em] text-[#94A3B8]">
                Member since {formatMemberSince(profile.created_at)}
              </p>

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
                        <span className="profile-ghost-btn is-static">
                          Friends ✓
                        </span>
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
                        href={`/messages?peer=${encodeURIComponent(profile.id)}`}
                        className="profile-ghost-btn"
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
                </div>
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
              {(shareHint || friendAction || error) && (
                <p className="text-sm text-[#A5B4FC]" role="status">
                  {error ? (
                    <span className="text-[#FF4D6A]">{error}</span>
                  ) : null}
                  {!shareToast ? shareHint : null}
                  {friendAction}
                </p>
              )}
            </div>
          </div>

          {/* Stat HUD bar */}
          <div
            className="profile-stat-strip mt-8 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]/90 backdrop-blur-md"
            role="group"
            aria-label="Player stats"
          >
            <div className="profile-stat-cell profile-stat-vx">
              <div className="flex items-center gap-1.5">
                <Gem
                  className="h-3.5 w-3.5 shrink-0 text-[#6366F1]"
                  aria-hidden
                />
                <p className="profile-stat-label !m-0">Total VX</p>
              </div>
              <p className="text-2xl font-bold tabular-nums text-white">{vx}</p>
              <p className="text-xs text-[#64748B]">
                {unlockedIds.has(PIONEER_MEDAL_ID)
                  ? "Sync Pioneer"
                  : "Vexis Score"}
              </p>
              {(profile.play_streak_days ?? 0) > 0 ? (
                <span className="vx-streak mt-1" aria-hidden>
                  🔥 {profile.play_streak_days}-Day Streak
                </span>
              ) : null}
            </div>

            <div className="profile-stat-cell profile-stat-sync">
              <p className="profile-stat-label !m-0">Sync Level</p>
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex rounded-full bg-indigo-500/20 px-2 py-0.5 text-[0.65rem] font-bold tracking-wide text-indigo-300">
                  LV. {sync}
                </span>
                <span className="text-xs tabular-nums text-[#64748B]">
                  {progress.intoLevel} / 250 VX
                </span>
              </div>
              <div
                className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/[0.07]"
                aria-hidden
              >
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 shadow-[0_0_12px_rgba(99,102,241,0.45)] transition-[width] duration-300"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-[#64748B]">
                {250 - progress.intoLevel} VX to Level {sync + 1}
              </p>
              <p className="profile-stat-medals-micro text-[0.65rem] tabular-nums text-[#64748B]">
                {unlockedIds.size}
                {catalog.length > 0 ? ` / ${catalog.length}` : ""} Medals
                Unlocked
              </p>
            </div>

            <button
              type="button"
              className="profile-stat-cell profile-stat-tiers text-left transition hover:bg-white/[0.03] cursor-pointer"
              onClick={() => setTab("medals")}
              aria-label="View Medal tiers"
            >
              <p className="profile-stat-label !m-0">Medal tiers</p>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {TIER_ORDER.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.03] px-2.5 py-1"
                    title={`${tiers[t]} ${t}`}
                  >
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ background: MEDAL_TIER_COLORS[t] }}
                      aria-hidden
                    />
                    <span className="font-mono text-[0.62rem] uppercase tracking-wide text-[#94A3B8]">
                      {MEDAL_TIER_SHORT[t]}
                    </span>
                    <span className="ml-auto text-sm font-bold tabular-nums text-white">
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
              <div className="flex items-center gap-1.5">
                <Users
                  className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]"
                  aria-hidden
                />
                <p className="profile-stat-label !m-0">Friends</p>
              </div>
              <p className="text-2xl font-bold tabular-nums text-white">
                {friends.length}
              </p>
            </button>

            <button
              type="button"
              className="profile-stat-cell profile-stat-games text-left transition hover:bg-white/[0.03] cursor-pointer"
              onClick={() => setTab("games")}
              aria-label="View Games and Favorites"
            >
              <div className="flex items-center gap-1.5">
                <Gamepad2
                  className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]"
                  aria-hidden
                />
                <p className="profile-stat-label !m-0">Synced games</p>
              </div>
              <p className="text-2xl font-bold tabular-nums text-white">
                {shelfGames.length}
              </p>
            </button>
          </div>

          {/* Tabs */}
          <div className="profile-tabs" role="tablist" aria-label="Profile sections">
            {TABS.map((t) => (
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
                    <span className="profile-tab-label-short">{t.shortLabel}</span>
                  </>
                ) : (
                  t.label
                )}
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
            ))}
          </div>

          <div className="profile-tab-panel" role="tabpanel">
            {tab === "overview" && (
              <section>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      className="text-lg font-bold text-[#F8FAFC]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      Pinned showcase
                    </h2>
                    <p className="mt-1 text-sm text-[#94A3B8]">
                      Feature your proudest unlocks on your public Vexis card.
                    </p>
                  </div>
                  {isOwn && (
                    <button
                      type="button"
                      className="profile-ghost-btn"
                      onClick={() => setEditShowcase((v) => !v)}
                      disabled={pinBusy}
                    >
                      {editShowcase ? "Done" : "Edit Showcase"}
                    </button>
                  )}
                </div>
                <div className="profile-pinned-grid">
                  {pinned.map((medalId, i) => {
                    const medal = medalId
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
                            />
                            <p className="profile-pinned-title">{medal.title}</p>
                            <p className="profile-pinned-meta">
                              {medal.vx_value} VX · {medal.tier}
                            </p>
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
                      <p className="mt-1 text-sm text-[#94A3B8]">
                        Favorites first, then recent plays synced from desktop.
                      </p>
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
                                withLetterClass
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
                          const row = (
                            <>
                              <VexisAvatar
                                src={peer?.avatar_url ? resolveAvatarSrc(peer.avatar_url) : null}
                                name={name}
                                size="md"
                                status={peer?.status}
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
                                status={peer?.status ?? "offline"}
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
                                status={peer?.status ?? "offline"}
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
                              {STATUS_LABEL[peerPresence.status]}
                              {peerPresence.status === "in_game" &&
                              peerPresence.current_game_title
                                ? ` · ${peerPresence.current_game_title}`
                                : ""}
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

            <fieldset className="profile-banner-picker mt-5">
              <legend className="profile-banner-picker-label">
                Banner theme
              </legend>
              <div className="profile-banner-picker-grid" role="listbox">
                {PROFILE_BANNER_THEMES.map((t) => {
                  const selected = editBanner === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`profile-banner-swatch theme-${t.id}${selected ? " is-selected" : ""}`}
                      style={{ "--swatch": t.swatch } as CSSProperties}
                      onClick={() => setEditBanner(t.id)}
                      title={t.label}
                    >
                      <span className="profile-banner-swatch-preview" aria-hidden />
                      <span className="profile-banner-swatch-name">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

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
                Swipe to preview · tap to equip · Save applies.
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
                  const selected = editFrame === frame.id;
                  return (
                    <button
                      key={frame.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`profile-edit-frame-web${selected ? " is-selected" : ""}${!unlocked ? " is-locked" : ""}`}
                      onClick={() => setEditFrame(frame.id)}
                    >
                      <span className="profile-edit-frame-swatch" aria-hidden>
                        <VexisAvatar
                          src={
                            editAvatar
                              ? resolveAvatarSrc(editAvatar.id)
                              : avatarSrc
                          }
                          fallbackSrc={DEFAULT_POOL_AVATAR}
                          size={40}
                          frameId={frame.id}
                        />
                      </span>
                      <strong>{frame.label}</strong>
                      <span>
                        {unlocked
                          ? selected
                            ? "Equipped"
                            : frame.description
                          : avatarFrameUnlockLabel(frame)}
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

            <div
              className="profile-avatar-tabs"
              role="tablist"
              aria-label="Avatar source"
            >
              <button
                type="button"
                role="tab"
                aria-selected={avatarTab === "pool"}
                className={`profile-avatar-tab${avatarTab === "pool" ? " is-active" : ""}`}
                onClick={() => setAvatarTab("pool")}
              >
                Avatar pool ({AVATAR_POOL.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={avatarTab === "upload"}
                className={`profile-avatar-tab${avatarTab === "upload" ? " is-active" : ""}`}
                onClick={() => setAvatarTab("upload")}
              >
                Upload Custom Photo
              </button>
            </div>

            {avatarTab === "pool" ? (
              <>
                <div
                  className="avatar-pool-grid"
                  role="listbox"
                  aria-label="Avatar pool"
                >
                  {AVATAR_POOL.map((opt) => {
                    const selected = editAvatar?.id === opt.id && !customAvatarFile;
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
                          setCustomAvatarFile(null);
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={opt.src} alt={opt.name} />
                      </button>
                    );
                  })}
                </div>
                {editAvatar && !customAvatarFile && (
                  <p className="mt-2 text-sm text-[#A5B4FC]">
                    Selected: {editAvatar.name}
                  </p>
                )}
              </>
            ) : (
              <AvatarCropUpload
                disabled={busy}
                onFileReady={(file) => {
                  setCustomAvatarFile(file);
                  setEditAvatar(null);
                }}
              />
            )}
            {customAvatarFile && (
              <p className="mt-2 text-sm text-[#A5B4FC]">
                Custom photo ready ({Math.round(customAvatarFile.size / 1024)}{" "}
                KB WebP)
              </p>
            )}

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
