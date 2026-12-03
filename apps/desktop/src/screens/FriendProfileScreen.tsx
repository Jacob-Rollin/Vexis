import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  MedalBadge,
  MedalsShowcase,
  MEDAL_INDIGO,
  MEDAL_TIER_COLORS,
  VexisAvatar,
  computeSyncLevel,
  displayConsoleSystem,
  fetchMedalUnlockCounts,
  formatSocialError,
  gameDisplayTitle,
  getProgressSnapshot,
  httpsArtUrl,
  listMedalsCatalog,
  listProfilesByIds,
  listUserGameShelf,
  listUserMedals,
  listUserTrophies,
  medalById,
  resolvePresence,
  resolveSignatureGameCover,
  type MedalCatalogEntry,
  type MedalTier,
  type Profile,
  type ProfileStatus,
  type UserGameShelfItem,
  type UserTrophy,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { friendAvatarSrc } from "../lib/avatars";
import { formatGamertag } from "../lib/identity";

type DisplayStatus = ProfileStatus | "away";

function statusPillLabel(
  status: DisplayStatus,
  gameTitle: string | null,
): string {
  if (status === "in_game") {
    return gameTitle ? `Playing ${gameTitle}` : "Playing";
  }
  if (status === "online") return "Online";
  if (status === "away") return "Away";
  return "Offline";
}

type LocalCoverGame = {
  id: string;
  title: string;
  consoleSystem: string;
  coverArtUrl: string | null;
  coverRemoteUrl?: string | null;
};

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
};

function formatPlayHours(playSeconds: number | null): string | null {
  if (playSeconds == null || playSeconds <= 0) return null;
  const hours = playSeconds / 3600;
  if (hours < 0.1) return "<0.1h";
  return `${hours < 10 ? hours.toFixed(1) : Math.round(hours)}h`;
}

