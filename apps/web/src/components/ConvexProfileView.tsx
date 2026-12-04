"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  VexisAvatar,
  formatSocialError,
  mapConvexProfile,
  resolveAvatarSrc,
  resolvePresence,
  type ConvexPublicProfile,
  type ProfileStatus,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { useConvexFriends } from "../hooks/useConvexFriends";
import SiteChrome from "./SiteChrome";

const STATUS_LABEL: Record<ProfileStatus, string> = {
  online: "Online",
  in_game: "In Game",
  offline: "Offline",
};

type Props = {
  /** Public /profile/[username] handle. Empty = own card. */
  username?: string;
  isOwnProfile?: boolean;
};

/**
 * Phase 2 Convex profile + friends (medals/VX awards return in Phase 3).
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
  const friendsApi = useConvexFriends();

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [inviteUsername, setInviteUsername] = useState("");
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
                      {STATUS_LABEL[presence.status]}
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
                <h2>Friends</h2>
                <p className="hub-lede">
                  Live presence on Convex. Medals awards return in Phase 3.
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
                                {STATUS_LABEL[p.status]}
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
