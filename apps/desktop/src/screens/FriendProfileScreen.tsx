import { useEffect, useState } from "react";
import {
  MedalBadge,
  MedalsShowcase,
  formatSocialError,
  httpsArtUrl,
  listMedalsCatalog,
  listProfilesByIds,
  listUserGameShelf,
  listUserMedals,
  medalById,
  resolvePresence,
  VxProfileHeader,
  type MedalCatalogEntry,
  type Profile,
  type UserGameShelfItem,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { friendAvatarSrc } from "../lib/avatars";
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

/**
 * Read-only in-app profile for a friend (Options → View Profile).
 * Mirrors web ProfileView data: avatar, name, handle, VX/Sync, status, bio,
 * pinned medals, recent games shelf, and full unlocked medals set.
 */
export default function FriendProfileScreen({
  peerUserId,
  fallbackLabel,
  onBack,
  onMessage,
}: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [catalog, setCatalog] = useState<MedalCatalogEntry[]>([]);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => new Set());
  const [shelfGames, setShelfGames] = useState<UserGameShelfItem[]>([]);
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
        const found = list[0] ?? null;
        if (!cancelled) {
          setProfile(found);
          if (!found) setError("Profile not found.");
        }
        if (!found) return;

        // Paint header first; medals + shelf hydrate like web ProfileView.
        const [cat, owned, shelf] = await Promise.all([
          listMedalsCatalog(clients).catch(() => [] as MedalCatalogEntry[]),
          listUserMedals(clients, peerUserId).catch(() => []),
          listUserGameShelf(clients, peerUserId, 24).catch(
            () => [] as UserGameShelfItem[],
          ),
        ]);
        if (cancelled) return;
        setCatalog(cat);
        setUnlockedIds(new Set(owned.map((m) => m.medal_id)));
        setShelfGames(shelf);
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
  // friendAvatarSrc maps pool paths through Electron assetUrl; VexisAvatar also
  // runs renderableAvatarSrc so packaged file:// never hits FS-root /avatars/.
  const avatarSrc = friendAvatarSrc(profile?.avatar_url);
  const presence = profile
    ? resolvePresence(profile)
    : { status: "offline" as const, current_game_title: null };
  const presenceLabel =
    presence.status === "in_game" && presence.current_game_title
      ? `In Game · ${presence.current_game_title}`
      : STATUS_LABEL[presence.status] ?? "Offline";

  const pinnedMedals = (profile?.pinned_medals ?? [])
    .map((id) => medalById(id) ?? catalog.find((c) => c.id === id) ?? null)
    .filter(Boolean);

  const favoriteLabel = profile?.favorite_system?.trim() || null;

  const recentGames = shelfGames
    .filter((g) => g.last_played_at || g.favorite)
    .slice(0, 8);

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

      <section className="mt-8 friend-profile-shelf">
        <h2 className="mb-3 font-mono text-xs uppercase tracking-[0.22em] text-console-muted">
          Recent Games
        </h2>
        {recentGames.length === 0 ? (
          <p className="text-sm text-console-muted">
            No favorites or recent plays synced yet.
          </p>
        ) : (
          <ul className="friend-profile-games">
            {recentGames.map((g) => {
              const hours = formatPlayHours(g.play_seconds);
              const last = formatLastPlayed(g.last_played_at);
              return (
                <li key={g.id} className="friend-profile-game">
                  <span className="friend-profile-game-cover" aria-hidden>
                    <span>{g.title.slice(0, 1)}</span>
                    {httpsArtUrl(g.cover_art_url) ? (
                      <img
                        src={httpsArtUrl(g.cover_art_url) ?? undefined}
                        alt=""
                        onError={(e) => {
                          e.currentTarget.style.display = "none";
                        }}
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="friend-profile-game-title">{g.title}</p>
                    <p className="friend-profile-game-meta">
                      {g.favorite
                        ? hours || last || "Favorite"
                        : hours || last || "Recently played"}
                      {g.console_system ? ` · ${g.console_system}` : ""}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {!loading && catalog.length > 0 ? (
        <div className="mt-10">
          <MedalsShowcase
            catalog={catalog}
            unlockedIds={unlockedIds}
            initialFilter="unlocked"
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
    </div>
  );
}
