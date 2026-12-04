import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useAction, useMutation } from "convex/react";
import {
  MedalBadge,
  MedalsShowcase,
  MEDAL_INDIGO,
  MEDAL_TIER_COLORS,
  SYSTEM_MEDALS_SEED,
  buildViewedUserMedalCatalog,
  displayConsoleSystem,
  ensureProgressLoaded,
  fetchMedalUnlockCounts,
  getProgressSnapshot,
  listMedalsCatalog,
  listUserTrophies,
  medalById,
  mapConvexProfile,
  subscribeProgress,
  canonicalPoolAvatarSrc,
  gameDisplayTitle,
  updateProfile,
  uploadAvatar,
  VexisAvatar,
  type AuthSession,
  type ConvexPublicProfile,
  type MedalCatalogEntry,
  type MedalTier,
  type ProfileStatus,
  type UserTrophy,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import AvatarPickerModal from "../components/AvatarPickerModal";
import ProfileEditModal from "../components/ProfileEditModal";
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

type DisplayStatus = ProfileStatus | "away";

function statusPillLabel(
  status: DisplayStatus,
  gameTitle: string | null | undefined,
): string {
  if (status === "in_game") {
    return gameTitle ? `Playing ${gameTitle}` : "Playing";
  }
  if (status === "online") return "Online";
  if (status === "away") return "Away";
  return "Offline";
}

/** 3:4 contain-over-blur — letter fallback only when no usable cover. */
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
        <>
          <img
            className="account-games-cover-blur"
            src={cover!}
            alt=""
            aria-hidden
          />
          <img
            className="account-games-cover-contain"
            src={cover!}
            alt=""
            onError={() => setFailed(true)}
          />
        </>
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
};

type Props = {
  session: AuthSession;
  onSessionChange: (session: AuthSession | null) => void;
  friendsCount?: number;
  games?: LocalGame[];
  onMedalUnlock?: (medalId: string) => void;
  onSwitchProfile?: () => void;
};

