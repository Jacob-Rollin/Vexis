"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  VexisAvatar,
  formatSocialError,
  mapConvexProfile,
  presenceChromeLabel,
  resolveAvatarSrc,
  resolvePresence,
  type ConvexPublicProfile,
  type ProfileStatus,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { useConvexFriends } from "../hooks/useConvexFriends";
import SiteChrome from "./SiteChrome";

type Props = {
  /** Public /profile/[username] handle. Empty = own card. */
  username?: string;
  isOwnProfile?: boolean;
};

/**
 * Convex profile — friends, medals/VX, RA link → hardcore batch import.
 */
export default function ConvexProfileView({
  username,
  isOwnProfile = false,
}: Props) {
  const { isAuthenticated, isLoading: authLoading } = useConvexAuth();
  const handle = (username ?? "").trim();
  const me = useQuery(
    api.profiles.getMyProfile,
    isAuthenticated ? {} : "skip",
  );
  const byName = useQuery(
    api.profiles.getByUsername,
    handle ? { username: handle } : "skip",
  );
  const updateMine = useMutation(api.profiles.updateMine);
  const linkRa = useMutation(api.profiles.linkRa);
  const unlinkRaMut = useMutation(api.profiles.unlinkRa);
  const syncRa = useAction(api.raSync.syncHardcoreOnLink);
  const seedCatalog = useMutation(api.medals.seedCatalog);
  const friendsApi = useConvexFriends({ enabled: isAuthenticated });

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [inviteUsername, setInviteUsername] = useState("");
  const [raUsername, setRaUsername] = useState("");
  const [raApiKey, setRaApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const rawProfile: ConvexPublicProfile | null | undefined = handle
    ? byName === undefined
      ? undefined
      : (byName as ConvexPublicProfile | null)
    : me === undefined
      ? undefined
      : (me as ConvexPublicProfile | null);

  const profile = useMemo(
    () => (rawProfile ? mapConvexProfile(rawProfile) : null),
    [rawProfile],
  );

  const userId = me?.user_id ? String(me.user_id) : null;
  const isOwn = Boolean(
    isOwnProfile ||
      (!handle && profile) ||
      (profile && userId && profile.user_id === userId),
  );

  const profileUserId = profile?.user_id
    ? (profile.user_id as never)
    : undefined;
  const myMedals = useQuery(
    api.medals.listMine,
    isOwn && isAuthenticated ? {} : "skip",
  );
  const peerMedals = useQuery(
    api.medals.listForUser,
    !isOwn && profileUserId ? { userId: profileUserId } : "skip",
  );
  const myTrophies = useQuery(
    api.medals.listMyTrophies,
    isOwn && isAuthenticated ? {} : "skip",
  );
  const medalRows = isOwn ? myMedals : peerMedals;

  const accepted = friendsApi.friends.filter(
    (r) => r.friendship.status === "accepted",
  );
  const incoming = friendsApi.friends.filter(
    (r) =>
      r.friendship.status === "pending" &&
      userId != null &&
      r.friendship.addressee_id === userId,
  );

  const presence = profile
    ? resolvePresence(profile)
    : { status: "offline" as ProfileStatus, current_game_title: null };

  async function onSave(e: FormEvent) {
    e.preventDefault();
    if (!isOwn) return;
    setBusy(true);
    setHint(null);
    try {
      await updateMine({
        displayName: editName.trim() || null,
        bio: editBio.trim() || null,
      });
      setEditOpen(false);
      setHint("Profile saved");
    } catch (err) {
      setHint(formatSocialError(err, "Could not save profile"));
    } finally {
      setBusy(false);
    }
  }

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    if (!inviteUsername.trim()) return;
    setBusy(true);
    setHint(null);
    try {
      await friendsApi.sendRequest(inviteUsername.trim());
      setInviteUsername("");
      setHint("Friend request sent");
    } catch (err) {
      setHint(formatSocialError(err, "Could not send friend request"));
    } finally {
      setBusy(false);
    }
  }

  async function onLinkRa(e: FormEvent) {
    e.preventDefault();
    if (!isOwn) return;
    const name = raUsername.trim() || profile?.ra_username || "";
    const existing = (profile?.ra_username || "").trim();
    if (
      existing &&
      name &&
      existing.toLowerCase() !== name.toLowerCase()
    ) {
      setHint(
        "Unlink your current RetroAchievements account before linking a different one.",
      );
      return;
    }
    setBusy(true);
    setHint(null);
    try {
      await seedCatalog({});
      await linkRa({
        raUsername: name,
        raApiKey: raApiKey.trim() || undefined,
      });
      const sync = await syncRa({});
      if (!sync.ok) {
        setHint(sync.error || "RA linked but no hardcore unlocks imported yet");
      } else {
        setHint(
          `RA linked. Imported ${sync.scanned} hardcore unlocks ` +
            `(${sync.awarded} new, ${sync.alreadyHad} already had) → ${sync.vx_score} VX`,
        );
      }
      setRaApiKey("");
    } catch (err) {
      setHint(formatSocialError(err, "Could not link RetroAchievements"));
    } finally {
      setBusy(false);
    }
  }

  async function onUnlinkRa() {
    if (!isOwn) return;
    setBusy(true);
    setHint(null);
    try {
      await unlinkRaMut({});
      setRaUsername("");
      setRaApiKey("");
      setHint("RetroAchievements unlinked.");
    } catch (err) {
      setHint(formatSocialError(err, "Could not unlink RetroAchievements"));
    } finally {
      setBusy(false);
    }
  }

  const loading =
    authLoading ||
    rawProfile === undefined ||
    (isAuthenticated && isOwn && friendsApi.loading);

  return (
    <SiteChrome active="profile">
      <main className="hub-page">
        {loading ? (
          <div className="hub-empty">
            <p>Loading profile…</p>
          </div>
        ) : !profile ? (
          <div className="hub-empty">
            <p className="hub-empty-title">
              {handle ? "Player not found" : "Sign in to view your profile"}
            </p>
            {!handle ? (
              <div className="hub-cta-row">
                <Link href="/login" className="vx-cta">
                  Sign in
                </Link>
                <Link href="/signup" className="vx-ghost">
                  Create account
                </Link>
              </div>
            ) : null}
          </div>
        ) : (
          <>
            <header className="hub-hero">
              <div className="flex items-center gap-4">
                <VexisAvatar
                  src={
                    profile.avatar_url
                      ? resolveAvatarSrc(profile.avatar_url)
                      : null
                  }
                  name={profile.display_name || profile.username}
                  size="lg"
                  status={presence.status}
                  showStatus
                  frameId={profile.avatar_frame}
                />
                <div>
                  <p className="hub-eyebrow">Profile</p>
                  <h1>{profile.display_name || profile.username}</h1>
                  <p className="hub-lede">
                    @{profile.username}
                    {" · "}
                    <span
                      className={`friends-chat-status-pill status-${presence.status}`}
                    >
                      {presenceChromeLabel(profile, { density: "long" })}
                    </span>
                    {" · "}
                    {profile.vx_score} VX
                    {" · Sync "}
                    {profile.sync_level}
                  </p>
                  {profile.bio ? <p>{profile.bio}</p> : null}
                </div>
              </div>
              <div className="hub-cta-row" style={{ marginTop: "1rem" }}>
                {isOwn ? (
                  <>
                    <button
                      type="button"
                      className="vx-cta"
                      onClick={() => {
                        setEditName(profile.display_name ?? "");
                        setEditBio(profile.bio ?? "");
                        setEditOpen(true);
                      }}
                    >
                      Edit profile
                    </button>
                    <Link href="/messages" className="vx-ghost">
                      Messages
                    </Link>
                  </>
                ) : isAuthenticated ? (
                  <>
                    <button
                      type="button"
                      className="vx-cta"
                      disabled={busy}
                      onClick={() => {
                        void (async () => {
                          setBusy(true);
                          setHint(null);
                          try {
                            await friendsApi.sendRequest(profile.username);
                            setHint("Friend request sent");
                          } catch (err) {
                            setHint(
                              formatSocialError(
                                err,
                                "Could not send friend request",
                              ),
                            );
                          } finally {
                            setBusy(false);
                          }
                        })();
                      }}
                    >
                      Add friend
                    </button>
                    <Link
                      href={`/messages?peer=${encodeURIComponent(profile.user_id)}`}
                      className="vx-ghost"
                    >
                      Message
                    </Link>
                  </>
                ) : (
                  <Link href="/login" className="vx-cta">
                    Sign in to add friend
                  </Link>
                )}
              </div>
            </header>

            {editOpen && isOwn ? (
              <form className="hub-empty" onSubmit={onSave}>
                <label>
                  Display name
                  <input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label>
                  Bio
                  <textarea
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    disabled={busy}
                    rows={3}
                  />
                </label>
                <div className="hub-cta-row">
                  <button type="submit" className="vx-cta" disabled={busy}>
                    Save
                  </button>
                  <button
                    type="button"
                    className="vx-ghost"
                    onClick={() => setEditOpen(false)}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : null}

            {isOwn ? (
              <section className="hub-section">
                <h2>RetroAchievements</h2>
                <p className="hub-lede">
                  Link your RA username (optional API key) to import hardcore
                  unlocks into VX. Same cloud link as the desktop app — desktop
                  also needs your RA password once for RetroArch hardcore.
                  {profile.ra_username
                    ? ` Currently linked as @${profile.ra_username}. Unlink before linking a different account.`
                    : ""}
                </p>
                {profile.ra_username ? (
                  <button
                    type="button"
                    className="vx-ghost"
                    disabled={busy}
                    onClick={() => void onUnlinkRa()}
                    style={{ marginBottom: "0.5rem" }}
                  >
                    Unlink RA
                  </button>
                ) : null}
                <form
                  onSubmit={onLinkRa}
                  style={{ display: "grid", gap: "0.5rem", maxWidth: 420 }}
                >
                  <input
                    type="text"
                    placeholder="RA username"
                    value={raUsername || profile.ra_username || ""}
                    onChange={(e) => setRaUsername(e.target.value)}
                    disabled={busy || Boolean(profile.ra_username)}
                    autoComplete="username"
                  />
                  <input
                    type="password"
                    placeholder="RA API key (optional but recommended)"
                    value={raApiKey}
                    onChange={(e) => setRaApiKey(e.target.value)}
                    disabled={busy}
                    autoComplete="off"
                  />
                  <button type="submit" className="vx-cta" disabled={busy}>
                    {profile.ra_username
                      ? "Re-import hardcore / update API key"
                      : "Link RA & import hardcore"}
                  </button>
                </form>
              </section>
            ) : null}

            <section className="hub-section">
              <h2>Medals &amp; trophies</h2>
              <p className="hub-lede">
                {medalRows === undefined || medalRows === null
                  ? "Loading unlocks…"
                  : `${medalRows.length} medal unlocks on Convex`}
                {isOwn && myTrophies
                  ? ` · ${myTrophies.length} RA trophies cached`
                  : ""}
              </p>
              {medalRows && medalRows.length > 0 ? (
                <ul>
                  {(
                    medalRows as Array<{
                      id: string;
                      medal_id: string;
                      unlocked_at: string;
                    }>
                  )
                    .slice(0, 40)
                    .map((m) => (
                      <li key={String(m.id)}>
                        {m.medal_id}
                        {m.unlocked_at
                          ? ` · ${m.unlocked_at.slice(0, 10)}`
                          : ""}
                      </li>
                    ))}
                  {medalRows.length > 40 ? (
                    <li>…and {medalRows.length - 40} more</li>
                  ) : null}
                </ul>
              ) : (
                <p className="hub-empty">
                  {isOwn
                    ? "No unlocks yet — link RA or earn system medals."
                    : "No public unlocks yet."}
                </p>
              )}
              <Link href="/medals" className="vx-ghost">
                Open Medals hub
              </Link>
            </section>

            {isOwn ? (
              <section className="hub-section">
                <h2>Friends</h2>
                <p className="hub-lede">
                  Live presence on Convex. Add by username, accept requests.
                </p>
                <form
                  onSubmit={onInvite}
                  className="hub-cta-row"
                  style={{ marginBottom: "1rem" }}
                >
                  <input
                    type="text"
                    placeholder="@username"
                    value={inviteUsername}
                    onChange={(e) => setInviteUsername(e.target.value)}
                    disabled={busy}
                    autoComplete="username"
                  />
                  <button type="submit" className="vx-cta" disabled={busy}>
                    Send request
                  </button>
                </form>

                {incoming.length > 0 ? (
                  <ul>
                    {incoming.map((row) => {
                      const label =
                        row.peer?.display_name ||
                        row.peer?.username ||
                        row.peerUserId.slice(0, 8);
                      return (
                        <li key={row.friendship.id}>
                          {label}{" "}
                          <button
                            type="button"
                            className="vx-cta"
                            disabled={busy}
                            onClick={() => {
                              void friendsApi
                                .respond(row.friendship.id, "accepted")
                                .then(() => setHint("Friend request accepted"))
                                .catch((err) =>
                                  setHint(
                                    formatSocialError(
                                      err,
                                      "Could not accept request",
                                    ),
                                  ),
                                );
                            }}
                          >
                            Accept
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}

                {accepted.length === 0 ? (
                  <p className="hub-empty">No friends yet — invite by username.</p>
                ) : (
                  <ul className="friends-chat-peer-list">
                    {accepted.map((row) => {
                      const label =
                        row.peer?.display_name ||
                        row.peer?.username ||
                        row.peerUserId.slice(0, 8);
                      const p = row.peer
                        ? resolvePresence(row.peer)
                        : {
                            status: "offline" as ProfileStatus,
                            current_game_title: null,
                          };
                      return (
                        <li key={row.friendship.id}>
                          <Link
                            href={`/profile/${encodeURIComponent(row.peer?.username ?? "")}`}
                            className="friends-chat-peer"
                          >
                            <VexisAvatar
                              src={
                                row.peer?.avatar_url
                                  ? resolveAvatarSrc(row.peer.avatar_url)
                                  : null
                              }
                              name={label}
                              size="md"
                              status={p.status}
                              showStatus
                            />
                            <span className="friends-chat-peer-meta">
                              <span className="friends-chat-peer-name">
                                {label}
                              </span>
                              <span className="friends-chat-peer-status">
                                {row.peer
                                  ? presenceChromeLabel(row.peer, {
                                      density: "compact",
                                    })
                                  : "Offline"}
                              </span>
                            </span>
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            ) : null}

            {hint ? (
              <p className="hub-error" role="status">
                {hint}
              </p>
            ) : null}
          </>
        )}
      </main>
    </SiteChrome>
  );
}
