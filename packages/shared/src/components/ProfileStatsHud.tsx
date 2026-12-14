import type { ReactNode } from "react";
import { Clock, Gamepad2, Monitor, Star, Trophy } from "lucide-react";

/**
 * Concept C — quiet console Profile HUD strip only.
 * Large values; icon + label under each (Played / Medals / Games / System(s) / Favorite).
 * No Expand Player Breakdown — strip is non-focusable chrome.
 */
export type ProfileStatsHudProps = {
  /** Already formatted hours label without trailing "Played" (e.g. `12h`). */
  hoursLabel?: string | null;
  medalsUnlocked?: number | null;
  medalsTotal?: number | null;
  gameCount?: number | null;
  systemCount?: number | null;
  /** Favorite console label (Edit Profile pick or inferred). */
  favoriteConsole?: string | null;
  /** Accessible name for the strip. */
  label?: string;
  className?: string;
};

const ICON_SIZE = 12;
const ICON_STROKE = 2.2;

function cell(
  key: string,
  value: ReactNode,
  caption: string,
  icon: ReactNode,
) {
  return (
    <span key={key} className="profile-stats-hud-item">
      <strong>{value}</strong>
      <span className="profile-stats-hud-caption">
        <span className="profile-stats-hud-icon" aria-hidden>
          {icon}
        </span>
        <span className="profile-stats-hud-caption-text">{caption}</span>
      </span>
    </span>
  );
}

export function ProfileStatsHud({
  hoursLabel,
  medalsUnlocked,
  medalsTotal,
  gameCount,
  systemCount,
  favoriteConsole,
  label = "Profile stats",
  className = "",
}: ProfileStatsHudProps) {
  const parts: ReactNode[] = [];

  if (hoursLabel) {
    parts.push(
      cell(
        "hours",
        hoursLabel,
        "Played",
        <Clock size={ICON_SIZE} strokeWidth={ICON_STROKE} />,
      ),
    );
  }

  if (
    medalsUnlocked != null &&
    medalsTotal != null &&
    medalsTotal > 0 &&
    Number.isFinite(medalsUnlocked) &&
    Number.isFinite(medalsTotal)
  ) {
    const pct = Math.min(
      100,
      Math.round((Math.max(0, medalsUnlocked) / medalsTotal) * 100),
    );
    parts.push(
      cell(
        "medals",
        `${medalsUnlocked}/${medalsTotal}`,
        `Medals ${pct}%`,
        <Trophy size={ICON_SIZE} strokeWidth={ICON_STROKE} />,
      ),
    );
  }

  if (gameCount != null && Number.isFinite(gameCount)) {
    parts.push(
      cell(
        "games",
        gameCount,
        "Games",
        <Gamepad2 size={ICON_SIZE} strokeWidth={ICON_STROKE} />,
      ),
    );
  }

  if (systemCount != null && Number.isFinite(systemCount)) {
    parts.push(
      cell(
        "system",
        systemCount,
        systemCount === 1 ? "System" : "Systems",
        <Monitor size={ICON_SIZE} strokeWidth={ICON_STROKE} />,
      ),
    );
  }

  const fav = (favoriteConsole || "").trim();
  if (fav && fav !== "—") {
    parts.push(
      cell(
        "favorite",
        fav,
        "Favorite",
        <Star size={ICON_SIZE} strokeWidth={ICON_STROKE} />,
      ),
    );
  }

  if (parts.length === 0) return null;

  return (
    <div
      className={`profile-stats-hud${className ? ` ${className}` : ""}`}
      aria-label={label}
    >
      <div className="profile-stats-hud-strip" role="group">
        {parts}
      </div>
    </div>
  );
}

export default ProfileStatsHud;
