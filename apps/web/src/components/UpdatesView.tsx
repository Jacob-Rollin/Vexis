"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  VexisLogo,
  readTtlJson,
  writeTtlJson,
} from "@retro-gaming/shared";
import { DESKTOP_DOWNLOAD_URL, DESKTOP_VERSION } from "../lib/downloads";
import SiteChrome from "./SiteChrome";

/** Matches Worker releases edge cache (~5m) — soft static, not live social. */
const RELEASES_TTL_MS = 5 * 60 * 1000;
const RELEASES_CACHE_KEY = "vexis.releases.latest";
const RELEASES_CACHE_VER = "releases-v1";

type HighlightGroup = {
  label: string;
  items: string[];
};

type ReleaseNote = {
  version: string;
  title: string;
  summary: string;
  groups?: HighlightGroup[];
  highlights?: string[];
};

/** Fallback featured notes when `/api/releases/latest` is unreachable. */
const FEATURED_FALLBACK: ReleaseNote = {
  version: DESKTOP_VERSION,
  title: "Store, Home flagship, and pad polish",
  summary:
    "Post–0.2.38 polish batch: legal Store Phase 1, Home flagship console layout, Guide/Profile/Friends/Game Details fixes, Library filters, pad cursor hide, bounty dropdown, and D1 leaderboard snapshots.",
  groups: [
    {
      label: "Desktop",
      items: [
        "Store Phase 1 — legal homebrew catalog + desktop Store tab",
        "Home flagship PS5/Xbox console layout; Guide save/load + Home pad focus",
        "Profile modals/scroll, Friends leave-off restore, Game Details cinematic polish",
        "Library LT/RT filter chips + cover rings; pad cursor auto-hide; Weekly Bounties in profile dropdown",
      ],
    },
    {
      label: "Companion + backend",
      items: [
        "Cloudflare D1 leaderboard snapshots with Appwrite fallback",
        `Windows download CTA pinned to v${DESKTOP_VERSION}`,
      ],
    },
  ],
};

const HISTORY: ReleaseNote[] = [
  {
    version: "0.2.19",
    title: "Desktop sounds restored",
    summary:
      "Boot, navigation SFX, and ambient pad work again after a Vite chunk split duplicated the shared audio graph (#99).",
    highlights: [
      "Single shared audio chunk for mute/volume bus",
      "Boot Sound A shares the UI SFX graph",
      "Windows NSIS updates via latest.yml",
    ],
  },
  {
    version: "0.2.18",
    title: "Web covers + /messages",
    summary:
      "Library cover backfill for the web shelf (#95), Workers /messages redirect (#96), and silent NSIS in-app updates (#98).",
    highlights: [
      "Public cover URLs for web shelf",
      "/messages on Workers",
      "Silent quitAndInstall for NSIS auto-update",
    ],
  },
  {
    version: "web",
    title: "Friends chat on web & mobile",
    summary:
      "Read and send Appwrite DMs from the companion site — same messages collection as the Windows console.",
    highlights: [
      "/messages hub with friend list + thread",
      "Profile Message opens peer thread",
      "formatSocialError on send failures",
    ],
  },
  {
    version: "0.2.15",
    title: "Client-valid friendship ACL + friendly errors",
    summary:
      "Friend send/Accept/Deny/Cancel and session invites work from Client SDKs (#83).",
    highlights: [
      "users-scoped dualPartyPermissions for Client SDKs",
      "formatSocialError scrubs Appwrite permission strings",
      "v0.2.15 update path for 0.2.14 installs",
    ],
  },
  {
    version: "0.2.14",
    title: "Friend Accept ACL + app-wide D-pad focus",
    summary:
      "Recipients can Accept friend requests (#80), and every interactive desktop control is D-pad reachable (#81).",
    highlights: [
      "Dual-party friendship document ACL",
      "Nearest-band D-pad focus + Library Refresh/Invite",
      "v0.2.14 update path for 0.2.13 installs",
    ],
  },
  {
    version: "0.2.13",
    title: "Guide overlay, OSK, Library Refresh",
    summary:
      "Steam-style Guide overlay + N64/handheld netplay (#75), spatial D-pad / bio OSK (#76), and Library Refresh games (#78).",
    highlights: [
      "Guide overlay + N64/handheld netplay",
      "Spatial D-pad / bio OSK",
      "Library Refresh games from header",
    ],
  },
  {
    version: "0.2.12",
    title: "Party invites + landing mobile hamburger",
    summary:
      "Living-room netplay party invites (#73) and landing mobile SiteChrome hamburger (#72).",
    highlights: [
      "Party invites + RetroArch MITM relay",
      "Landing mobile SiteChrome hamburger",
      "v0.2.12 update path for 0.2.11 installs",
    ],
  },
  {
    version: "0.2.11",
    title: "Friends cancel, mobile chrome, Obsidian profiles",
    summary:
      "Cancel outgoing friend requests, Obsidian profile bodies, and mobile Get App / avatar harden.",
    highlights: [
      "Cancel outgoing friend requests (web + desktop)",
      "Obsidian profile bodies + mobile Get App / avatar harden",
      "v0.2.11 update path for 0.2.10 installs",
    ],
  },
  {
    version: "0.2.10",
    title: "Ambient, Guide, Play/About, auto cores",
    summary:
      "Ambient menu pad, Guide/Friends, Play→About, auto cores, plus companion profile Obsidian polish.",
    highlights: [
      "Ambient menu pad that ducks when a game launches",
      "Guide overlay + Friends flow improvements",
      "Profile Obsidian bodies + navbar search chrome",
    ],
  },
  {
    version: "0.2.0",
    title: "First-run & living room",
    summary:
      "Fullscreen launch fixed, setup wizard for RetroArch + ROMs, controllers screen, and Now Playing presence.",
    highlights: [
      "Detect / browse emulator path and ROM folder",
      "Gamepad detection with live input mapping",
      "In-game status while you play",
    ],
  },
];

