"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  MedalBadge,
  MedalToast,
  MedalsShowcase,
  MEDAL_TIER_COLORS,
  VexisAvatar,
  computeSyncLevel,
  findProfileByUsername,
  getSession,
  listFriends,
  listGamesLibrary,
  listMedalsCatalog,
  listUserMedals,
  requestMedalAward,
  sendFriendRequest,
  updateProfile,
  uploadAvatar,
  useMedalUnlock,
  type AuthSession,
  type FriendRow,
  type GameLibraryEntry,
  type MedalCatalogEntry,
  type MedalTier,
  type Profile,
  type ProfileStatus,
  type UserMedal,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import {
  AVATAR_POOL,
  avatarFileFromPool,
  type AvatarOption,
} from "../lib/avatars";
import { DEFAULT_POOL_AVATAR } from "../lib/version";
import AvatarCropUpload from "./AvatarCropUpload";
import SiteChrome from "./SiteChrome";

type TabId = "overview" | "medals" | "games" | "friends";

type Props = {
  /** When set, load that public profile; otherwise show the signed-in user's. */
  username?: string;
};

type PinnedSlot = string | null;

const TABS: { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "medals", label: "Medals" },
  { id: "games", label: "Games & Favorites" },
  { id: "friends", label: "Friends" },
];

const STATUS_LABEL: Record<ProfileStatus, string> = {
  online: "Online",
  in_game: "In Game",
  offline: "Offline",
};

/** Local fallback until Appwrite `profiles.pinned_medals` exists on Cloud. */
const PINNED_LOCAL_KEY = "vexis.profile.pinnedMedals";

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

