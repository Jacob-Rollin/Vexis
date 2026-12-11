import type { ReactNode } from "react";

/**
 * Console-style Profile HUD strip — equal-width cells across full width.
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
  /** Favorite console label (Edit Profile pick or inferred). */
  favoriteConsole?: string | null;
  /** Accessible name for the strip. */
  label?: string;
};

function cell(key: string, value: ReactNode, caption: string) {
  return (
    <span key={key} className="account-profile-hud-item">
      <strong>{value}</strong>
      <span className="account-profile-hud-label">{caption}</span>
    </span>
  );
}

export default function ProfileStatsHud({
  hoursLabel,
  medalsUnlocked,
  medalsTotal,
  gameCount,
  systemCount,
  favoriteConsole,
  label = "Profile stats",
}: ProfileStatsHudProps) {
  const parts: ReactNode[] = [];

  if (hoursLabel) {
    parts.push(cell("hours", hoursLabel, "Played"));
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
      cell("medals", `${medalsUnlocked}/${medalsTotal} (${pct}%)`, "Medals"),
    );
  }

  if (gameCount != null && Number.isFinite(gameCount)) {
    parts.push(cell("games", gameCount, "Games"));
  }

  if (systemCount != null && Number.isFinite(systemCount)) {
    parts.push(cell("systems", systemCount, "Systems"));
  }

  const fav = (favoriteConsole || "").trim();
  if (fav && fav !== "—") {
    parts.push(cell("favorite", fav, "Favorite"));
  }

  if (parts.length === 0) return null;

  return (
    <div className="account-profile-hud-strip" aria-label={label}>
      {parts}
    </div>
  );
}
