import { useMemo, useState, type CSSProperties } from "react";
import type { MedalCatalogEntry } from "../types";
import { MEDAL_INDIGO, MEDAL_TIER_COLORS } from "../medals/catalog";
import { MedalBadge } from "./MedalBadge";

export type MedalsFilter =
  | "all"
  | "unlocked"
  | "locked"
  | "system"
  | "games";

export type MedalsShowcaseProps = {
  catalog: MedalCatalogEntry[];
  unlockedIds: ReadonlySet<string> | Set<string>;
  className?: string;
  /** Initial filter tab. */
  initialFilter?: MedalsFilter;
  /**
   * When viewing another player's medals, medals the viewer also unlocked.
   * Shows a "You also own" chip on overlapping unlocks.
   */
  alsoOwnedIds?: ReadonlySet<string> | Set<string>;
  /** RA badge art by medal id (preferred inside the tier circle). */
  imageByMedalId?: ReadonlyMap<string, string> | Record<string, string>;
  /** Game cover fallback by medal id when badge art is missing. */
  coverByMedalId?: ReadonlyMap<string, string> | Record<string, string>;
  /**
   * Optional public unlock counts from D1 (`medal_id → count`).
   * Rarity chrome only — never replaces personal ownership.
   */
  unlockCountsByMedalId?: ReadonlyMap<string, number> | Record<string, number>;
};

function lookupArt(
  map: ReadonlyMap<string, string> | Record<string, string> | undefined,
  id: string,
): string | null {
  if (!map) return null;
  let v: string | undefined;
  if ("get" in map && typeof map.get === "function") {
    v = map.get(id);
  } else {
    v = (map as Record<string, string>)[id];
  }
  return typeof v === "string" && v.trim() ? v : null;
}

function lookupCount(
  map: ReadonlyMap<string, number> | Record<string, number> | undefined,
  id: string,
): number | null {
  if (!map) return null;
  let v: number | undefined;
  if ("get" in map && typeof map.get === "function") {
    v = map.get(id);
  } else {
    v = (map as Record<string, number>)[id];
  }
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) return null;
  return Math.floor(v);
}

const FILTERS: { id: MedalsFilter; label: string }[] = [
  { id: "unlocked", label: "Unlocked" },
  { id: "locked", label: "Locked" },
  { id: "all", label: "All" },
  { id: "system", label: "System OS" },
  { id: "games", label: "Games" },
];

export const MEDALS_FILTER_ORDER: readonly MedalsFilter[] = FILTERS.map(
  (f) => f.id,
);

/**
 * Medals gallery — Unlocked / Locked / All / System OS / Games.
 * Secret medals show a placeholder title until unlocked.
 */
export function MedalsShowcase({
  catalog,
  unlockedIds,
  className = "",
  initialFilter = "unlocked",
  alsoOwnedIds,
  imageByMedalId,
  coverByMedalId,
  unlockCountsByMedalId,
}: MedalsShowcaseProps) {
  const [filter, setFilter] = useState<MedalsFilter>(initialFilter);

  const rows = useMemo(() => {
    return catalog.filter((m) => {
      const owned = unlockedIds.has(m.id);
      switch (filter) {
        case "unlocked":
          return owned;
        case "locked":
          return !owned;
        case "system":
          return m.unlock_type === "system";
        case "games":
          return m.unlock_type === "game";
        default:
          return true;
      }
    });
  }, [catalog, filter, unlockedIds]);

  const unlockedCount = catalog.filter((m) => unlockedIds.has(m.id)).length;

  return (
    <section
      className={`medals-showcase ${className}`.trim()}
      style={{ "--medal-indigo": MEDAL_INDIGO } as CSSProperties}
      aria-label="Medals"
    >
      <header className="medals-showcase-head">
        <h2 className="medals-showcase-title">Medals</h2>
        <p className="medals-showcase-sub">
          {unlockedCount} / {catalog.length} unlocked
        </p>
      </header>

      <div className="medals-showcase-tabs" role="tablist" aria-label="Filter Medals">
        {FILTERS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            className={`medals-showcase-tab${filter === tab.id ? " is-active" : ""}`}
            data-console-focus={`medals-filter-${tab.id}`}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ul className="medals-showcase-grid">
        {rows.length === 0 ? (
          <li className="medals-showcase-empty">No Medals in this view.</li>
        ) : (
          rows.map((medal) => {
            const owned = unlockedIds.has(medal.id);
            const alsoOwned = Boolean(owned && alsoOwnedIds?.has(medal.id));
            const secretLocked = medal.is_secret && !owned;
            const color = MEDAL_TIER_COLORS[medal.tier];
            return (
              <li
                key={medal.id}
                className={`medals-showcase-card${owned ? " is-unlocked" : " is-locked"}${medal.tier === "apex" ? " is-apex" : ""}${alsoOwned ? " is-also-owned" : ""}`}
                style={{ "--medal-tier": color } as CSSProperties}
                data-console-focus={`medal-${medal.id}`}
              >
                <MedalBadge
                  medalId={medal.id}
                  iconName={medal.icon_name}
                  tier={medal.tier}
                  size={28}
                  secretLocked={secretLocked}
                  className="medals-showcase-icon"
                  imageSrc={lookupArt(imageByMedalId, medal.id)}
                  fallbackImageSrc={lookupArt(coverByMedalId, medal.id)}
                />
                <div className="medals-showcase-meta">
                  <p className="medals-showcase-name">
                    {secretLocked ? "Secret Medal" : medal.title}
                  </p>
                  <p className="medals-showcase-desc text-xs">
                    {secretLocked
                      ? "Keep exploring to reveal this Medal."
                      : medal.description}
                  </p>
                  <p className="medals-showcase-vx">
                    {medal.vx_value} VX • {medal.tier}
                    {owned ? " • Unlocked" : ""}
                    {(() => {
                      const n = lookupCount(unlockCountsByMedalId, medal.id);
                      return n != null ? ` • ${n} unlocked` : "";
                    })()}
                  </p>
                  {alsoOwned ? (
                    <p className="medals-showcase-also">You also own</p>
                  ) : null}
                </div>
              </li>
            );
          })
        )}
      </ul>
    </section>
  );
}

export default MedalsShowcase;
