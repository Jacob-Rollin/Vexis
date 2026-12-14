import { useState, type ReactNode } from "react";
import type { MedalTier } from "../types";
import { MEDAL_TIER_SHORT } from "../medals/catalog";

const TIER_ORDER: MedalTier[] = ["standard", "enhanced", "elite", "apex"];

/**
 * Concept C — quiet console Profile HUD.
 * Collapsed: Played · Medals (%) · Games · System · Favorite
 * Focusable expand reveals Player Breakdown (VX / Sync / tiers / friends).
 * Purple focus only on the expand control — stats stay non-focusable chrome.
 */
export type ProfileStatsHudBreakdown = {
  vx?: number | null;
  syncLevel?: number | null;
  /** 0–100 into current Sync Level band. */
  syncPct?: number | null;
  /** e.g. `94 / 250 VX`. */
  syncMeta?: string | null;
  tiers?: Partial<Record<MedalTier, number>> | null;
  friends?: number | null;
};

export type ProfileStatsHudProps = {
  /** Already formatted hours label without trailing "Played" (e.g. `12h`). */
  hoursLabel?: string | null;
  medalsUnlocked?: number | null;
  medalsTotal?: number | null;
  gameCount?: number | null;
  systemCount?: number | null;
  /** Favorite console label (Edit Profile pick or inferred). */
  favoriteConsole?: string | null;
  /** Optional Player Breakdown panel (A expands). */
  breakdown?: ProfileStatsHudBreakdown | null;
  /** Accessible name for the strip. */
  label?: string;
  /** `data-console-focus` id for the expand control (desktop pad). */
  expandFocusId?: string;
  /**
   * Force expand chrome on/off. Defaults to true when `breakdown` has any
   * paintable field.
   */
  expandable?: boolean;
  className?: string;
  onExpandedChange?: (expanded: boolean) => void;
};

function cell(key: string, value: ReactNode, caption: string) {
  return (
    <span key={key} className="profile-stats-hud-item">
      <strong>{value}</strong>
      <span className="profile-stats-hud-caption">{caption}</span>
    </span>
  );
}

function hasBreakdown(b: ProfileStatsHudBreakdown | null | undefined): boolean {
  if (!b) return false;
  if (b.vx != null && Number.isFinite(b.vx)) return true;
  if (b.syncLevel != null && Number.isFinite(b.syncLevel)) return true;
  if (b.friends != null && Number.isFinite(b.friends)) return true;
  if (b.tiers) {
    for (const t of TIER_ORDER) {
      const n = b.tiers[t];
      if (n != null && Number.isFinite(n)) return true;
    }
  }
  return false;
}

export function ProfileStatsHud({
  hoursLabel,
  medalsUnlocked,
  medalsTotal,
  gameCount,
  systemCount,
  favoriteConsole,
  breakdown = null,
  label = "Profile stats",
  expandFocusId = "profile-stats-expand",
  expandable,
  className = "",
  onExpandedChange,
}: ProfileStatsHudProps) {
  const [expanded, setExpanded] = useState(false);
  const canExpand = expandable ?? hasBreakdown(breakdown);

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
    parts.push(cell("system", systemCount, "System"));
  }

  const fav = (favoriteConsole || "").trim();
  if (fav && fav !== "—") {
    parts.push(cell("favorite", fav, "Favorite"));
  }

  if (parts.length === 0 && !canExpand) return null;

  function setOpen(next: boolean) {
    setExpanded(next);
    onExpandedChange?.(next);
  }

  const tiers = breakdown?.tiers;
  const showTiers =
    tiers &&
    TIER_ORDER.some((t) => {
      const n = tiers[t];
      return n != null && Number.isFinite(n);
    });

  return (
    <div
      className={`profile-stats-hud${expanded ? " is-expanded" : ""}${className ? ` ${className}` : ""}`}
      aria-label={label}
    >
      {parts.length > 0 ? (
        <div className="profile-stats-hud-strip" role="group">
          {parts}
        </div>
      ) : null}

      {canExpand ? (
        <button
          type="button"
          className="profile-stats-hud-expand"
          data-console-focus={expandFocusId}
          aria-expanded={expanded}
          aria-controls={expanded ? `${expandFocusId}-panel` : undefined}
          onClick={() => setOpen(!expanded)}
          onKeyDown={(e) => {
            if (
              expanded &&
              (e.key === "Escape" ||
                e.key === "Backspace" ||
                e.key === "b" ||
                e.key === "B")
            ) {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            }
          }}
        >
          <kbd className="profile-stats-hud-a" aria-hidden>
            A
          </kbd>
          <span>
            {expanded ? "Collapse Player Breakdown" : "Expand Player Breakdown"}
          </span>
        </button>
      ) : null}

      {canExpand && expanded && breakdown ? (
        <div
          id={`${expandFocusId}-panel`}
          className="profile-stats-hud-breakdown"
          role="region"
          aria-label="Player Breakdown"
        >
          {breakdown.vx != null && Number.isFinite(breakdown.vx) ? (
            <span className="profile-stats-hud-break-item">
              <span className="profile-stats-hud-break-label">Total VX</span>
              <strong className="profile-stats-hud-break-value tabular-nums">
                {breakdown.vx}
              </strong>
            </span>
          ) : null}

          {breakdown.syncLevel != null &&
          Number.isFinite(breakdown.syncLevel) ? (
            <span className="profile-stats-hud-break-item profile-stats-hud-break-sync">
              <span className="profile-stats-hud-break-label">
                Sync Level{" "}
                <span className="profile-stats-hud-break-lv">
                  LV. {breakdown.syncLevel}
                </span>
              </span>
              {breakdown.syncPct != null && Number.isFinite(breakdown.syncPct) ? (
                <span className="profile-stats-hud-sync-bar" aria-hidden>
                  <span
                    className="profile-stats-hud-sync-fill"
                    style={{
                      width: `${Math.max(0, Math.min(100, breakdown.syncPct))}%`,
                    }}
                  />
                </span>
              ) : null}
              {breakdown.syncMeta ? (
                <span className="profile-stats-hud-break-meta tabular-nums">
                  {breakdown.syncMeta}
                </span>
              ) : null}
            </span>
          ) : null}

          {showTiers && tiers ? (
            <span className="profile-stats-hud-break-item profile-stats-hud-break-tiers">
              <span className="profile-stats-hud-break-label">Medal Tiers</span>
              <span className="profile-stats-hud-tier-row">
                {TIER_ORDER.map((t) => {
                  const n = tiers[t] ?? 0;
                  return (
                    <span
                      key={t}
                      className={`profile-stats-hud-tier is-tier-${t}`}
                      title={`${n} ${t}`}
                    >
                      <span className="profile-stats-hud-tier-name">
                        {MEDAL_TIER_SHORT[t]}
                      </span>
                      <span className="profile-stats-hud-tier-count tabular-nums">
                        {n}
                      </span>
                    </span>
                  );
                })}
              </span>
            </span>
          ) : null}

          {breakdown.friends != null && Number.isFinite(breakdown.friends) ? (
            <span className="profile-stats-hud-break-item">
              <span className="profile-stats-hud-break-label">Friends</span>
              <strong className="profile-stats-hud-break-value tabular-nums">
                {breakdown.friends}
              </strong>
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export default ProfileStatsHud;
