import { useEffect, useState } from "react";
import {
  MedalBadge,
  formatSocialError,
  listProfilesByIds,
  medalById,
  resolveAvatarSrc,
  resolvePresence,
  VxProfileHeader,
  type Profile,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { formatGamertag } from "../lib/identity";

type Props = {
  peerUserId: string;
  fallbackLabel?: string | null;
  onBack: () => void;
  onMessage: (peerUserId: string, label: string) => void;
};

const STATUS_LABEL: Record<string, string> = {
  online: "Online",
  in_game: "In Game",
  offline: "Offline",
};

/**
 * Read-only in-app profile for a friend (Options → View Profile).
 * Mirrors AccountScreen chrome without edit / sign-out controls.
 */
export default function FriendProfileScreen({
  peerUserId,
  fallbackLabel,
  onBack,
  onMessage,
}: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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
        const list = await listProfilesByIds(clients, [peerUserId]);
        if (!cancelled) {
          setProfile(list[0] ?? null);
          if (!list[0]) setError("Profile not found.");
        }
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
  }, [peerUserId]);

  const display =
    profile?.display_name ||
    profile?.username ||
    fallbackLabel ||
    peerUserId.slice(0, 8);
  const tag = formatGamertag(
    profile?.username || display,
    peerUserId,
  );
  const avatarSrc = resolveAvatarSrc(profile?.avatar_url) ?? null;
  const presence = profile
    ? resolvePresence(profile)
    : { status: "offline" as const, current_game_title: null };
  const presenceLabel =
    presence.status === "in_game" && presence.current_game_title
      ? `In Game · ${presence.current_game_title}`
      : STATUS_LABEL[presence.status] ?? "Offline";

  const pinnedMedals = (profile?.pinned_medals ?? [])
    .map((id) => medalById(id))
    .filter(Boolean);

  const favoriteLabel = profile?.favorite_system?.trim() || null;

  return (
    <div
      className="screen-pad animate-fade-up account-profile-screen friend-profile-screen"
      data-friend-profile="true"
    >
      <p className="friends-chat-kicker">Friend profile</p>

      <VxProfileHeader
        displayName={display}
        username={tag}
        avatarUrl={avatarSrc}
        vxScore={profile?.vx_score ?? 0}
        syncLevel={profile?.sync_level ?? 1}
      >
        <div className="vx-profile-actions">
          <button
            type="button"
            className="console-cta console-focusable"
            data-console-focus="friend-profile-message"
            tabIndex={0}
            onClick={() => onMessage(peerUserId, display)}
          >
            Message
          </button>
          <button
            type="button"
            className="console-ghost-btn console-focusable"
            data-console-focus="friend-profile-back"
            tabIndex={0}
            onClick={onBack}
          >
            Back
          </button>
        </div>
      </VxProfileHeader>

      <p className="mt-3 text-sm text-console-muted">{presenceLabel}</p>

      {loading ? (
        <p className="mt-6 text-sm text-console-muted" role="status">
          Loading profile…
        </p>
      ) : null}

      {error ? (
        <p className="mt-6 text-sm text-console-danger" role="alert">
          {error}
        </p>
      ) : null}

      {profile?.bio ? (
        <section className="account-bio-block mt-6">
          <h2 className="mb-2 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
            Bio
          </h2>
          <p className="account-bio-text">{profile.bio}</p>
        </section>
      ) : !loading && profile ? (
        <p className="mt-6 text-sm text-console-dim">No bio yet.</p>
      ) : null}

      {favoriteLabel ? (
        <p className="mt-4 text-sm text-console-muted">
          Favorite system · {favoriteLabel}
        </p>
      ) : null}

      <section className="mt-8">
        <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
          Pinned Medals
        </h2>
        {pinnedMedals.length === 0 ? (
          <p className="text-sm text-console-muted">No pinned medals.</p>
        ) : (
          <ul className="account-pinned-medals">
            {pinnedMedals.map((medal) =>
              medal ? (
                <li key={medal.id} className="account-pinned-medal">
                  <MedalBadge
                    medalId={medal.id}
                    iconName={medal.icon_name}
                    tier={medal.tier}
                    size={22}
                  />
                  <div>
                    <p className="account-pinned-title">{medal.title}</p>
                    <p className="account-pinned-meta">+{medal.vx_value} VX</p>
                  </div>
                </li>
              ) : null,
            )}
          </ul>
        )}
      </section>
    </div>
  );
}
