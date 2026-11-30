import type { CSSProperties, ReactNode } from "react";
import { MEDAL_INDIGO } from "../medals/catalog";
import { VexisAvatar } from "./VexisAvatar";

export type VxProfileHeaderProps = {
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  vxScore?: number;
  syncLevel?: number;
  /** Compact pill-only row for friends lists. */
  compact?: boolean;
  className?: string;
  children?: ReactNode;
};

/**
 * Profile chrome with VX pill + Sync Level (Indigo medals branding).
 * Focus rings remain #B84DFF via console CSS — this component never overrides them.
 */
export function VxProfileHeader({
  displayName,
  username,
  avatarUrl,
  vxScore = 0,
  syncLevel = 1,
  compact = false,
  className = "",
  children,
}: VxProfileHeaderProps) {
  const initial = (displayName || "?").slice(0, 1).toUpperCase();
  const style = {
    "--medal-indigo": MEDAL_INDIGO,
  } as CSSProperties;

  if (compact) {
    return (
      <div className={`vx-profile-compact ${className}`.trim()} style={style}>
        <span className="vx-pill" title="VX score">
          <span className="vx-pill-label">VX</span>
          <span className="vx-pill-value">{vxScore}</span>
        </span>
        <span className="vx-sync" title="Sync Level">
          Sync {syncLevel}
        </span>
        {children}
      </div>
    );
  }

  return (
    <header className={`vx-profile-header ${className}`.trim()} style={style}>
      <VexisAvatar
        src={avatarUrl}
        name={displayName || initial}
        size="lg"
        className="vx-profile-avatar"
      />
      <div className="vx-profile-text">
        <p className="vx-profile-name">{displayName}</p>
        {username ? <p className="vx-profile-tag">{username}</p> : null}
        <div className="vx-profile-stats">
          <span className="vx-pill" title="VX score">
            <span className="vx-pill-label">VX</span>
            <span className="vx-pill-value">{vxScore}</span>
          </span>
          <span className="vx-sync" title="Sync Level">
            Sync Level {syncLevel}
          </span>
        </div>
      </div>
      {children}
    </header>
  );
}

export default VxProfileHeader;