export default function AccountScreen({
  session,
  onSessionChange,
  friendsCount = 0,
  games = [],
  onMedalUnlock,
  // Switch Profile lives on Account Menu / Guide / System — not duplicated here.
  onSwitchProfile: _onSwitchProfile,
}: Props) {
  void _onSwitchProfile;
  const { user, profile } = session;
  const convexLinkRa = useMutation(api.profiles.linkRa);
  const convexUnlinkRa = useMutation(api.profiles.unlinkRa);
  const syncRaHardcore = useAction(api.raSync.syncHardcoreOnLink);
  const seedCatalog = useMutation(api.medals.seedCatalog);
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
              ? "Username linked — enter your RA password once to enable in-game hardcore."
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
        : [...SYSTEM_MEDALS_SEED];
    const unlocked =
      snap?.userId === user.$id ? snap.unlockedIds : new Set<string>();
    return buildViewedUserMedalCatalog(remote, unlocked);
  });
  const [unlockCounts, setUnlockCounts] = useState<Map<string, number>>(
    () => new Map(),
  );

  useEffect(() => {
    let cancelled = false;
    void fetchMedalUnlockCounts()
      .then((map) => {
        if (!cancelled) setUnlockCounts(map);
      })
      .catch(() => {
        /* cold D1 */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const unlockedIds = useMemo(() => {
    const fromStore = (() => {
      const snap = getProgressSnapshot();
      if (snap?.userId === user.$id && snap.unlockedIds.size) {
        return new Set(snap.unlockedIds);
      }
      return null;
    })();
    try {
      const raw = window.localStorage.getItem(`vexis.medals.unlocked.${user.$id}`);
      if (!raw) return fromStore ?? new Set<string>();
      const parsed = JSON.parse(raw) as string[];
      const local = new Set(Array.isArray(parsed) ? parsed : []);
      if (!fromStore) return local;
      for (const id of fromStore) local.add(id);
      return local;
    } catch {
      return fromStore ?? new Set<string>();
    }
  }, [user.$id, localProfile?.vx_score, medalCatalog]);

  const [trophies, setTrophies] = useState<UserTrophy[]>([]);

  useEffect(() => {
    const clients = getAppwrite();
    let cancelled = false;
    void (async () => {
      if (clients) {
        await ensureProgressLoaded(clients, user.$id).catch(() => null);
        const [remote, trophyRaw] = await Promise.all([
          listMedalsCatalog(clients).catch(() => [] as MedalCatalogEntry[]),
          listUserTrophies(clients, user.$id).catch(() => [] as UserTrophy[]),
        ]);
        if (cancelled) return;
        const snap = getProgressSnapshot();
        const unlocked =
          snap?.userId === user.$id
            ? snap.unlockedIds
            : new Set<string>();
        const ownTrophies = trophyRaw.filter((t) => t.user_id === user.$id);
        const base =
          remote.length > 0
            ? remote
            : snap?.catalog?.length
              ? snap.catalog
              : [...SYSTEM_MEDALS_SEED];
        setMedalCatalog(
          buildViewedUserMedalCatalog(base, unlocked, ownTrophies),
        );
        setTrophies(ownTrophies);
      }
    })();
    const unsub = subscribeProgress((snap) => {
      if (!snap || snap.userId !== user.$id) return;
      // Trophies already applied on load; unlockedIds synthesize any new ra-*.
      setMedalCatalog(
        buildViewedUserMedalCatalog(
          snap.catalog.length ? snap.catalog : [...SYSTEM_MEDALS_SEED],
          snap.unlockedIds,
        ),
      );
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [user.$id]);

  const medalImageById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of trophies) {
      if (t.ra_achievement_id == null || !t.badge_url) continue;
      map[`ra-${t.ra_achievement_id}`] = t.badge_url;
    }
    return map;
  }, [trophies]);

  const medalCoverById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const t of trophies) {
      if (t.ra_achievement_id == null || !t.game_id) continue;
      const g = games.find((x) => x.id === t.game_id);
      const cover = g?.coverRemoteUrl || g?.coverArtUrl;
      if (cover) map[`ra-${t.ra_achievement_id}`] = cover;
    }
    return map;
  }, [trophies, games]);

  const pinnedMedals = (localProfile?.pinned_medals ?? [])
    .map((id) => medalById(id))
    .filter(Boolean)
    .slice(0, 3);

  const displayStatus: DisplayStatus = (() => {
    const status = localProfile?.status ?? "offline";
    if (status === "in_game") return "in_game";
    if (status === "offline") return "offline";
    const choice = getPresencePreference(user.$id, status);
    if (choice === "away") return "away";
    if (choice === "offline") return "offline";
    return "online";
  })();
  const presenceLabel = statusPillLabel(
    displayStatus,
    localProfile?.current_game_title,
  );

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
      if (ordered.length >= 4) return ordered;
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
      if (ordered.length >= 4) break;
    }
    if (ordered.length < 4) {
      for (const g of games) {
        if (seen.has(g.id)) continue;
        seen.add(g.id);
        ordered.push(g);
        if (ordered.length >= 4) break;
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
    const clients = getAppwrite();
    if (!clients || !localProfile) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      // Store the canonical static pool path — never Electron assetUrl / file://
      // so web, friends, and desktop all resolve the same portrait.
      const next = await updateProfile(clients, localProfile.id, {
        avatar_url: canonicalPoolAvatarSrc(avatar.id),
      });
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

  async function handleCustomUpload(file: File | undefined) {
    const clients = getAppwrite();
    if (!clients || !localProfile || !file) return;
    setBusy(true);
    setError(null);
    try {
      const next = await uploadAvatar(clients, localProfile.id, file);
      setLocalProfile(next);
      onSessionChange({ user, profile: next });
      setNotice("Custom avatar uploaded.");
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

  async function linkRa() {
    if (!localProfile) return;
    const nextName = raDraft.trim().slice(0, 64);
    if (!nextName) {
      setError("Enter your RetroAchievements username.");
      setRaInlineError("Enter your RetroAchievements username.");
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

      // Local RetroArch token (password stays on-device). Never gated on Appwrite.
      const secret = readRaPasswordField();
      let localMsg: string | null = null;
      if (secret && window.retroConsole?.ra?.link) {
        const local = await window.retroConsole.ra.link({
          username: nextName,
          password: secret,
        });
        if (!local.ok) {
          // Cloud link succeeded — surface password issue without rolling back.
          setRaInlineError(local.message);
          setError(local.message);
        } else {
          setRaStatusLabel(local.status.statusLabel);
          setRaReadyForInGame(local.status.readyForInGame);
          localMsg = local.message;
        }
      } else {
        setRaReadyForInGame(false);
        setRaStatusLabel(
          "Username linked — enter your RA password once to enable in-game hardcore.",
        );
      }

      setRaPassword("");
      if (raPasswordRef.current) raPasswordRef.current.value = "";

      const importNote =
        sync?.ok && typeof sync.awarded === "number"
          ? ` Imported ${sync.scanned} hardcore (${sync.awarded} new).`
          : sync && !sync.ok
            ? ` ${sync.error || "Hardcore import pending."}`
            : "";
      const msg =
        localMsg ||
        `Linked RetroAchievements as ${linked.ra_username}.${importNote}`;
      setNotice(msg);
      setRaInlineNotice(msg);
      rememberUnlock("sys_ra_linked");
    } catch (err) {
      const msg = formatErr(err);
      setError(msg);
      setRaInlineError(msg);
    } finally {
      setBusy(false);
    }
  }

  function readRaPasswordField(): string {
    const fromState = raPassword.trim();
    if (fromState) return fromState;
    // OSK may have updated the DOM before React state caught up.
    return (raPasswordRef.current?.value || "").trim();
  }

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
      // Prefer password login; if it looks like a pasted Connect token, also
      // try token storage when login rejects (users often paste the web token).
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
  const vxToNext = nextLevelThreshold - vxScore;
  const favIdSet = useMemo(
    () => new Set(listFavorites(user.$id)),
    [user.$id, games],
  );
  const medalsUnlocked = unlockedIds.size;
  const medalsTotal = Math.max(medalCatalog.length, SYSTEM_MEDALS_SEED.length);
  const completionPct =
    medalsTotal > 0
      ? Math.min(100, Math.round((medalsUnlocked / medalsTotal) * 100))
      : 0;
  const favoriteConsole = useMemo(() => {
    const favGames = games.filter((g) => favIdSet.has(g.id));
    const pool = favGames.length > 0 ? favGames : shelfGames;
    if (pool.length === 0) return "—";
    const counts = new Map<string, number>();
    for (const g of pool) {
      const label = displayConsoleSystem({
        extension: "",
        consoleSystem: g.consoleSystem,
      });
      if (!label || label === "Unknown") continue;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    let best = "—";
    let bestN = 0;
    for (const [label, n] of counts) {
      if (n > bestN) {
        best = label;
        bestN = n;
      }
    }
    return best;
  }, [games, favIdSet, shelfGames]);

  return (
    <div className="screen-pad animate-fade-up account-profile-screen">
      <div className="account-profile-hub account-profile-hub--wide">
        <div className="account-profile-hub-left">
          <header
            className={`account-gamer-identity${localProfile?.signature_game_cover ? " has-signature" : ""}`}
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
            <VexisAvatar
              src={avatarSrc}
              name={display || "Player"}
              size="lg"
              frameId={localProfile?.avatar_frame}
              status={displayStatus}
              showStatus
              className="vx-profile-avatar account-gamer-avatar"
            />
            <div className="account-gamer-stack">
              <div className="account-gamer-name-row">
                <p className="vx-profile-name">{display}</p>
                <div className="account-gamer-pills">
                  <span className="vx-pill" title="VX score">
                    <span className="vx-pill-label">VX</span>
                    <span className="vx-pill-value">{vxScore}</span>
                  </span>
                  <span className="vx-sync" title="Sync Level">
                    Sync {syncLevel}
                  </span>
                  {(localProfile?.play_streak_days ?? 0) > 0 ? (
                    <span
                      className="vx-streak"
                      title="Play streak"
                      aria-hidden
                    >
                      🔥 {localProfile?.play_streak_days}-Day Streak
                    </span>
                  ) : null}
                </div>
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
          </header>

          <section
            className="account-sync-progress"
            aria-label="Sync Level progress"
          >
            <div className="account-sync-progress-head">
              <span className="account-sync-level-chip">Level {syncLevel}</span>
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
            <p className="account-sync-progress-hint">
              {vxToNext <= 0
                ? `Earn VX to reach Level ${syncLevel + 1}`
                : `${vxToNext} VX to Level ${syncLevel + 1}`}
            </p>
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
              data-console-focus="account-copy-id"
              onClick={() => void copyTag()}
              title="Copy Vexis ID"
            >
              Copy ID
            </button>
          </div>

          <div
            className="account-profile-summary-strip"
            aria-label="Profile summary"
          >
            <span className="account-profile-summary-item">
              <strong>{medalsUnlocked}</strong> Medals Unlocked
            </span>
            <span className="account-profile-summary-sep" aria-hidden>
              •
            </span>
            <span className="account-profile-summary-item">
              <strong>{completionPct}%</strong> Completion
            </span>
            <span className="account-profile-summary-sep" aria-hidden>
              •
            </span>
            <span className="account-profile-summary-item">
              Favorite Console <strong>{favoriteConsole}</strong>
            </span>
          </div>
        </div>

        <div className="account-profile-hub-right">
          <section className="account-pinned-block">
            <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
              Showcase
            </h2>
            {pinnedMedals.length === 0 ? (
              <p className="text-sm text-console-muted">
                Pin up to 3 Medals from Edit Profile.
              </p>
            ) : (
              <ul className="account-pinned-medals account-pinned-medals--showcase">
                {pinnedMedals.map((medal) =>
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
                        size={22}
                        imageSrc={medalImageById[medal.id]}
                        fallbackImageSrc={medalCoverById[medal.id]}
                      />
                      <div>
                        <p className="account-pinned-title">{medal.title}</p>
                        <p className="account-pinned-meta">
                          +{medal.vx_value} VX
                        </p>
                      </div>
                    </li>
                  ) : null,
                )}
              </ul>
            )}
          </section>

          <section
            className="account-ra-link account-ra-link--compact"
            aria-label="RetroAchievements"
          >
            <h2 className="mb-2 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
              RetroAchievements
            </h2>
            {localProfile?.ra_username ? (
              <div className="account-ra-linked-stack">
                <div className="account-ra-linked-row">
                  <p className="account-ra-linked-name">
                    Linked as{" "}
                    <span className="text-console-brand-bright">
                      {localProfile.ra_username}
                    </span>
                    {raReadyForInGame ? (
                      <span className="account-ra-pill is-ready">Hardcore ready</span>
                    ) : (
                      <span className="account-ra-pill is-warn">Needs password</span>
                    )}
                  </p>
                  <button
                    type="button"
                    className="console-ghost-btn"
                    data-console-focus="account-ra-unlink"
                    disabled={busy || !localProfile}
                    onClick={() => void unlinkRa()}
                  >
                    Unlink
                  </button>
                </div>
                <p className="account-ra-status text-xs text-console-muted">
                  {raReadyForInGame
                    ? raStatusLabel ||
                      "Cloud link + local token ready — hardcore cheevos inject on Play; unlocks sync to Vexis medals."
                    : raStatusLabel &&
                        !/not linked/i.test(raStatusLabel)
                      ? raStatusLabel
                      : "Cloud username linked (same as web) — enter your RA password once for RetroArch hardcore. Unlink before linking a different account."}
                </p>
                {raInlineNotice ? (
                  <p className="mt-1 text-xs text-console-brand-bright" role="status">
                    {raInlineNotice}
                  </p>
                ) : null}
                {raInlineError ? (
                  <p className="mt-1 text-xs text-console-danger" role="alert">
                    {raInlineError}
                  </p>
                ) : null}
                {!raReadyForInGame ? (
                  <div className="account-ra-link-form mt-2">
                    <label className="console-field account-ra-field">
                      <span className="mb-1 block text-xs text-console-muted">
                        RA password (once — enables in-game hardcore)
                      </span>
                      <input
                        ref={raPasswordRef}
                        type="password"
                        value={raPassword}
                        onChange={(e) => {
                          setRaPassword(e.target.value);
                          setRaInlineError(null);
                        }}
                        onInput={(e) => {
                          // OSK writes via native setter — keep React state in sync.
                          setRaPassword(
                            (e.target as HTMLInputElement).value,
                          );
                          setRaInlineError(null);
                        }}
                        disabled={busy || !localProfile}
                        placeholder="RA password"
                        autoComplete="off"
                        data-console-focus="account-ra-password"
                        data-osk="account-ra-password"
                      />
                    </label>
                    <button
                      type="button"
                      className="console-cta"
                      data-console-focus="account-ra-complete"
                      disabled={busy || !localProfile || !raPassword.trim()}
                      onClick={() => void completeRaToken()}
                    >
                      {busy ? "Enabling…" : "Enable in-game"}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="account-ra-link-form">
                <p className="mb-2 text-xs text-console-muted">
                  Links the same cloud RA username as the website (imports
                  hardcore → medals/VX). Password stays on this PC for RetroArch.
                </p>
                <label className="console-field account-ra-field">
                  <span className="mb-1 block text-xs text-console-muted">
                    RA username
                  </span>
                  <input
                    value={raDraft}
                    onChange={(e) => setRaDraft(e.target.value)}
                    maxLength={64}
                    disabled={busy || !localProfile}
                    placeholder="Your RA username"
                    autoComplete="off"
                    spellCheck={false}
                    data-console-focus="account-ra-username"
                    data-osk="account-ra-username"
                  />
                </label>
                <label className="console-field account-ra-field">
                  <span className="mb-1 block text-xs text-console-muted">
                    RA password (optional now — needed for hardcore in RetroArch)
                  </span>
                  <input
                    type="password"
                    value={raPassword}
                    onChange={(e) => setRaPassword(e.target.value)}
                    disabled={busy || !localProfile}
                    placeholder="RA password"
                    autoComplete="off"
                    data-console-focus="account-ra-password"
                    data-osk="account-ra-password"
                  />
                </label>
                <button
                  type="button"
                  className="console-cta"
                  data-console-focus="account-ra-link"
                  disabled={busy || !localProfile || !raDraft.trim()}
                  onClick={() => void linkRa()}
                >
                  Link
                </button>
              </div>
            )}
          </section>

          <section
            className="account-games-strip"
            aria-label="Favorite and recent games"
          >
            <h2 className="mb-2 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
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
                      <span className="account-games-cover-label">{title}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <div className="mt-10">
        <MedalsShowcase
          catalog={medalCatalog}
          unlockedIds={unlockedIds}
          imageByMedalId={medalImageById}
          coverByMedalId={medalCoverById}
          unlockCountsByMedalId={unlockCounts}
        />
      </div>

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
          Profile document missing — finish Appwrite bootstrap / create a profile
          on sign-up.
        </p>
      )}

      <AvatarPickerModal
        open={showPicker}
        selectedId={poolId}
        disabled={busy || !localProfile}
        onClose={() => setShowPicker(false)}
        onSelect={(avatar) => void handlePoolSelect(avatar)}
        onUploadCustom={(file) => void handleCustomUpload(file)}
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