/** 3:4 contain-over-blur — letter fallback only when no usable cover. */
function ShelfCoverArt({
  cover,
  title,
  badge,
}: {
  cover: string | null;
  title: string;
  badge?: string | null;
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
      {badge ? (
        <span className="friend-profile-cover-badge">{badge}</span>
      ) : null}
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
}: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [viewerProfile, setViewerProfile] = useState<Profile | null>(null);
  const [catalog, setCatalog] = useState<MedalCatalogEntry[]>([]);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => new Set());
  const [unlockCounts, setUnlockCounts] = useState<Map<string, number>>(
    () => new Map(),
  );
  const [viewerUnlockedIds, setViewerUnlockedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [shelfGames, setShelfGames] = useState<UserGameShelfItem[]>([]);
  const [trophies, setTrophies] = useState<UserTrophy[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const clients = getAppwrite();
      if (!clients) {
        setError("Appwrite is not configured.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        // Card select includes pinned_medals / bio / signature (friends rail omits them).
        const list = await listProfilesByIds(
          clients,
          [peerUserId, viewerUserId],
          { select: "card" },
        );
        const found =
          list.find(
            (p) => p.id === peerUserId || p.user_id === peerUserId,
          ) ??
          list[0] ??
          null;
        const viewerFound =
          list.find(
            (p) => p.id === viewerUserId || p.user_id === viewerUserId,
          ) ?? null;
        if (!cancelled) {
          setProfile(found);
          setViewerProfile(viewerFound);
          if (!found) setError("Profile not found.");
        }
        if (!found) return;

        // Viewer medals: prefer shared progress store (already loaded at boot).
        // Never use the signed-in progress store for the peer's unlock set.
        const progress = getProgressSnapshot();
        const viewerFromStore =
          progress?.userId === viewerUserId
            ? progress.unlockedIds
            : null;
        const [cat, ownedRaw, viewerOwned, shelf, trophyRaw] =
          await Promise.all([
            listMedalsCatalog(clients).catch(() => [] as MedalCatalogEntry[]),
            listUserMedals(clients, peerUserId).catch(() => []),
            viewerFromStore
              ? Promise.resolve(null)
              : listUserMedals(clients, viewerUserId).catch(() => []),
            listUserGameShelf(clients, peerUserId, 24).catch(
              () => [] as UserGameShelfItem[],
            ),
            listUserTrophies(clients, peerUserId).catch(
              () => [] as UserTrophy[],
            ),
          ]);
        if (cancelled) return;
        const owned = ownedRaw.filter((m) => m.user_id === peerUserId);
        const peerTrophies = trophyRaw.filter((t) => t.user_id === peerUserId);
        // user_medals + user_trophies both count as peer unlocks. Legacy RA
        // rows may exist in only one collection; never seed from viewer store.
        const unlocked = new Set(owned.map((m) => m.medal_id));
        for (const t of peerTrophies) {
          if (t.ra_achievement_id == null) continue;
          unlocked.add(`ra-${t.ra_achievement_id}`);
        }
        // System catalog + peer-owned game/RA rows only. Never import the
        // full shared catalog (other users' upserted ra-* game medals leak
        // into the Games filter even when unlock ids are peer-scoped).
        const byId = new Map<string, MedalCatalogEntry>();
        for (const m of cat) {
          if (!m?.id) continue;
          const isSystem = m.unlock_type === "system";
          const peerOwned = unlocked.has(m.id);
          if (!isSystem && !peerOwned) continue;
          byId.set(m.id, m);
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
        setUnlockedIds(unlocked);
        setViewerUnlockedIds(
          viewerFromStore ??
            new Set(
              (viewerOwned ?? [])
                .filter((m) => m.user_id === viewerUserId)
                .map((m) => m.medal_id),
            ),
        );
        setShelfGames(shelf);
        setTrophies(peerTrophies);
      } catch (err) {
        if (!cancelled) {
          setError(formatSocialError(err));
          setProfile(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [peerUserId, viewerUserId]);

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

  const display =
    profile?.display_name ||
    profile?.username ||
    fallbackLabel ||
    peerUserId.slice(0, 8);
  const tag = formatGamertag(profile?.username || display, peerUserId);
  const handle = profile?.username
    ? `@${profile.username}`
    : `@${tag.split("#")[0] || "player"}`;
  const avatarSrc = friendAvatarSrc(profile?.avatar_url);
  const presence = profile
    ? resolvePresence(profile)
    : {
        status: "offline" as const,
        current_game_title: null,
        current_console: null,
        stale: false,
      };
  const displayStatus: DisplayStatus = presence.status;
  const presenceLabel = statusPillLabel(
    displayStatus,
    presence.current_game_title,
  );

  /** https-only wash — never paint vexis-art:// from a peer profile row. */
  const signatureCover = useMemo(
    () =>
      resolveSignatureGameCover({
        signatureCover: profile?.signature_game_cover,
        signatureTitle: profile?.signature_game_title,
        shelf: shelfGames,
        localGames,
      }),
    [
      profile?.signature_game_cover,
      profile?.signature_game_title,
      shelfGames,
      localGames,
    ],
  );

  const pinnedSlots = useMemo(() => {
    const ids = profile?.pinned_medals ?? [];
    return [0, 1, 2].map((i) => {
      const id = ids[i];
      if (!id) return null;
      const known =
        medalById(id) ?? catalog.find((c) => c.id === id) ?? null;
      if (known) return known;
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

  const recentGames = useMemo(
    () =>
      shelfGames
        .filter((g) => g.last_played_at || g.favorite)
        .slice(0, 8),
    [shelfGames],
  );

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
      const shelf = shelfGames.find((g) => g.id === t.game_id);
      const cover = shelf
        ? resolveShelfCover(shelf, localGames)
        : httpsArtUrl(
            localGames.find((lg) => lg.id === t.game_id)?.coverRemoteUrl ||
              localGames.find((lg) => lg.id === t.game_id)?.coverArtUrl,
          );
      if (cover) map[`ra-${t.ra_achievement_id}`] = cover;
    }
    return map;
  }, [trophies, shelfGames, localGames]);

  const vxScore = profile?.vx_score ?? 0;
  const syncLevel = profile?.sync_level ?? 1;
  const intoLevel = ((vxScore % 250) + 250) % 250;
  const nextLevelThreshold = (Math.floor(vxScore / 250) + 1) * 250;
  const syncPct = Math.min(100, (intoLevel / 250) * 100);
  const vxToNext = nextLevelThreshold - vxScore;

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
      style={{ "--medal-indigo": MEDAL_INDIGO } as CSSProperties}
    >
      <div className="account-profile-hub friend-profile-hub">
        <div className="account-profile-hub-left">
          <header
            className={`account-gamer-identity${
              signatureCover || profile?.signature_game_title
                ? " has-signature"
                : ""
            }`}
            style={
              signatureCover
                ? ({
                    "--vx-signature-cover": `url(${JSON.stringify(signatureCover)})`,
                  } as CSSProperties)
                : undefined
            }
          >
            <VexisAvatar
              src={avatarSrc}
              name={display || "Player"}
              size="lg"
              frameId={profile?.avatar_frame}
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
                  {(profile?.play_streak_days ?? 0) > 0 ? (
                    <span className="vx-streak" title="Play streak" aria-hidden>
                      🔥 {profile?.play_streak_days}-Day Streak
                    </span>
                  ) : null}
                </div>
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

          {notice ? (
            <p className="friend-profile-notice" role="status">
              {notice}
            </p>
          ) : null}
          {loading ? (
            <p className="text-sm text-console-muted" role="status">
              Loading profile…
            </p>
          ) : null}
          {error ? (
            <p className="text-sm text-console-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="account-profile-hub-right">
          <section className="account-pinned-block">
            <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
              Pinned Medals
            </h2>
            <ul className="friend-profile-pinned-slots">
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
          </section>

          <section
            className="account-games-strip friend-profile-recent"
            aria-label="Recent games"
          >
            <h2 className="mb-2 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
              Recent Games
            </h2>
            {recentGames.length === 0 ? (
              <p className="text-sm text-console-muted">
                No favorites or recent plays synced yet.
              </p>
            ) : (
              <ul className="friend-profile-cover-grid">
                {recentGames.map((g) => {
                  const cover = resolveShelfCover(g, localGames);
                  const title = gameDisplayTitle(g.title);
                  const hours = formatPlayHours(g.play_seconds);
                  const consoleLabel = displayConsoleSystem({
                    extension: "",
                    consoleSystem: g.console_system || "",
                  });
                  const badge =
                    [hours, consoleLabel !== "Unknown" ? consoleLabel : null]
                      .filter(Boolean)
                      .join(" · ") || (g.favorite ? "Favorite" : "Recent");
                  return (
                    <li
                      key={g.id}
                      className="friend-profile-cover-card"
                      title={title}
                    >
                      <ShelfCoverArt cover={cover} title={title} badge={badge} />
                      <span className="account-games-cover-label">{title}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      {!loading && catalog.length > 0 ? (
        <div className="mt-10">
          <MedalsShowcase
            catalog={catalog}
            unlockedIds={unlockedIds}
            unlockCountsByMedalId={unlockCounts}
            alsoOwnedIds={viewerUnlockedIds}
            initialFilter="unlocked"
            imageByMedalId={medalImageById}
            coverByMedalId={medalCoverById}
          />
        </div>
      ) : !loading && profile ? (
        <section className="mt-8">
          <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
            Unlocked Medals
          </h2>
          <p className="text-sm text-console-muted">No medals unlocked yet.</p>
        </section>
      ) : null}

      {compareOpen && profile ? (
        <div
          className="friend-profile-compare-backdrop"
          role="presentation"
          onClick={() => setCompareOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Compare profiles"
            className="friend-profile-compare-modal"
            data-console-focus="friend-profile-compare-modal"
            tabIndex={0}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="friend-profile-compare-head">
              <h2>Head-to-head</h2>
              <button
                type="button"
                className="account-profile-action"
                data-console-focus="friend-profile-compare-close"
                onClick={() => setCompareOpen(false)}
              >
                Close
              </button>
            </div>
            <p className="friend-profile-compare-hint">
              Quick VX / Sync / Medals compare.
            </p>
            <table className="friend-profile-compare-table">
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
                  <td>{viewerProfile?.vx_score ?? 0}</td>
                  <td>{profile.vx_score ?? 0}</td>
                </tr>
                <tr>
                  <td>Sync Level</td>
                  <td>
                    {viewerProfile?.sync_level ??
                      computeSyncLevel(viewerProfile?.vx_score ?? 0)}
                  </td>
                  <td>
                    {profile.sync_level ??
                      computeSyncLevel(profile.vx_score ?? 0)}
                  </td>
                </tr>
                <tr>
                  <td>Medals</td>
                  <td>{viewerUnlockedIds.size}</td>
                  <td>{unlockedIds.size}</td>
                </tr>
                <tr>
                  <td>Play streak</td>
                  <td>{viewerProfile?.play_streak_days ?? 0}</td>
                  <td>{profile.play_streak_days ?? 0}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
