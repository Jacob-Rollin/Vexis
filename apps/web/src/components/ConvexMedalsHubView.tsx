"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  healRaBadgeArtUrl,
  MedalBadge,
  MEDAL_TIER_COLORS,
  MEDAL_TIER_VX,
  SYSTEM_MEDALS_SEED,
  readDurableJson,
  writeDurableJson,
  type MedalCatalogEntry,
  type MedalTier,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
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

export default function ConvexMedalsHubView() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const seedCatalog = useMutation(api.medals.seedCatalog);
  // Free-tier: no catalog / unlock Convex reads for guests.
  const catalogQuery = useQuery(
    api.medals.listCatalog,
    isAuthenticated ? {} : "skip",
  );
  const mine = useQuery(
    api.medals.listMine,
    isAuthenticated ? {} : "skip",
  );
  // Badge art lives on user_trophies (written at hardcore import via Worker
  // batch) — reuse Convex rows; never hit RA per medal on this hub.
  const trophies = useQuery(
    api.medals.listMyTrophies,
    isAuthenticated ? {} : "skip",
  );
  const me = useQuery(
    api.profiles.getMyProfile,
    isAuthenticated ? {} : "skip",
  );
  const [tier, setTier] = useState<TierFilter>("all");
  const [query, setQuery] = useState("");
  const [seedBusy, setSeedBusy] = useState(false);
  const [seedHint, setSeedHint] = useState<string | null>(null);

  const catalog: MedalCatalogEntry[] = useMemo(() => {
    if (catalogQuery && catalogQuery.length) {
      const rows = (catalogQuery as MedalCatalogEntry[]).map((m) => ({
        id: m.id,
        unlock_type: m.unlock_type,
        game_id: m.game_id,
        title: m.title,
        description: m.description,
        tier: m.tier,
        vx_value: m.vx_value,
        icon_name: m.icon_name,
        is_secret: m.is_secret,
      }));
      // Medal definitions are static — durable so hub reopen skips cold paint.
      writeDurableJson("medalCatalog", rows);
      return rows;
    }
    const cached = readDurableJson<MedalCatalogEntry[]>("medalCatalog");
    if (cached?.length) return cached;
    return [...SYSTEM_MEDALS_SEED];
  }, [catalogQuery]);

  const unlockedIds = useMemo(() => {
    const set = new Set<string>();
    // null = auth not ready; undefined = still loading — leave empty until ready
    // without writing that flash into durable state.
    if (mine === undefined || mine === null) return set;
    for (const row of mine as Array<{ medal_id: string }>) {
      set.add(row.medal_id);
    }
    return set;
  }, [mine]);

  /** `ra-{achievementId}` → RetroAchievements badge CDN (ProfileView parity). */
  const medalImageById = useMemo(() => {
    const map: Record<string, string> = {};
    if (trophies === undefined || trophies === null) return map;
    for (const t of trophies as Array<{
      ra_achievement_id?: number | null;
      badge_url?: string | null;
    }>) {
      if (t.ra_achievement_id == null) continue;
      const healed = healRaBadgeArtUrl(t.badge_url)?.replace(
        /_lock(\.png)(?=$|\?)/i,
        "$1",
      );
      if (healed) map[`ra-${t.ra_achievement_id}`] = healed;
    }
    return map;
  }, [trophies]);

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

  async function onSeed() {
    setSeedBusy(true);
    setSeedHint(null);
    try {
      const r = await seedCatalog({});
      setSeedHint(
        `Catalog ready (${r.total} medals, ${r.inserted} new${
          r.patched ? `, ${r.patched} VX/tier patched` : ""
        }).`,
      );
    } catch (err) {
      setSeedHint(
        err instanceof Error ? err.message : "Could not seed catalog",
      );
    } finally {
      setSeedBusy(false);
    }
  }

  return (
    <SiteChrome active="medals">
      <main className="hub-page">
        {isLoading ? (
          <div className="hub-empty">
            <p>Loading medals…</p>
          </div>
        ) : !isAuthenticated ? (
          <div className="hub-empty">
            <p className="hub-empty-title">Sign in to browse Medals &amp; VX</p>
            <p className="hub-lede">
              Catalog, unlocks, and compare are for signed-in players.
            </p>
            <div className="hub-cta-row">
              <Link
                href={`/login?next=${encodeURIComponent("/medals")}`}
                className="vx-cta"
              >
                Sign in
              </Link>
              <Link href="/signup" className="vx-ghost">
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <>
            <header className="hub-hero">
              <p className="hub-eyebrow">Medals &amp; VX</p>
              <h1>Unlock the board</h1>
              <p className="hub-lede">
                Convex-backed catalog and unlocks. Link RetroAchievements on
                your profile to import prior hardcore achievements into VX.
              </p>
              {me ? (
                <p className="hub-lede">
                  Your score: <strong>{me.vx_score} VX</strong> · Sync{" "}
                  {me.sync_level} · {unlockedIds.size} unlocked
                </p>
              ) : null}
            </header>

            <div className="hub-cta-row" style={{ marginBottom: "1rem" }}>
              <Link href="/profile" className="vx-cta">
                Profile / RA link
              </Link>
              <button
                type="button"
                className="vx-ghost"
                disabled={seedBusy}
                onClick={() => void onSeed()}
              >
                Refresh catalog seed
              </button>
            </div>
            {seedHint ? <p role="status">{seedHint}</p> : null}

            <div className="hub-cta-row" style={{ flexWrap: "wrap" }}>
              <button
                type="button"
                className={tier === "all" ? "vx-cta" : "vx-ghost"}
                onClick={() => setTier("all")}
              >
                All
              </button>
              {TIERS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={tier === t.id ? "vx-cta" : "vx-ghost"}
                  style={{ borderColor: MEDAL_TIER_COLORS[t.id] }}
                  onClick={() => setTier(t.id)}
                >
                  {t.label} ({MEDAL_TIER_VX[t.id]} VX)
                </button>
              ))}
            </div>

            <label style={{ display: "block", margin: "1rem 0" }}>
              Search
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Medal title or id"
              />
            </label>

            <ul
              style={{
                listStyle: "none",
                padding: 0,
                display: "grid",
                gap: "0.75rem",
              }}
            >
              {filtered.map((m) => {
                const unlocked = unlockedIds.has(m.id);
                return (
                  <li
                    key={m.id}
                    style={{
                      display: "flex",
                      gap: "0.75rem",
                      alignItems: "center",
                      opacity: unlocked || !m.is_secret ? 1 : 0.55,
                    }}
                  >
                    <MedalBadge
                      medalId={m.id}
                      iconName={m.icon_name}
                      tier={m.tier}
                      size={22}
                      secretLocked={m.is_secret && !unlocked}
                      imageSrc={medalImageById[m.id] ?? null}
                    />
                    <div>
                      <strong>
                        {m.is_secret && !unlocked ? "Secret Medal" : m.title}
                      </strong>
                      <div>
                        {m.is_secret && !unlocked
                          ? "Keep exploring…"
                          : m.description}
                      </div>
                      <div>
                        {m.tier} · {m.vx_value} VX
                        {unlocked ? " · Unlocked" : ""}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </main>
    </SiteChrome>
  );
}
