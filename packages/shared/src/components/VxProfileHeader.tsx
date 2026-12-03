import type { CSSProperties, ReactNode } from "react";
import { MEDAL_INDIGO } from "../medals/catalog";
import { VexisAvatar } from "./VexisAvatar";

export type VxProfileHeaderProps = {
  displayName: string;
  username?: string | null;
  avatarUrl?: string | null;
  vxScore?: number;
  syncLevel?: number;
  /** Decorative avatar frame id. */
  frameId?: string | null;
  /** Play streak days — non-focusable chrome pill when > 0. */
  playStreakDays?: number | null;
  /** Signature game cover for vignetted header backdrop. */
  signatureCover?: string | null;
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
  frameId = null,
  playStreakDays = null,
  signatureCover = null,
  compact = false,
  className = "",
  children,
}: VxProfileHeaderProps) {
  const initial = (displayName || "?").slice(0, 1).toUpperCase();
  const streak = Math.max(0, Math.floor(Number(playStreakDays ?? 0)));
  const cover =
    typeof signatureCover === "string" && signatureCover.trim()
      ? signatureCover.trim()
      : null;
  const style = {
    "--medal-indigo": MEDAL_INDIGO,
    ...(cover
      ? ({
          "--vx-signature-cover": `url(${JSON.stringify(cover)})`,
        } as CSSProperties)
      : {}),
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
        {streak > 0 ? (
          <span className="vx-streak" title={`${streak}-day play streak`} aria-hidden>
            🔥 {streak}-Day Streak
          </span>
        ) : null}
        {children}
      </div>
    );
  }

  return (
    <header
      className={`vx-profile-header${cover ? " has-signature" : ""} ${className}`.trim()}
      style={style}
    >
      <VexisAvatar
        src={avatarUrl}
        name={displayName || initial}
        size="lg"
        frameId={frameId}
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
          {streak > 0 ? (
            <span
              className="vx-streak"
              title={`${streak}-day play streak`}
              aria-hidden
            >
              🔥 {streak}-Day Streak
            </span>
          ) : null}
        </div>
      </div>
      {children}
    </header>
  );
}

export default VxProfileHeader;