type LatestReleaseApi = {
  tag_name?: string | null;
  name?: string | null;
  body?: string | null;
  html_url?: string | null;
  published_at?: string | null;
};

function versionFromTag(tag: string | null | undefined): string | null {
  if (!tag) return null;
  const m = String(tag).trim().match(/^v?(\d+\.\d+\.\d+)/i);
  return m?.[1] ?? null;
}

function featuredFromApi(api: LatestReleaseApi): ReleaseNote | null {
  const version = versionFromTag(api.tag_name) ?? DESKTOP_VERSION;
  const title =
    (typeof api.name === "string" && api.name.trim()) ||
    FEATURED_FALLBACK.title;
  const body =
    typeof api.body === "string" && api.body.trim() ? api.body.trim() : "";
  const summary =
    body
      .split(/\r?\n/)
      .map((l) => l.replace(/^#+\s*/, "").trim())
      .find((l) => l.length > 12) || FEATURED_FALLBACK.summary;
  const bullets = body
    .split(/\r?\n/)
    .map((l) => l.replace(/^[-*•]\s+/, "").trim())
    .filter((l) => l.length > 4 && !l.startsWith("#"))
    .slice(0, 6);
  return {
    version,
    title: title.replace(/^v?\d+\.\d+\.\d+\s*[-–—:]*\s*/i, "").trim() || title,
    summary: summary.slice(0, 320),
    groups:
      bullets.length > 0
        ? [{ label: "Highlights", items: bullets }]
        : FEATURED_FALLBACK.groups,
  };
}

export default function UpdatesView() {
  const [featured, setFeatured] = useState<ReleaseNote>(FEATURED_FALLBACK);
  const [releaseUrl, setReleaseUrl] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({
    "0.2.19": true,
  });

  useEffect(() => {
    let cancelled = false;
    type CachedRelease = {
      featured: ReleaseNote;
      html_url: string | null;
    };
    const cached = readTtlJson<CachedRelease>(
      RELEASES_CACHE_KEY,
      RELEASES_CACHE_VER,
    );
    if (cached?.featured) {
      setFeatured(cached.featured);
      if (cached.html_url) setReleaseUrl(cached.html_url);
    }
    void (async () => {
      try {
        const res = await fetch("/api/releases/latest", {
          headers: { Accept: "application/json" },
        });
        if (!res.ok) return;
        const data = (await res.json()) as LatestReleaseApi;
        if (cancelled) return;
        const next = featuredFromApi(data);
        if (next) setFeatured(next);
        const html =
          typeof data.html_url === "string" && data.html_url
            ? data.html_url
            : null;
        if (html) setReleaseUrl(html);
        if (next) {
          writeTtlJson(
            RELEASES_CACHE_KEY,
            { featured: next, html_url: html } satisfies CachedRelease,
            { appVersion: RELEASES_CACHE_VER, ttlMs: RELEASES_TTL_MS },
          );
        }
      } catch {
        /* keep FEATURED_FALLBACK — still matches DESKTOP_VERSION download CTA */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  function toggle(version: string) {
    setOpen((prev) => ({ ...prev, [version]: !prev[version] }));
  }

  const downloadLabel = `Download v${DESKTOP_VERSION}`;
  const featuredCtaVersion = featured.version || DESKTOP_VERSION;

  return (
    <SiteChrome active="updates">
      <div className="updates-page">
        <section className="updates-hero">
          <div className="updates-hero-inner mx-auto max-w-5xl px-5 py-16 md:px-8 md:py-20">
            <div className="brand-mark-settle mb-6">
              <VexisLogo variant="light" layout="full" size="lg" />
            </div>
            <p className="font-mono text-[0.72rem] uppercase tracking-[0.22em] text-[var(--vx-deep)]">
              VEXIS OS SYSTEM SOFTWARE
            </p>
            <h1
              className="mt-3 max-w-[16ch] text-[clamp(2rem,5vw,3.1rem)] font-bold leading-[1.05] tracking-tight text-[var(--text)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Latest System Updates
            </h1>
            <p className="mt-4 max-w-[42ch] text-[1.02rem] leading-relaxed text-[var(--muted)]">
              Release notes for the Windows console — player-friendly highlights
              from what actually shipped.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
                {downloadLabel}
              </a>
              <Link href="/#download" className="vx-ghost">
                Companion home
              </Link>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-5xl px-5 pb-20 md:px-8">
          <article className="updates-featured animate-fade-up">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-[var(--vx-deep)]">
                  Featured · v{featured.version}
                </p>
                <h2
                  className="mt-2 text-2xl font-bold text-[var(--text)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {featured.title}
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
                  {featured.summary}
                </p>
              </div>
              <a
                href={DESKTOP_DOWNLOAD_URL}
                className="vx-cta shrink-0 !px-3.5 !py-2 !text-[0.78rem]"
              >
                Get v{featuredCtaVersion}
              </a>
            </div>

            <div className="updates-cats">
              {featured.groups?.map((g) => (
                <div key={g.label} className="updates-cat">
                  <h3 className="updates-cat-label">{g.label}</h3>
                  <ul>
                    {g.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            {releaseUrl && (
              <p className="mt-4 text-[0.78rem] text-[var(--muted)]">
                Full GitHub notes:{" "}
                <a
                  href={releaseUrl}
                  className="text-[var(--vx)] underline"
                  target="_blank"
                  rel="noreferrer"
                >
                  latest release
                </a>
              </p>
            )}
          </article>

          <h2
            className="mt-14 text-lg font-bold text-[var(--text)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Earlier versions
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Timeline of prior System Software drops.
          </p>

          <div className="updates-timeline mt-6">
            {HISTORY.map((rel) => {
              const isOpen = Boolean(open[rel.version]);
              return (
                <div key={rel.version} className="updates-acc">
                  <button
                    type="button"
                    className="updates-acc-head"
                    aria-expanded={isOpen}
                    onClick={() => toggle(rel.version)}
                  >
                    <span className="updates-acc-ver">v{rel.version}</span>
                    <span className="updates-acc-title">{rel.title}</span>
                    <span className="updates-acc-chev" aria-hidden>
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="updates-acc-body">
                      <p>{rel.summary}</p>
                      {rel.highlights && (
                        <ul>
                          {rel.highlights.map((h) => (
                            <li key={h}>{h}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </SiteChrome>
  );
}
