import type { ReactNode } from "react";

/**
 * Console-style Profile HUD strip — one quiet bar under profile actions.
 * Omit segments when data is missing (friend views) rather than painting
 * viewer zeros.
 */
export type ProfileStatsHudProps = {
  /** Already formatted hours label without trailing "Played" (e.g. `12h`, `3.2h`). */
  hoursLabel?: string | null;
  medalsUnlocked?: number | null;
  medalsTotal?: number | null;
  gameCount?: number | null;
  systemCount?: number | null;
  /** Accessible name for the strip. */
  label?: string;
};

function sep() {
  return (
    <span className="account-profile-hud-sep" aria-hidden>
      •
    </span>
  );
}

export default function ProfileStatsHud({
  hoursLabel,
  medalsUnlocked,
  medalsTotal,
  gameCount,
  systemCount,
  label = "Profile stats",
}: ProfileStatsHudProps) {
  const parts: ReactNode[] = [];

  if (hoursLabel) {
    parts.push(
      <span key="hours" className="account-profile-hud-item">
        <strong>{hoursLabel}</strong> Played
      </span>,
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
      <span key="medals" className="account-profile-hud-item">
        <strong>
          {medalsUnlocked}/{medalsTotal}
        </strong>{" "}
        Medals ({pct}%)
      </span>,
    );
  }

  if (gameCount != null && Number.isFinite(gameCount)) {
    parts.push(
      <span key="games" className="account-profile-hud-item">
        <strong>{gameCount}</strong> Games
      </span>,
    );
  }

  if (systemCount != null && Number.isFinite(systemCount)) {
    parts.push(
      <span key="systems" className="account-profile-hud-item">
        <strong>{systemCount}</strong> Systems
      </span>,
    );
  }

  if (parts.length === 0) return null;

  const row: ReactNode[] = [];
  parts.forEach((node, i) => {
    if (i > 0) row.push(<span key={`sep-${i}`}>{sep()}</span>);
    row.push(node);
  });

  return (
    <div className="account-profile-hud-strip" aria-label={label}>
      {row}
    </div>
  );
}