export default function ProfileView({ username }: Props) {
  const [load, setLoad] = useState<"loading" | "ready" | "missing">("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<TabId>("overview");
  const [catalog, setCatalog] = useState<MedalCatalogEntry[]>([]);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => new Set());
  const [userMedals, setUserMedals] = useState<UserMedal[]>([]);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [games, setGames] = useState<GameLibraryEntry[]>([]);
  const [friendSearch, setFriendSearch] = useState("");
  const [pinned, setPinned] = useState<PinnedSlot[]>([null, null, null]);
  const [editShowcase, setEditShowcase] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editAvatar, setEditAvatar] = useState<AvatarOption | null>(null);
  const [customAvatarFile, setCustomAvatarFile] = useState<File | null>(null);
  const [avatarTab, setAvatarTab] = useState<"pool" | "upload">("pool");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [friendAction, setFriendAction] = useState<string | null>(null);
  const [messageStub, setMessageStub] = useState(false);

  const clients = getAppwrite();
  const isOwn = Boolean(
    session?.profile && profile && session.profile.id === profile.id,
  );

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
        const [cat, owned] = await Promise.all([
          listMedalsCatalog(clients),
          listUserMedals(clients, userId),
        ]);
        setCatalog(cat);
        setUserMedals(owned);
        setUnlockedIds(new Set(owned.map((m) => m.medal_id)));
      } catch {
        setCatalog(medals.catalog.length ? medals.catalog : []);
      }
    },
    [clients, medals.catalog],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const aw = getAppwrite();
      let sess: AuthSession | null = null;
      if (aw) {
        try {
          sess = await getSession(aw);
        } catch {
          sess = null;
        }
      }
      if (cancelled) return;
      setSession(sess);

      try {
        if (username) {
          if (!aw) {
            setLoad("missing");
            return;
          }
          const found = await findProfileByUsername(aw, username);
          if (cancelled) return;
          if (!found) {
            setLoad("missing");
            return;
          }
          setProfile(found);
          setPinned(resolvePinnedSlots(found));
          await refreshMedals(found.id);
          try {
            const [fr, gl] = await Promise.all([
              listFriends(aw, found.id).catch(() => [] as FriendRow[]),
              listGamesLibrary(aw, 24).catch(() => [] as GameLibraryEntry[]),
            ]);
            if (!cancelled) {
              setFriends(fr.filter((f) => f.friendship.status === "accepted"));
              setGames(gl);
            }
          } catch {
            /* empty ok */
          }
          setLoad("ready");
          return;
        }

        if (!sess?.profile) {
          setLoad("ready");
          setProfile(null);
          return;
        }

        setProfile(sess.profile);
        setPinned(resolvePinnedSlots(sess.profile));
        await refreshMedals(sess.user.$id);
        try {
          const [fr, gl] = await Promise.all([
            listFriends(aw!, sess.user.$id).catch(() => [] as FriendRow[]),
            listGamesLibrary(aw!, 24).catch(() => [] as GameLibraryEntry[]),
          ]);
          if (!cancelled) {
            setFriends(fr.filter((f) => f.friendship.status === "accepted"));
            setGames(gl);
          }
        } catch {
          /* empty ok */
        }
        setLoad("ready");
      } catch {
        if (!cancelled) setLoad("missing");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [username, refreshMedals]);

  useEffect(() => {
    if (isOwn && medals.catalog.length) {
      setCatalog(medals.catalog);
      setUnlockedIds(medals.unlockedIds);
    }
  }, [isOwn, medals.catalog, medals.unlockedIds]);

  const display =
    profile?.display_name || profile?.username || session?.user.name || "Player";
  const handle = profile?.username ? `@${profile.username}` : null;
  const vx = profile?.vx_score ?? 0;
  const sync = profile?.sync_level ?? computeSyncLevel(vx);
  const progress = syncProgress(vx);
  const tiers = useMemo(
    () => tierCounts(catalog, unlockedIds),
    [catalog, unlockedIds],
  );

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
    setEditAvatar(null);
    setCustomAvatarFile(null);
    setAvatarTab("pool");
    setError(null);
    setEditOpen(true);
  }

  async function saveEdit() {
    if (!clients || !profile || !session) return;
    setBusy(true);
    setError(null);
    try {
      let next = profile;
      const name = editName.trim();
      const bio = editBio.trim().slice(0, 280);
      next = await updateProfile(clients, profile.id, {
        display_name: name || profile.display_name,
        bio: bio || null,
      });

      let avatarChanged = false;
      if (customAvatarFile) {
        next = await uploadAvatar(clients, profile.id, customAvatarFile);
        avatarChanged = true;
      } else if (editAvatar) {
        const file = await avatarFileFromPool(editAvatar);
        next = await uploadAvatar(clients, profile.id, file);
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

      setProfile(next);
      setSession({ user: session.user, profile: next });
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
      await navigator.clipboard.writeText(url);
      setShareHint("Link copied");
    } catch {
      setShareHint(url);
    }
    window.setTimeout(() => setShareHint(null), 2400);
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
      setFriendAction(
        err instanceof Error ? err.message : "Could not send friend request",
      );
    } finally {
      setBusy(false);
    }
  }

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

  if (load === "loading") {
    return (
      <SiteChrome active="profile" tone="console">
        <div className="profile-page flex flex-1 items-center justify-center px-5 py-24 text-[#94A3B8]">
          Loading profile…
        </div>
      </SiteChrome>
    );
  }

  if (load === "missing") {
    return (
      <SiteChrome active="profile" tone="console">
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
      <SiteChrome active="profile" tone="console">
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
          <Link href="/" className="vx-cta mt-8 inline-flex">
            Sign in from home
          </Link>
        </div>
      </SiteChrome>
    );
  }

  if (!profile) {
    return (
      <SiteChrome active="profile" tone="console">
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

  const status = profile.status ?? "offline";

  return (
    <SiteChrome active="profile" tone="console">
      <div className="profile-page">
        {/* Banner */}
        <div className="profile-banner" aria-hidden>
          <div className="profile-banner-glow" />
        </div>

        <div className="mx-auto max-w-5xl px-5 pb-16 md:px-8">
          <div className="profile-hero">
            <div className="profile-avatar-wrap">
              <VexisAvatar
                src={profile.avatar_url}
                fallbackSrc={isOwn ? DEFAULT_POOL_AVATAR : null}
                name={display}
                size="lg"
                glow
                className="profile-avatar"
              />
              <span
                className={`profile-status-badge status-${status}`}
                title={STATUS_LABEL[status]}
              >
                <span className="profile-status-dot" />
                {STATUS_LABEL[status]}
                {status === "in_game" && profile.current_game_title
                  ? ` · ${profile.current_game_title}`
                  : ""}
              </span>
            </div>

            <div className="profile-hero-text min-w-0 flex-1">
              <h1
                className="truncate text-[clamp(1.75rem,4vw,2.4rem)] font-bold tracking-tight text-[#F8FAFC]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {display}
              </h1>
              {handle && (
                <p className="mt-1 font-mono text-sm text-[#A5B4FC]">{handle}</p>
              )}
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#94A3B8]">
                {profile.bio?.trim() ||
                  (isOwn
                    ? "Add a short bio so friends know your vibe."
                    : "No bio yet.")}
              </p>
              <p className="mt-2 font-mono text-[0.7rem] uppercase tracking-[0.14em] text-[#64748B]">
                Member since {formatMemberSince(profile.created_at)}
              </p>

              <div className="mt-5 flex flex-wrap gap-2">
                {isOwn ? (
                  <>
                    <button type="button" className="vx-cta" onClick={openEdit}>
                      Edit Profile & Avatar
                    </button>
                    <button
                      type="button"
                      className="profile-ghost-btn"
                      onClick={shareLink}
                      disabled={!profile.username}
                    >
                      Share Profile Link
                    </button>
                  </>
                ) : session ? (
                  <>
                    {relation?.friendship.status === "accepted" ? (
                      <span className="profile-ghost-btn is-static">
                        Friends ✓
                      </span>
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
                    <button
                      type="button"
                      className="profile-ghost-btn"
                      onClick={() => setMessageStub(true)}
                    >
                      Message
                    </button>
                  </>
                ) : (
                  <Link href="/" className="vx-cta">
                    Sign in to connect
                  </Link>
                )}
              </div>
              {(shareHint || friendAction || messageStub || error) && (
                <p className="mt-3 text-sm text-[#A5B4FC]" role="status">
                  {error ? <span className="text-[#FF4D6A]">{error}</span> : null}
                  {shareHint}
                  {friendAction}
                  {messageStub
                    ? " Messaging opens in the desktop companion for now."
                    : null}
                </p>
              )}
            </div>
          </div>

          {/* Stat strip */}
          <div className="profile-stat-strip" role="group" aria-label="Player stats">
            <div className="profile-stat">
              <p className="profile-stat-label">Total VX</p>
              <p className="profile-stat-value">{vx}</p>
            </div>
            <div className="profile-stat profile-stat--wide">
              <p className="profile-stat-label">
                Sync Level {sync} · {progress.intoLevel} / 250 to next
              </p>
              <div className="profile-sync-bar" aria-hidden>
                <span style={{ width: `${progress.pct}%` }} />
              </div>
            </div>
            <div className="profile-stat">
              <p className="profile-stat-label">Medal tiers</p>
              <p className="profile-stat-value profile-stat-tiers">
                {(Object.keys(tiers) as MedalTier[]).map((t) => (
                  <span key={t} style={{ color: MEDAL_TIER_COLORS[t] }} title={t}>
                    {tiers[t]}
                  </span>
                ))}
              </p>
            </div>
            <div className="profile-stat">
              <p className="profile-stat-label">Friends</p>
              <p className="profile-stat-value">{friends.length}</p>
            </div>
            <div className="profile-stat">
              <p className="profile-stat-label">Catalog games</p>
              <p className="profile-stat-value">{games.length}</p>
            </div>
          </div>

          {/* Tabs */}
          <div className="profile-tabs" role="tablist" aria-label="Profile sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`profile-tab${tab === t.id ? " is-active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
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
                    return (
                      <div
                        key={i}
                        className={`profile-pinned-slot${empty ? " is-empty" : ""}`}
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
                          <p className="text-sm text-[#64748B]">Empty slot</p>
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
                              <span className="font-mono text-xs text-[#64748B]">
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
                              <span className="font-mono text-xs text-[#64748B]">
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
                          Link up with friends to party and share VX climbs.
                        </p>
                        {isOwn && (
                          <button
                            type="button"
                            className="vx-cta mt-4 !px-3.5 !py-2 !text-[0.78rem]"
                            onClick={() => setTab("friends")}
                          >
                            Find Friends
                          </button>
                        )}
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
                                src={peer?.avatar_url}
                                name={name}
                                size="md"
                                status={peer?.status}
                                showStatus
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
              <MedalsShowcase catalog={catalog} unlockedIds={unlockedIds} />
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
                  Shared catalog from Appwrite. Personal ROM libraries stay on
                  desktop.
                </p>
                {games.length === 0 ? (
                  <div className="profile-empty mt-6">
                    No catalog games yet. Favorites sync from the desktop app
                    when available.
                  </div>
                ) : (
                  <ul className="profile-games-grid">
                    {games.map((g) => (
                      <li key={g.id} className="profile-game-card">
                        <div className="profile-game-cover" aria-hidden>
                          {g.cover_art_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={g.cover_art_url} alt="" />
                          ) : (
                            <span>{g.title.slice(0, 1)}</span>
                          )}
                        </div>
                        <div>
                          <p className="profile-game-title">{g.title}</p>
                          <p className="profile-game-sys">{g.console_system}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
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
                        ? "Accepted friends from Appwrite."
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
                {filteredFriends.length === 0 ? (
                  <div className="profile-empty mt-6">
                    {friends.length === 0
                      ? "No friends listed yet."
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
                      const row = (
                        <>
                          <VexisAvatar
                            src={peer?.avatar_url}
                            name={name}
                            size="md"
                            status={peer?.status}
                            showStatus
                            className="profile-friend-avatar"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold text-[#F8FAFC]">
                              {name}
                            </span>
                            {peer?.username && (
                              <span className="font-mono text-xs text-[#64748B]">
                                @{peer.username}
                              </span>
                            )}
                          </span>
                          <span
                            className={`profile-friend-status status-${peer?.status ?? "offline"}`}
                          >
                            {STATUS_LABEL[peer?.status ?? "offline"]}
                          </span>
                        </>
                      );
                      return (
                        <li key={f.friendship.id}>
                          {href ? (
                            <Link href={href} className="profile-friend-row">
                              {row}
                            </Link>
                          ) : (
                            <div className="profile-friend-row">{row}</div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </div>
        </div>
      </div>

      {editOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-4 sm:items-center"
          role="presentation"
          onClick={() => !busy && setEditOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Edit profile"
            className="profile-edit-drawer max-h-[90vh] w-full max-w-lg overflow-y-auto"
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
              <span className="text-xs text-[#64748B]">
                {editBio.length}/280
              </span>
            </label>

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
            <p className="mt-3 text-xs text-[#64748B]">
              Saving a name/bio awards Identity Sync; pool or custom avatars
              award Face Forward via Appwrite Storage <code>avatars</code> +{" "}
              <code>awardMedal</code>. Pool size is {AVATAR_POOL.length}.
            </p>
          </div>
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
