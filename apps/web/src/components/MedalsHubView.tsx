"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  MedalBadge,
  MEDAL_TIER_COLORS,
  MEDAL_TIER_VX,
  SYSTEM_MEDALS_SEED,
  VexisAvatar,
  listMedalsCatalog,
  listVxLeaderboard,
  type MedalCatalogEntry,
  type MedalTier,
  type Profile,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import SiteChrome from "./SiteChrome";

type TierFilter = "all" | MedalTier;

const TIERS: { id: MedalTier; label: string; blurb: string }[] = [
  {
    id: "standard",
    label: "Standard",
    blurb: "Day-one habits — boot, avatar, friends, pad nav.",
  },
  {
    id: "enhanced",
    label: "Enhanced",
    blurb: "Library depth — cores, favorites, dual pads, night owl.",
  },
  {
    id: "elite",
    label: "Elite",
    blurb: "Living-room flex — Konami, party host, RA bridge.",
  },
  {
    id: "apex",
    label: "Apex",
    blurb: "Vexis Pioneer — unlock every other system Medal.",
  },
];

/**
 * Full Medals & VX hub — expands the #37 marketing stub into tier cards,
 * filterable Appwrite catalog, and VX leaderboard.
 */
export default function MedalsHubView() {
  const [catalog, setCatalog] = useState<MedalCatalogEntry[]>([
    ...SYSTEM_MEDALS_SEED,
  ]);
  const [leaders, setLeaders] = useState<Profile[]>([]);
  const [tier, setTier] = useState<TierFilter>("all");
  const [query, setQuery] = useState("");
  const [loadState, setLoadState] = useState<"loading" | "ready">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const clients = getAppwrite();
      if (!clients) {
        if (!cancelled) setLoadState("ready");
        return;
      }
      try {
        const [cats, board] = await Promise.all([
          listMedalsCatalog(clients),
          listVxLeaderboard(clients, 20),
        ]);
        if (!cancelled) {
          if (cats.length) setCatalog(cats);
          setLeaders(board);
        }
      } catch {
        /* seed + empty board */
      } finally {
        if (!cancelled) setLoadState("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((m) => {
      if (tier !== "all" && m.tier !== tier) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q)
      );
    });
  }, [catalog, tier, query]);

  return (
    <SiteChrome active="medals" tone="light">
      <main className="hub-page medals-hub">
        <header className="hub-hero medals-hub-hero">
          <p className="hub-eyebrow">Medals &amp; VX</p>
          <h1>Earn Medals. Bank VX. Climb Sync.</h1>
          <p className="hub-lede">
            Console progress chrome — Electric Indigo Medals, VX score, and Sync
            Level — synced through Appwrite with your Windows profile.
          </p>
          <div className="hub-cta-row">
            <Link href="/profile" className="vx-cta">
              Open profile
            </Link>
            <Link href="/setup" className="vx-ghost">
              Setup Guide
            </Link>
          </div>
        </header>

        <section className="hub-section" aria-labelledby="tier-heading">
          <h2 id="tier-heading">Tiers</h2>
          <p className="hub-section-lede">
            Four tiers from Standard to Apex. VX values are fixed per tier.
          </p>
          <div className="medal-tier-grid">
            {TIERS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`medal-tier-card${tier === t.id ? " is-active" : ""}`}
                style={{ "--tier-color": MEDAL_TIER_COLORS[t.id] } as CSSProperties}
                onClick={() => setTier((cur) => (cur === t.id ? "all" : t.id))}
              >
                <span className="medal-tier-chip" style={{ color: MEDAL_TIER_COLORS[t.id] }}>
                  {t.label}
                </span>
                <strong>+{MEDAL_TIER_VX[t.id]} VX</strong>
                <span>{t.blurb}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="hub-section" aria-labelledby="catalog-heading">
          <div className="hub-section-head">
            <div>
              <h2 id="catalog-heading">Catalog</h2>
              <p className="hub-section-lede">
                {loadState === "loading"
                  ? "Loading from Appwrite…"
                  : `${filtered.length} Medal${filtered.length === 1 ? "" : "s"}`}
                {tier !== "all" ? ` · ${tier}` : ""}
              </p>
            </div>
            <div className="medals-hub-filters">
              <label className="hub-search-field">
                <span className="sr-only">Filter medals</span>
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter by title…"
                />
              </label>
              <button
                type="button"
                className={`vx-ghost${!tier || tier === "all" ? " is-active-filter" : ""}`}
                onClick={() => setTier("all")}
              >
                All
              </button>
            </div>
          </div>

          <ul className="medal-catalog-grid">
            {filtered.map((medal) => (
              <li key={medal.id} className="medal-catalog-card">
                <MedalBadge
                  medalId={medal.id}
                  iconName={medal.icon_name}
                  tier={medal.tier}
                  size={22}
                />
                <div className="medal-catalog-body">
                  <div className="medal-catalog-title-row">
                    <strong>{medal.is_secret ? "Secret Medal" : medal.title}</strong>
                    <span
                      className="medal-catalog-tier"
                      style={{ color: MEDAL_TIER_COLORS[medal.tier] }}
                    >
                      {medal.tier}
                    </span>
                  </div>
                  <p>
                    {medal.is_secret
                      ? "Keep playing — details unlock when you earn it."
                      : medal.description}
                  </p>
                  <span className="medal-catalog-vx">+{medal.vx_value} VX</span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="hub-section" aria-labelledby="vx-board-heading">
          <h2 id="vx-board-heading">VX Leaderboard</h2>
          <p className="hub-section-lede">
            Top VX from Appwrite profiles. Sync Level = floor(VX ÷ 250) + 1.
          </p>
          {leaders.length === 0 ? (
            <div className="hub-empty">
              <p>
                No public scores yet.{" "}
                <Link href="/signup" className="text-[var(--vx)] underline">
                  Create an account
                </Link>{" "}
                and unlock your first Medal in the Windows app.
              </p>
            </div>
          ) : (
            <ol className="vx-leaderboard">
              {leaders.map((p, i) => (
                <li key={p.id} className="vx-leaderboard-row">
                  <span className="vx-leaderboard-rank">{i + 1}</span>
                  <VexisAvatar
                    src={p.avatar_url}
                    name={p.display_name || p.username}
                    size="sm"
                    alt=""
                  />
                  <div className="vx-leaderboard-meta">
                    <Link href={`/profile/${encodeURIComponent(p.username)}`}>
                      {p.display_name || p.username}
                    </Link>
                    <span>@{p.username}</span>
                  </div>
                  <div className="vx-leaderboard-scores">
                    <span title="VX score">
                      <strong>{p.vx_score}</strong> VX
                    </span>
                    <span title="Sync Level">Sync {p.sync_level}</span>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </main>
    </SiteChrome>
  );
}
