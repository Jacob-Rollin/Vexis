import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useAction, useConvexAuth, useMutation } from "convex/react";
import { useConvexMedalsData } from "../lib/ConvexMedalsDataProvider";
import { useConvexFriends } from "../hooks/useConvexFriends";
import {
  MedalBadge,
  MedalsShowcase,
  ProfileFriendsRail,
  MEDAL_INDIGO,
  MEDAL_TIER_COLORS,
  SYSTEM_MEDALS_SEED,
  buildViewedUserMedalCatalog,
  canonicalizeRaGameId,
  computeSyncLevel,
  displayConsoleSystem,
  displayPresenceStatus,
  ensureProgressLoaded,
  getProgressSnapshot,
  healRaBadgeArtUrl,
  isBountyCatalogMedal,
  isRetiredSystemMedal,
  listMedalsCatalog,
  listUserTrophies,
  medalById,
  mapConvexProfile,
  presenceChromeLabel,
  readLocalUnlockedMedals,
  readRaProgressLastGood,
  resolveAvatarSrc,
  subscribeProgress,
  unlockIdsFromMedalsAndTrophies,
  withSystemMedalSeed,
  canonicalPoolAvatarSrc,
  gameDisplayTitle,
  VexisAvatar,
  type AuthSession,
  type ConvexPublicProfile,
  type DisplayPresenceStatus,
  type MedalCatalogEntry,
  type MedalTier,
  type ProfileFriendsRailItem,
  type ProfileStatus,
  type UserTrophy,
  activePlayStreakDays,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import AvatarPickerModal from "../components/AvatarPickerModal";
import CoverArtImage from "../components/CoverArtImage";
import LinkRaModal from "../components/LinkRaModal";
import ProfileEditModal from "../components/ProfileEditModal";
import ProfileStatsHud from "../components/ProfileStatsHud";
import {
  avatarById,
  displayAvatarSrc,
  getSavedAvatarId,
  saveAvatarId,
  syncLocalPoolFromAvatarUrl,
  type AvatarOption,
} from "../lib/avatars";
import { getAppwrite } from "../lib/appwrite";
import { listFavorites } from "../lib/favorites";
import { copyText, formatGamertag } from "../lib/identity";
import { getPresencePreference } from "../lib/presencePreference";
import { getPlayStats } from "../lib/medalProgressLocal";

type DisplayStatus = ProfileStatus | "away";

function formatLocalPlayHours(playSeconds: number): string {
  const hours = Math.max(0, playSeconds) / 3600;
  if (hours <= 0) return "0h";
  if (hours < 0.1) return "<0.1h";
  if (hours < 10) return `${hours.toFixed(1)}h`;
  return `${Math.round(hours)}h`;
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

type LocalGame = {
  id: string;
  title: string;
  lastPlayedAt: string | null;
  coverArtUrl: string | null;
  coverRemoteUrl?: string | null;
  consoleSystem: string;
  extension?: string;
  filePath?: string;
  remoteGameId?: string | null;
  raGameId?: number | null;
};

/** Profile Medals omit weekly bounties + retired/unshipped system rows. */
const PROFILE_MEDALS_SEED = SYSTEM_MEDALS_SEED.filter(
  (m) => !isBountyCatalogMedal(m.id) && !isRetiredSystemMedal(m.id),
);

function resolveLocalGameForTrophy(
  games: LocalGame[],
  gameId: string | null | undefined,
): LocalGame | undefined {
  const id = (gameId || "").trim();
  if (!id) return undefined;
  return games.find((g) => {
    if (g.id === id || g.remoteGameId === id) return true;
    if (g.raGameId == null || !/^\d+$/.test(id)) return false;
    const a = canonicalizeRaGameId(g.raGameId);
    const b = canonicalizeRaGameId(Number(id));
    return a != null && b != null && a === b;
  });
}

type Props = {
  session: AuthSession;
  onSessionChange: (session: AuthSession | null) => void;
  friendsCount?: number;
  games?: LocalGame[];
  onMedalUnlock?: (medalId: string) => void;
  onSwitchProfile?: () => void;
  /** Medals Friends rail → Friends tab. */
  onOpenFriends?: () => void;
  /** Medals Friends rail → Friend Profile. */
  onOpenFriendProfile?: (peerUserId: string, label: string) => void;
  /**
   * Keep-alive: when Account pane is hidden, skip friends listMine so
   * inactive panes do not keep Convex fan-out hot (app-wide NR).
   */
  queriesEnabled?: boolean;
};

export default function AccountScreen({
  session,
  onSessionChange,
  friendsCount = 0,
  games = [],
  onMedalUnlock,
  // Switch Profile lives on Account Menu / Guide / System — not duplicated here.
  onSwitchProfile: _onSwitchProfile,
  onOpenFriends,
  onOpenFriendProfile,
  queriesEnabled = true,
}: Props) {
  void _onSwitchProfile;
  const { user, profile } = session;
  const { isAuthenticated } = useConvexAuth();
  const friendsApi = useConvexFriends({
    enabled: isAuthenticated && queriesEnabled,
  });
  const updateMine = useMutation(api.profiles.updateMine);
  const convexLinkRa = useMutation(api.profiles.linkRa);
  const convexUnlinkRa = useMutation(api.profiles.unlinkRa);
  const syncRaHardcore = useAction(api.raSync.syncHardcoreOnLink);
  // Explicit seed only (RA link) — listCatalog already unions SYSTEM_MEDALS_SEED.
  const seedCatalog = useMutation(api.medals.seedCatalog);
  // Shell-shared catalog / unlocks / trophies (no Account remount churn).
  const {
    catalog: catalogQuery,
    mine: myMedalsQuery,
    trophies: myTrophiesQuery,
  } = useConvexMedalsData();
  const [localProfile, setLocalProfile] = useState(profile);
  const [poolId, setPoolId] = useState<string | null>(() =>
    syncLocalPoolFromAvatarUrl(profile?.avatar_url) ?? getSavedAvatarId(),
  );
  const [showPicker, setShowPicker] = useState(false);

  useEffect(() => {
    setLocalProfile(profile);
    setRaDraft(profile?.ra_username ?? "");
    const synced = syncLocalPoolFromAvatarUrl(profile?.avatar_url);
    if (synced) setPoolId(synced);
  }, [profile]);
  const [editOpen, setEditOpen] = useState(false);
  const [linkRaOpen, setLinkRaOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [raDraft, setRaDraft] = useState(profile?.ra_username ?? "");
  const [raPassword, setRaPassword] = useState("");
  const [raStatusLabel, setRaStatusLabel] = useState<string | null>(null);
  const [raReadyForInGame, setRaReadyForInGame] = useState(false);
  const [raInlineError, setRaInlineError] = useState<string | null>(null);
  const [raInlineNotice, setRaInlineNotice] = useState<string | null>(null);
  const raPasswordRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cloudUser = profile?.ra_username ?? null;
      const status = await window.retroConsole?.ra?.getStatus?.(cloudUser);
      if (cancelled || !status) return;
      setRaStatusLabel(status.statusLabel);
      setRaReadyForInGame(status.readyForInGame);
      // Silent: import cheevos from RetroArch.cfg when cloud username exists.
      if (cloudUser && !status.hasToken) {
        const imported = await window.retroConsole?.ra?.importFromRetroArch?.(
          cloudUser,
        );
        if (!cancelled && imported) {
          setRaStatusLabel(
            imported.statusLabel.includes("Not linked") && cloudUser
              ? "Not ready — enter your RA password once so Play tracks unlocks."
              : imported.statusLabel,
          );
          setRaReadyForInGame(imported.readyForInGame);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profile?.ra_username]);

  const display =
    localProfile?.display_name ||
    localProfile?.username ||
    user.name ||
    "Player";
  const tag = formatGamertag(localProfile?.username || display, user.$id);
  const handle = localProfile?.username
    ? `@${localProfile.username}`
    : `@${tag.split("#")[0] || "player"}`;
  const poolAvatar = avatarById(poolId);
  const avatarSrc =
    displayAvatarSrc(localProfile?.avatar_url) || poolAvatar?.src || null;

  const [medalCatalog, setMedalCatalog] = useState<MedalCatalogEntry[]>(() => {
    const snap = getProgressSnapshot();
    const remote =
      snap?.userId === user.$id && snap.catalog.length
        ? snap.catalog
        : [];
    const unlocked =
      snap?.userId === user.$id
        ? new Set(snap.unlockedIds)
        : new Set<string>();
    for (const id of readLocalUnlockedMedals(user.$id)) unlocked.add(id);
    return buildViewedUserMedalCatalog(
      remote,
      unlocked,
      [],
      PROFILE_MEDALS_SEED,
    );
  });
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => {
    const snap = getProgressSnapshot();
    const ids =
      snap?.userId === user.$id
        ? new Set(snap.unlockedIds)
        : new Set<string>();
    for (const id of readLocalUnlockedMedals(user.$id)) ids.add(id);
    return ids;
  });
  const [trophies, setTrophies] = useState<UserTrophy[]>([]);
  /** Cold Profile: Convex medals/trophies not hydrated yet — section skeletons only. */
  const medalsHydrating =
    isAuthenticated &&
    (myMedalsQuery === undefined || myTrophiesQuery === undefined);

  // Convex is source of truth for Profile Medals (Appwrite hard-cut).
  useEffect(() => {
    if (!isAuthenticated) return;
    // null = auth token not ready — keep prior/local paint, never stomp to 0.
    if (
      myMedalsQuery === undefined ||
      myMedalsQuery === null ||
      myTrophiesQuery === undefined ||
      myTrophiesQuery === null
    ) {
      return;
    }
    const catRaw = (catalogQuery as MedalCatalogEntry[] | undefined) ?? [];
    const owned = (
      myMedalsQuery as Array<{ medal_id: string }>
    ).map((m) => m.medal_id);
    const peerTrophies = (
      myTrophiesQuery as Array<{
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
    // Match web ProfileView: Convex listMine + trophies are earned SoT.
    // No optimistic first_boot / first_friend chrome (MedalRuntime awards those).
    // Exclude weekly bounty-* from Profile Medals (dropdown strip owns those).
    const unlocked = unlockIdsFromMedalsAndTrophies(owned, peerTrophies);
    for (const id of [...unlocked]) {
      if (isBountyCatalogMedal(id)) unlocked.delete(id);
    }
    const snap = getProgressSnapshot();
    const remote =
      catRaw.length > 0
        ? catRaw
        : snap?.userId === user.$id && snap.catalog.length
          ? snap.catalog
          : [];
    const base = withSystemMedalSeed(remote, PROFILE_MEDALS_SEED);
    setTrophies(peerTrophies);
    setUnlockedIds(unlocked);
    setMedalCatalog(
      buildViewedUserMedalCatalog(
        base,
        unlocked,
        peerTrophies,
        PROFILE_MEDALS_SEED,
      ),
    );
  }, [
    isAuthenticated,
    user.$id,
    catalogQuery,
    myMedalsQuery,
    myTrophiesQuery,
  ]);

  // Live RA awards while Profile is open — merge progress-store unlocks into Games.
  // Appwrite path kept only when Convex auth is off (legacy).
  useEffect(() => {
    const clients = getAppwrite();
    let cancelled = false;
    void (async () => {
      if (!clients || isAuthenticated) return;
      await ensureProgressLoaded(clients, user.$id).catch(() => null);
      const [remote, trophyRaw] = await Promise.all([
        listMedalsCatalog(clients).catch(() => [] as MedalCatalogEntry[]),
        listUserTrophies(clients, user.$id).catch(() => [] as UserTrophy[]),
      ]);
      if (cancelled) return;
      const snap = getProgressSnapshot();
      const unlocked =
        snap?.userId === user.$id ? snap.unlockedIds : new Set<string>();
      const ownTrophies = trophyRaw.filter((t) => t.user_id === user.$id);
      const base = withSystemMedalSeed(
        remote.length > 0 ? remote : snap?.catalog?.length ? snap.catalog : [],
        PROFILE_MEDALS_SEED,
      );
      setMedalCatalog(
        buildViewedUserMedalCatalog(
          base,
          unlocked,
          ownTrophies,
          PROFILE_MEDALS_SEED,
        ),
      );
      setUnlockedIds(new Set(unlocked));
      setTrophies(ownTrophies);
    })();
    const unsub = subscribeProgress((snap) => {
      if (!snap || snap.userId !== user.$id) return;
      // Convex listMine owns Profile unlock paint while authenticated.
      // Merging localStorage here made desktop show First Light / Pad Pilot /
      // etc. as earned while web (Convex-only) still showed them locked.
      if (isAuthenticated) return;
      setUnlockedIds((prev) => {
        const next = new Set(prev);
        for (const id of snap.unlockedIds) next.add(id);
        for (const id of readLocalUnlockedMedals(user.$id)) next.add(id);
        setMedalCatalog((catalogPrev) => {
          const remote =
            snap.catalog.length > 0
              ? snap.catalog
              : catalogPrev.length
                ? catalogPrev
                : [];
          return buildViewedUserMedalCatalog(
            withSystemMedalSeed(remote, PROFILE_MEDALS_SEED),
            next,
            trophies,
            PROFILE_MEDALS_SEED,
          );
        });
        return next;
      });
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [user.$id, isAuthenticated, trophies]);

  const medalImageById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of trophies) {
      if (t.ra_achievement_id == null) continue;
      const healed = healRaBadgeArtUrl(t.badge_url);
      if (healed) map[`ra-${t.ra_achievement_id}`] = healed;
    }
    return map;
  }, [trophies]);

  const medalCoverById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of trophies) {
      if (t.ra_achievement_id == null || !t.game_id) continue;
      const g = resolveLocalGameForTrophy(games, t.game_id);
      const cover = g?.coverRemoteUrl || g?.coverArtUrl;
      if (cover) map[`ra-${t.ra_achievement_id}`] = cover;
    }
    return map;
  }, [trophies, games]);

  const medalGameTitleById = useMemo(() => {
    const map: Record<string, string> = {};
    const raUser = (localProfile?.ra_username || "").trim();
    const peekRaTitle = (gameId: string | null | undefined) => {
      const raw = (gameId || "").trim();
      if (!raUser || !/^\d+$/.test(raw)) return null;
      const raGameId = Number(raw);
      if (!Number.isFinite(raGameId) || raGameId <= 0) return null;
      const last = readRaProgressLastGood({ username: raUser, raGameId });
      const title = last?.title?.trim();
      return title ? gameDisplayTitle(title) : null;
    };
    for (const t of trophies) {
      if (t.ra_achievement_id == null) continue;
      const medalId = `ra-${t.ra_achievement_id}`;
      const g = resolveLocalGameForTrophy(games, t.game_id);
      const title = g?.title?.trim();
      if (title) {
        map[medalId] = gameDisplayTitle(title);
        continue;
      }
      const peeked = peekRaTitle(t.game_id);
      if (peeked) map[medalId] = peeked;
    }
    for (const m of medalCatalog) {
      if (map[m.id] || m.unlock_type !== "game" || !m.game_id) continue;
      const g = resolveLocalGameForTrophy(games, m.game_id);
      const title = g?.title?.trim();
      if (title) {
        map[m.id] = gameDisplayTitle(title);
        continue;
      }
      const peeked = peekRaTitle(m.game_id);
      if (peeked) map[m.id] = peeked;
    }
    return map;
  }, [trophies, games, medalCatalog, localProfile?.ra_username]);

  const acceptedFriends = useMemo(
    () =>
      friendsApi.friends.filter((f) => f.friendship.status === "accepted"),
    [friendsApi.friends],
  );

  const medalsFriendsRail = useMemo((): ProfileFriendsRailItem[] => {
    return acceptedFriends.map((f) => {
      const peer = f.peer;
      const name =
        peer?.display_name || peer?.username || f.peerUserId.slice(0, 8);
      const status = displayPresenceStatus(peer);
      const presence = presenceChromeLabel(peer, { density: "compact" });
      const sync =
        peer && typeof peer.vx_score === "number"
          ? `Sync ${computeSyncLevel(peer.vx_score)}`
          : null;
      return {
        id: f.friendship.id,
        peerUserId: f.peerUserId,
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
  }, [acceptedFriends]);

  const pinnedMedals = [0, 1, 2].map((i) => {
    const id = localProfile?.pinned_medals?.[i];
    if (!id || isBountyCatalogMedal(id)) return null;
    const known =
      medalById(id) ?? medalCatalog.find((m) => m.id === id) ?? null;
    if (known && !isBountyCatalogMedal(known.id)) return known;
    if (isBountyCatalogMedal(id)) return null;
    // Pin id present but not in catalog yet — still show the slot.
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

  const displayStatus: DisplayStatus = (() => {
    const status = localProfile?.status ?? "offline";
    if (status === "in_game") return "in_game";
    if (status === "offline") return "offline";
    const choice = getPresencePreference(user.$id, status);
    if (choice === "away") return "away";
    if (choice === "offline") return "offline";
    return "online";
  })();
  const presenceLabel = localProfile
    ? presenceChromeLabel(
        {
          status: localProfile.status ?? "offline",
          current_game_title: localProfile.current_game_title ?? null,
          current_console: localProfile.current_console ?? null,
          updated_at: localProfile.updated_at,
        },
        {
          density: "long",
          statusOverride: displayStatus as DisplayPresenceStatus,
        },
      )
    : "Offline";

  const shelfGames = useMemo(() => {
    const favIds = new Set(listFavorites(user.$id));
    const byId = new Map(games.map((g) => [g.id, g]));
    const ordered: LocalGame[] = [];
    const seen = new Set<string>();
    for (const id of favIds) {
      const g = byId.get(id);
      if (!g || seen.has(g.id)) continue;
      seen.add(g.id);
      ordered.push(g);
      if (ordered.length >= 3) return ordered;
    }
    const recent = [...games]
      .filter((g) => g.lastPlayedAt)
      .sort((a, b) =>
        (b.lastPlayedAt ?? "").localeCompare(a.lastPlayedAt ?? ""),
      );
    for (const g of recent) {
      if (seen.has(g.id)) continue;
      seen.add(g.id);
      ordered.push(g);
      if (ordered.length >= 3) break;
    }
    if (ordered.length < 3) {
      for (const g of games) {
        if (seen.has(g.id)) continue;
        seen.add(g.id);
        ordered.push(g);
        if (ordered.length >= 3) break;
      }
    }
    return ordered;
  }, [games, user.$id]);

  function rememberUnlock(medalId: string) {
    try {
      const key = `vexis.medals.unlocked.${user.$id}`;
      const raw = window.localStorage.getItem(key);
      const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
      if (!list.includes(medalId)) {
        list.push(medalId);
        window.localStorage.setItem(key, JSON.stringify(list));
      }
    } catch {
      // ignore
    }
    onMedalUnlock?.(medalId);
  }

  async function handlePoolSelect(avatar: AvatarOption) {
    if (!localProfile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      // Canonical static pool path via Convex — never Electron assetUrl / file://
      // and never Appwrite (hard-cut). Friends read the same avatar_url.
      const raw = await updateMine({
        avatarUrl: canonicalPoolAvatarSrc(avatar.id),
      });
      const next = mapConvexProfile(raw as ConvexPublicProfile);
      saveAvatarId(avatar.id);
      setPoolId(avatar.id);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
      setNotice(`Avatar set to ${avatar.name}.`);
      setShowPicker(false);
      rememberUnlock("sys_set_avatar");
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  async function copyTag() {
    try {
      await copyText(tag);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setError("Could not copy Vexis ID");
    }
  }

  function readRaPasswordField(): string {
    const fromState = raPassword.trim();
    if (fromState) return fromState;
    // OSK may have updated the DOM before React state caught up.
    return (raPasswordRef.current?.value || "").trim();
  }

  /** Unlinked popup: cloud link + local RetroArch token in one Enable in-game step. */
  async function linkRa() {
    if (!localProfile) return;
    const nextName = raDraft.trim().slice(0, 64);
    const secret = readRaPasswordField();
    if (!nextName) {
      setError("Enter your RetroAchievements username.");
      setRaInlineError("Enter your RetroAchievements username.");
      return;
    }
    if (!secret) {
      setError("Enter your RA password to enable in-game hardcore.");
      setRaInlineError("Enter your RA password to enable in-game hardcore.");
      return;
    }
    if (!window.retroConsole?.ra?.link) {
      setRaInlineError(
        "RA credentials API unavailable — restart the desktop app.",
      );
      setError("RA credentials API unavailable — restart the desktop app.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setRaInlineError(null);
    setRaInlineNotice(null);
    try {
      // Cloud link first (Convex) — same fields as web Profile.
      await seedCatalog({}).catch(() => undefined);
      const linkedRaw = (await convexLinkRa({
        raUsername: nextName,
      })) as ConvexPublicProfile;
      const linked = {
        ...mapConvexProfile(linkedRaw),
        ra_username: linkedRaw.ra_username?.trim() || nextName,
      };
      setLocalProfile(linked);
      setRaDraft(linked.ra_username ?? nextName);
      onSessionChange({ user, profile: linked });

      // Import prior hardcore → medals/VX (idempotent via award_key).
      const sync = await syncRaHardcore({}).catch(() => null);
      if (sync && typeof sync.vx_score === "number") {
        const withVx = {
          ...linked,
          vx_score: sync.vx_score,
          sync_level: sync.sync_level ?? linked.sync_level,
        };
        setLocalProfile(withVx);
        onSessionChange({ user, profile: withVx });
      }

      // Local RetroArch token (password stays on-device).
      let local = await window.retroConsole.ra.link({
        username: nextName,
        password: secret,
      });
      if (!local.ok && secret.length >= 16 && !/\s/.test(secret)) {
        local = await window.retroConsole.ra.link({
          username: nextName,
          token: secret,
        });
      }
      if (!local.ok) {
        // Cloud link succeeded — surface password issue without rolling back.
        setRaInlineError(local.message);
        setError(local.message);
        setRaReadyForInGame(false);
        setRaStatusLabel(
          local.status?.statusLabel ||
            "Not ready — enter your RA password once so Play tracks unlocks.",
        );
      } else {
        setRaStatusLabel(local.status.statusLabel);
        setRaReadyForInGame(local.status.readyForInGame);
        setRaPassword("");
        if (raPasswordRef.current) raPasswordRef.current.value = "";
        const importNote =
          sync?.ok && typeof sync.awarded === "number"
            ? ` Imported ${sync.scanned} hardcore (${sync.awarded} new).`
            : sync && !sync.ok
              ? ` ${sync.error || "Hardcore import pending."}`
              : "";
        const msg = `${local.message}${importNote}`;
        setNotice(msg);
        setRaInlineNotice(msg);
      }
      rememberUnlock("sys_ra_linked");
    } catch (err) {
      const msg = formatErr(err);
      setError(msg);
      setRaInlineError(msg);
    } finally {
      setBusy(false);
    }
  }

  /** Cloud already linked — password/token → local RetroArch cheevos only. */
  async function completeRaToken() {
    const name =
      (localProfile?.ra_username || raDraft).trim().slice(0, 64) || "";
    const secret = readRaPasswordField();
    if (!name) {
      setRaInlineError("Link an RA username first.");
      setError("Link an RA username first.");
      return;
    }
    if (!secret) {
      setRaInlineError("Enter your RA password (or paste a login token).");
      setError("Enter your RA password (or paste a login token).");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setRaInlineError(null);
    setRaInlineNotice(null);
    try {
      if (!window.retroConsole?.ra?.link) {
        setRaInlineError(
          "RA credentials API unavailable — restart the desktop app.",
        );
        setError("RA credentials API unavailable — restart the desktop app.");
        return;
      }
      let local = await window.retroConsole.ra.link({
        username: name,
        password: secret,
      });
      if (!local.ok && secret.length >= 16 && !/\s/.test(secret)) {
        local = await window.retroConsole.ra.link({
          username: name,
          token: secret,
        });
      }
      if (!local.ok) {
        setRaInlineError(local.message || "Could not store RA credentials.");
        setError(local.message || "Could not store RA credentials.");
        return;
      }
      setRaPassword("");
      if (raPasswordRef.current) raPasswordRef.current.value = "";
      const refreshed =
        (await window.retroConsole.ra.getStatus?.(name)) ?? local.status;
      setRaStatusLabel(refreshed.statusLabel);
      setRaReadyForInGame(refreshed.readyForInGame);
      setRaInlineNotice(local.message);
      setNotice(local.message);
    } catch (err) {
      const msg = formatErr(err);
      setRaInlineError(msg);
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function unlinkRa() {
    if (!localProfile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    setRaInlineError(null);
    setRaInlineNotice(null);
    try {
      // Clear local RetroArch token first (does not need cloud).
      await window.retroConsole?.ra?.unlink?.();
      const clearedRaw = (await convexUnlinkRa(
        {},
      )) as ConvexPublicProfile;
      const next = mapConvexProfile(clearedRaw);
      setLocalProfile(next);
      setRaDraft("");
      setRaPassword("");
      if (raPasswordRef.current) raPasswordRef.current.value = "";
      setRaReadyForInGame(false);
      setRaStatusLabel("Not linked — add your RA username on Profile.");
      onSessionChange({ user, profile: next });
      setNotice("RetroAchievements unlinked.");
      setRaInlineNotice("RetroAchievements unlinked.");
    } catch (err) {
      setError(formatErr(err));
      setRaInlineError(formatErr(err));
    } finally {
      setBusy(false);
    }
  }

  const vxScore = localProfile?.vx_score ?? 0;
  const syncLevel = localProfile?.sync_level ?? 1;
  /** Progress within the current 250-VX band (e.g. 300 → 50 → 20% toward 500). */
  const intoLevel = ((vxScore % 250) + 250) % 250;
  const nextLevelThreshold = (Math.floor(vxScore / 250) + 1) * 250;
  const syncPct = Math.min(100, (intoLevel / 250) * 100);
  const favIdSet = useMemo(
    () => new Set(listFavorites(user.$id)),
    [user.$id, games],
  );
  const medalsUnlocked = unlockedIds.size;
  const medalsTotal = Math.max(medalCatalog.length, PROFILE_MEDALS_SEED.length);
  const favoriteConsole = useMemo(() => {
    // Explicit Edit Profile pick wins; otherwise infer from favorites / shelf.
    const picked = localProfile?.favorite_system?.trim();
    if (picked) return picked;
    const favGames = games.filter((g) => favIdSet.has(g.id));
    const pool = favGames.length > 0 ? favGames : shelfGames;
    if (pool.length === 0) return null;
    const counts = new Map<string, number>();
    for (const g of pool) {
      const label = displayConsoleSystem({
        extension: g.extension || "",
        consoleSystem: g.consoleSystem,
        filePath: g.filePath,
      });
      if (!label || label === "Unknown") continue;
      counts.set(label, (counts.get(label) ?? 0) + 1);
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
  }, [localProfile?.favorite_system, games, favIdSet, shelfGames]);

  const localPlay = useMemo(() => getPlayStats(user.$id), [user.$id, games]);
  const localHoursLabel = formatLocalPlayHours(localPlay.playSeconds);
  const systemsPlayed = useMemo(() => {
    // Path-aware labels so PS1 and PS2 stay distinct (never collapse to one).
    const set = new Set(
      games
        .map((g) =>
          displayConsoleSystem({
            extension: g.extension || "",
            consoleSystem: g.consoleSystem,
            filePath: g.filePath,
          }),
        )
        .filter((label) => label && label !== "Unknown"),
    );
    return set.size;
  }, [games]);

  return (
    <div
      className="screen-pad animate-fade-up account-profile-screen"
      data-console-scroll-y
    >
      <div className="account-profile-hub account-profile-hub--wide">
        <div className="account-profile-hub-left">
          <header
            className={`account-gamer-hero${localProfile?.signature_game_cover ? " has-signature" : ""}`}
            style={
              {
                "--medal-indigo": MEDAL_INDIGO,
                ...(localProfile?.signature_game_cover
                  ? {
                      "--vx-signature-cover": `url(${JSON.stringify(localProfile.signature_game_cover)})`,
                    }
                  : {}),
              } as CSSProperties
            }
          >
            <div className="account-gamer-identity">
              <VexisAvatar // pragma: allowlist secret
                src={avatarSrc}
                name={display || "Player"}
                size="lg"
                frameId={localProfile?.avatar_frame}
                status={displayStatus}
                showStatus
                className="vx-profile-avatar account-gamer-avatar"
              />
              <div className="account-gamer-stack">
                {/* 1) Display name + streak */}
                <div className="account-gamer-name-row">
                  <p className="vx-profile-name">{display}</p>
                  {activePlayStreakDays(localProfile) > 0 ? (
                    <span
                      className="vx-streak"
                      title="Play streak"
                      aria-hidden
                    >
                      🔥 {activePlayStreakDays(localProfile)}-Day Streak
                    </span>
                  ) : null}
                </div>
                <p className="account-gamer-meta">
                  <span className="account-gamer-handle">
                    {copied ? "Copied!" : handle}
                  </span>
                  <span
                    className={`account-gamer-status-pill status-${displayStatus}${
                      displayStatus === "in_game" ? " is-pulse" : ""
                    }`}
                  >
                    {presenceLabel}
                  </span>
                  <span className="account-gamer-dot" aria-hidden>
                    ·
                  </span>
                  <span>
                    {friendsCount} friend{friendsCount === 1 ? "" : "s"}
                  </span>
                </p>

                {localProfile?.signature_game_title ? (
                  <p className="account-gamer-signature" title="Signature game">
                    Signature · {localProfile.signature_game_title}
                  </p>
                ) : null}

                {localProfile?.bio ? (
                  <p className="account-gamer-bio">{localProfile.bio}</p>
                ) : (
                  <p className="account-gamer-bio is-empty">
                    No bio yet — Edit Profile to add one.
                  </p>
                )}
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
              aria-label="Profile actions"
            >
              <button
                type="button"
                className="account-profile-action"
                data-console-focus="account-edit-profile"
                onClick={() => setEditOpen(true)}
                disabled={busy || !localProfile}
              >
                Edit Profile
              </button>
              <button
                type="button"
                className="account-profile-action"
                data-console-focus="account-change-avatar"
                onClick={() => setShowPicker(true)}
                disabled={busy || !localProfile}
              >
                Change Avatar
              </button>
              <button
                type="button"
                className="account-profile-action"
                data-console-focus="account-link-ra"
                onClick={() => setLinkRaOpen(true)}
                disabled={busy || !localProfile}
                title={
                  localProfile?.ra_username
                    ? "Manage RetroAchievements"
                    : "Link RetroAchievements"
                }
              >
                RA Link
              </button>
              <button
                type="button"
                className="account-profile-action"
                data-console-focus="account-copy-id"
                onClick={() => void copyTag()}
                title="Copy Vexis ID" // pragma: allowlist secret
              >
                Copy ID
              </button>
            </div>
          </header>
        </div>

        <div className="account-profile-hub-right">
          <section
            className="account-showcase-rail"
            aria-label="Showcase and recent games"
          >
            <div className="account-showcase-rail-section account-pinned-block">
              <h2 className="account-showcase-rail-title">Showcase</h2>
              {pinnedMedals.every((m) => !m) ? (
                <p className="text-sm text-console-muted">
                  Pin up to 3 Medals from Edit Profile.
                </p>
              ) : (
                <ul className="account-pinned-medals account-pinned-medals--showcase">
                  {pinnedMedals.map((medal, i) =>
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
              )}
            </div>

            <div
              className="account-showcase-rail-section account-games-strip"
              aria-label="Favorite and recent games"
            >
              <h2 className="account-showcase-rail-title">
                Favorite & Recent Games
              </h2>
              {shelfGames.length === 0 ? (
                <p className="text-sm text-console-muted">
                  Favorites and recent plays show up here.
                </p>
              ) : (
                <ul className="account-games-covers">
                  {shelfGames.map((g) => {
                    const cover = g.coverRemoteUrl || g.coverArtUrl;
                    const title = gameDisplayTitle(g.title);
                    const isFav = favIdSet.has(g.id);
                    return (
                      <li
                        key={g.id}
                        className="account-games-cover"
                        title={
                          isFav ? `${title} · Favorite` : `${title} · Recent`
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
          </section>
        </div>

        <ProfileStatsHud
          hoursLabel={localHoursLabel}
          medalsUnlocked={medalsUnlocked}
          medalsTotal={medalsTotal}
          gameCount={games.length}
          systemCount={systemsPlayed}
          favoriteConsole={favoriteConsole}
        />
      </div>

      {medalsHydrating ? (
        <div
          className="mt-10 profile-cold-skeleton-medals"
          role="status"
          aria-label="Loading medals"
        >
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="console-skeleton-card" aria-hidden />
          ))}
        </div>
      ) : (
        <div className="mt-10 profile-medals-with-friends">
          <MedalsShowcase
            catalog={medalCatalog}
            unlockedIds={unlockedIds}
            hideUnlockSummary
            imageByMedalId={medalImageById}
            coverByMedalId={medalCoverById}
            gameTitleByMedalId={medalGameTitleById}
          />
          <ProfileFriendsRail
            title={`Friends (${acceptedFriends.length})`}
            friends={medalsFriendsRail}
            emptyLabel="Add friends to see them beside your Medals."
            onViewAll={onOpenFriends}
            onSelect={(item) => {
              onOpenFriendProfile?.(item.peerUserId, item.name);
            }}
          />
        </div>
      )}

      {notice && (
        <p className="mt-4 text-sm text-console-brand-bright" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="mt-4 text-sm text-console-danger" role="alert">
          {error}
        </p>
      )}
      {!localProfile && (
        <p className="mt-4 text-sm text-console-warn">
          Profile document missing — finish Convex sign-up / bootstrap a profile.
        </p>
      )}

      <AvatarPickerModal
        open={showPicker}
        selectedId={poolId}
        disabled={busy || !localProfile}
        onClose={() => setShowPicker(false)}
        onSelect={(avatar) => void handlePoolSelect(avatar)}
      />

      <ProfileEditModal
        open={editOpen}
        session={{ user, profile: localProfile }}
        onClose={() => setEditOpen(false)}
        onSessionChange={(next) => {
          setLocalProfile(next.profile);
          onSessionChange(next);
        }}
        onMedalUnlock={(id) => rememberUnlock(id)}
        games={games}
        medalCatalog={medalCatalog}
        unlockedIds={unlockedIds}
        medalImageById={medalImageById}
        medalCoverById={medalCoverById}
      />

      <LinkRaModal
        open={linkRaOpen}
        busy={busy}
        raUsername={localProfile?.ra_username ?? null}
        readyForInGame={raReadyForInGame}
        statusLabel={raStatusLabel}
        draftUsername={raDraft}
        password={raPassword}
        inlineError={raInlineError}
        inlineNotice={raInlineNotice}
        passwordRef={raPasswordRef}
        onDraftUsernameChange={(v) => {
          setRaDraft(v);
          setRaInlineError(null);
        }}
        onPasswordChange={(v) => {
          setRaPassword(v);
          setRaInlineError(null);
        }}
        onLink={() => void linkRa()}
        onEnableInGame={() => void completeRaToken()}
        onUnlink={() => void unlinkRa()}
        onClose={() => setLinkRaOpen(false)}
      />
    </div>
  );
}

function formatErr(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    return String((err as { message: string }).message);
  }
  return "Account update failed.";
}
