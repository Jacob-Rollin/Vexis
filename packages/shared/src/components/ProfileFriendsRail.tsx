import type { ReactNode } from "react";
import { Users } from "lucide-react";
import type { DisplayPresenceStatus } from "../presence";
import { VexisAvatar as ProfileRailAvatar } from "./VexisAvatar"; // pragma: allowlist secret

export type ProfileFriendsRailItem = {
  id: string;
  peerUserId: string;
  name: string;
  username?: string | null;
  avatarUrl?: string | null;
  frameId?: string | null;
  status: DisplayPresenceStatus;
  /** Presence / last-online / Sync line under the name. */
  subtitle: string;
};

export type ProfileFriendsRailProps = {
  title: string;
  friends: readonly ProfileFriendsRailItem[];
  emptyLabel?: string;
  viewAllLabel?: string;
  onViewAll?: () => void;
  onSelect?: (item: ProfileFriendsRailItem) => void;
  /**
   * Optional row wrapper (e.g. Next `<Link>`). Defaults to a focusable button
   * that calls `onSelect`.
   */
  renderRow?: (
    item: ProfileFriendsRailItem,
    inner: ReactNode,
  ) => ReactNode;
  className?: string;
  /** Cap painted rows (View All still opens full Friends). */
  maxRows?: number;
  /** Prefix for `data-console-focus` ids (desktop pad harvest). */
  focusPrefix?: string;
  /** Subtle trailing chevron on selectable rows (default true). */
  showChevron?: boolean;
};

/**
 * Compact Friends sidebar for Profile Medals layouts (web + desktop).
 * Call sites supply Convex-mapped rows — no network I/O here.
 */
export function ProfileFriendsRail({
  title,
  friends,
  emptyLabel = "No friends yet.",
  viewAllLabel = "View All",
  onViewAll,
  onSelect,
  renderRow,
  className = "",
  maxRows = 12,
  focusPrefix = "profile-friends",
  showChevron = true,
}: ProfileFriendsRailProps) {
  const rows = friends.slice(0, Math.max(1, maxRows));

  return (
    <aside
      className={`profile-friends-rail ${className}`.trim()}
      aria-label={title}
    >
      <header className="profile-friends-rail-head">
        <h2 className="profile-friends-rail-title">{title}</h2>
        {onViewAll ? (
          <button
            type="button"
            className="profile-friends-rail-view-all"
            data-console-focus={`${focusPrefix}-view-all`}
            onClick={onViewAll}
          >
            {viewAllLabel}
          </button>
        ) : null}
      </header>

      {rows.length === 0 ? (
        <div className="profile-friends-rail-empty">
          <Users
            className="profile-friends-rail-empty-icon"
            aria-hidden
            size={28}
            strokeWidth={1.5}
          />
          <p>{emptyLabel}</p>
        </div>
      ) : (
        <ul className="profile-friends-rail-list">
          {rows.map((item, index) => {
            const inner = (
              <>
                <ProfileRailAvatar
                  src={item.avatarUrl}
                  name={item.name}
                  size="sm"
                  status={item.status}
                  showStatus
                  frameId={item.frameId}
                  className="profile-friends-rail-avatar"
                />
                <span className="profile-friends-rail-meta">
                  <span className="profile-friends-rail-name">{item.name}</span>
                  <span className="profile-friends-rail-sub">{item.subtitle}</span>
                </span>
                {showChevron ? (
                  <span className="profile-friends-rail-chevron" aria-hidden>
                    ›
                  </span>
                ) : null}
              </>
            );
            return (
              <li key={item.id} className="profile-friends-rail-item">
                {renderRow ? (
                  renderRow(item, inner)
                ) : (
                  <button
                    type="button"
                    className="profile-friends-rail-row"
                    data-console-focus={`${focusPrefix}-row-${index}`}
                    onClick={() => onSelect?.(item)}
                  >
                    {inner}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}

export default ProfileFriendsRail;
