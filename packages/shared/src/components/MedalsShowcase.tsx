import {
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import type { MedalCatalogEntry } from "../types";
import { MEDAL_INDIGO, MEDAL_TIER_COLORS } from "../medals/catalog";
import {
  matchesMedalsFilter,
  type MedalsFilter,
} from "../medals/medalsFilter";
import { MedalBadge } from "./MedalBadge";

export type { MedalsFilter } from "../medals/medalsFilter";
export { matchesMedalsFilter } from "../medals/medalsFilter";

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
  /** Game title under the achievement name for RA / game medals. */
  gameTitleByMedalId?: ReadonlyMap<string, string> | Record<string, string>;
  /**
   * Optional public unlock counts from D1 (`medal_id → count`).
   * Rarity chrome only — never replaces personal ownership.
   * Prefer omitting on Profile / Friend showcase (confusing “N unlocked”).
   */
  unlockCountsByMedalId?: ReadonlyMap<string, number> | Record<string, number>;
  /**
   * Hide the far-right `{n} / {total} unlocked` beside the Medals header.
   * Profile HUD strip owns that count on desktop Account / Friend screens.
   */
  hideUnlockSummary?: boolean;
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
 * Desktop shell listens for this after a Medals filter tab change so pad /
 * mouse harvest picks up newly visible cards (incl. locked). Shell harvest
 * MutationObserver is permanently off — without this bump, Locked / Games /
 * System OS leave focus stuck on the prior Unlocked set.
 */
export const MEDALS_FILTER_CHANGED_EVENT = "vexis:medals-filter"; // pragma: allowlist secret

/**
 * Game Details RA badge grid mounts async after progress SWR. Shell harvest MO
 * is off — dispatch this so pad/mouse can hover newly painted medal tiles.
 */
export const GAME_DETAIL_RA_MEDALS_EVENT = "vexis:game-detail-ra-medals"; // pragma: allowlist secret


/**
 * Medals gallery — Unlocked / Locked / All / System OS / Games.
 * Secret medals show a placeholder title until unlocked.
 *
 * Cards stay mounted across filter tabs (CSS-hidden when out of view) so
 * Locked → All does not remount every owned RA row and freeze the shell.
 */
export function MedalsShowcase({
  catalog,
  unlockedIds,
  className = "",
  initialFilter = "unlocked",
  alsoOwnedIds,
  imageByMedalId,
  coverByMedalId,
  gameTitleByMedalId,
  unlockCountsByMedalId,
  hideUnlockSummary = false,
}: MedalsShowcaseProps) {
  const [filter, setFilter] = useState<MedalsFilter>(initialFilter);
  /** Filters visited this mount — union keeps already-painted cards alive. */
  const [mountedFilters, setMountedFilters] = useState(
    () => new Set<MedalsFilter>([initialFilter]),
  );

  useEffect(() => {
    setMountedFilters((prev) => {
      if (prev.has(filter)) return prev;
      const next = new Set(prev);
      next.add(filter);
      return next;
    });
  }, [filter]);

  // After LT/RT or click swaps Unlocked↔Locked↔…, `data-console-focus` moves
  // onto the newly visible cards (locked tiles included). Notify the shell so
  // it re-harvests — MO→focusTick is off, and soft input/focusin bumps miss
  // programmatic tab `.click()` plus the post-harvest quiet window.
  useEffect(() => {
    if (typeof window === "undefined") return;
    let inner = 0;
    const outer = window.requestAnimationFrame(() => {
      inner = window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event(MEDALS_FILTER_CHANGED_EVENT));
      });
    });
    return () => {
      window.cancelAnimationFrame(outer);
      if (inner) window.cancelAnimationFrame(inner);
    };
  }, [filter]);

  function selectFilter(next: MedalsFilter) {
    // Mount the tab synchronously so LOCKED/GAMES do not flash empty for one
    // frame while waiting on the useEffect that expands mountedFilters.
    setMountedFilters((prev) => {
      if (prev.has(next)) return prev;
      const copy = new Set(prev);
      copy.add(next);
      return copy;
    });
    setFilter(next);
  }

  const mountedRows = useMemo(() => {
    // Always keep Unlocked∪Locked mounted once either is visited so LOCKED
    // cards exist as soon as the catalog includes unearned system/game rows.
    const filters = new Set(mountedFilters);
    if (filters.has("unlocked") || filters.has("locked") || filters.has("all")) {
      filters.add("unlocked");
      filters.add("locked");
    }
    return catalog.filter((m) =>
      [...filters].some((f) => matchesMedalsFilter(m, f, unlockedIds)),
    );
  }, [catalog, mountedFilters, unlockedIds]);

  const visibleCount = useMemo(() => {
    let n = 0;
    for (const m of mountedRows) {
      if (matchesMedalsFilter(m, filter, unlockedIds)) n += 1;
    }
    return n;
  }, [mountedRows, filter, unlockedIds]);

  // Prefer unlock-set size (same SoT as Profile header) so a partial catalog
  // cannot under-report "X / Y unlocked" as only the cards currently painted.
  const unlockedInCatalog = catalog.filter((m) => unlockedIds.has(m.id)).length;
  const unlockedCount = Math.max(unlockedIds.size, unlockedInCatalog);
  const catalogTotal = Math.max(catalog.length, unlockedCount);

  return (
    <section
      className={`medals-showcase ${className}`.trim()}
      style={{ "--medal-indigo": MEDAL_INDIGO } as CSSProperties}
      aria-label="Medals"
    >
      <header className="medals-showcase-head">
        <h2 className="medals-showcase-title">Medals</h2>
        {hideUnlockSummary ? null : (
          <p className="medals-showcase-sub">
            {unlockedCount} / {catalogTotal} unlocked
          </p>
        )}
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
            onClick={() => selectFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <ul className="medals-showcase-grid">
        {mountedRows.map((medal) => {
          const owned = unlockedIds.has(medal.id);
          const alsoOwned = Boolean(owned && alsoOwnedIds?.has(medal.id));
          const secretLocked = medal.is_secret && !owned;
          const color = MEDAL_TIER_COLORS[medal.tier];
          const visible = matchesMedalsFilter(medal, filter, unlockedIds);
          return (
            <li
              key={medal.id}
              className={`medals-showcase-card${owned ? " is-unlocked" : " is-locked"}${medal.tier === "apex" ? " is-apex" : ""}${alsoOwned ? " is-also-owned" : ""}${visible ? "" : " is-filter-hidden"}`}
              data-tier={medal.tier}
              style={{ "--medal-tier": color } as CSSProperties}
              data-console-focus={visible ? `medal-${medal.id}` : undefined}
              hidden={!visible}
              aria-hidden={!visible}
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
                {(() => {
                  if (secretLocked) return null;
                  const gameTitle = lookupArt(gameTitleByMedalId, medal.id);
                  // Secondary game logo — cover thumb when game-scoped (own +
                  // friend Profile). Title chip alone was easy to miss when
                  // resolve maps were empty on friend views.
                  const gameCover = lookupArt(coverByMedalId, medal.id);
                  if (!gameTitle && !gameCover) return null;
                  return (
                    <p className="medals-showcase-game text-xs">
                      {gameCover ? (
                        <img
                          className="medals-showcase-game-logo"
                          src={gameCover}
                          alt=""
                          draggable={false}
                          decoding="async"
                          referrerPolicy="no-referrer"
                          style={{ opacity: 0 }}
                          onLoad={(e) => {
                            e.currentTarget.style.opacity = "1";
                          }}
                          onError={(e) => {
                            e.currentTarget.style.display = "none";
                          }}
                        />
                      ) : null}
                      {gameTitle ? (
                        <span className="medals-showcase-game-label">
                          {gameTitle}
                        </span>
                      ) : null}
                    </p>
                  );
                })()}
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
        })}
        {visibleCount === 0 ? (
          <li className="medals-showcase-empty">No Medals in this view.</li>
        ) : null}
      </ul>
    </section>
  );
}

export default MedalsShowcase;
