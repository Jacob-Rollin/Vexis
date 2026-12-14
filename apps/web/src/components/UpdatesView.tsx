"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  readTtlJson,
  writeTtlJson,
} from "@retro-gaming/shared";
import { DESKTOP_DOWNLOAD_URL, DESKTOP_VERSION } from "../lib/downloads";
import SiteChrome from "./SiteChrome";

/** Matches Worker releases edge cache (~5m) — soft static, not live social. */
const RELEASES_TTL_MS = 5 * 60 * 1000;
const RELEASES_CACHE_KEY = "[REDACTED].releases.latest";
const RELEASES_CACHE_VER = "releases-v2";

type HighlightGroup = {
  label: string;
  items: string[];
};

type PlatformKind = "Windows OS" | "Web Companion";

type ReleaseNote = {
  version: string;
  title: string;
  summary: string;
  platform: PlatformKind;
  groups?: HighlightGroup[];
  highlights?: string[];
};

/** Curated player-facing featured notes (prefer over raw GitHub body jargon). */
const FEATURED_FALLBACK: ReleaseNote = {
  version: DESKTOP_VERSION,
  title: "Avatar frames that stick — and a snappier companion",
  summary:
    "Your Sync frame color and Medal effect stay equipped after Save and refresh on Windows and the web companion. Profiles and Medals load cleaner while friends chat and presence stay live.",
  platform: "Windows OS",
  groups: [
    {
      label: "Console Experience",
      items: [
        "**Avatar frames stick** — Sync color and Medal effect survive Save → refresh on the Windows console.",
        "**Profile chrome** — the frame you picked stays on your avatar instead of snapping back to default.",
        "**One living-room OS** — same medal and profile look whether you boot from the desktop app or update in place.",
      ],
    },
    {
      label: "Social, Profiles & Web",
      items: [
        "**Companion profiles** — web Profile keeps your equipped frame after refresh; no ghost local overlay.",
        "**Smoother hubs** — Medals & VX and Profile share one live feed so the site feels lighter without dropping chat or presence.",
        "**Download ready** — Windows 10/11 installer pinned to v" + DESKTOP_VERSION + ".",
      ],
    },
  ],
};

const HISTORY: ReleaseNote[] = [
  {
    version: "0.2.19",
    title: "Desktop sounds restored",
    summary:
      "Boot chime, menu moves, and ambient pad audio play cleanly again on the Windows console.",
    platform: "Windows OS",
    highlights: [
      "**Menu audio** — mute and volume control one shared sound bus again.",
      "**Boot sound** — startup chime lines up with the rest of the UI SFX.",
      "**In-app updates** — Windows installs keep updating from the latest release feed.",
    ],
  },
  {
    version: "0.2.18",
    title: "Web covers + Messages",
    summary:
      "Library covers fill out on the companion shelf, Messages works on the hosted site, and Windows updates install quietly in the background.",
    platform: "Windows OS",
    highlights: [
      "**Shelf covers** — public cover art for games on the web companion.",
      "**Messages hub** — open friend chats from the hosted /messages route.",
      "**Quiet updates** — Windows auto-update finishes without a noisy restart dance.",
    ],
  },
  {
    version: "web",
    title: "Friends chat on web & mobile",
    summary:
      "Read and send the same friend messages from the companion site that you use on the Windows console.",
    platform: "Web Companion",
    highlights: [
      "**Messages hub** — friend list plus thread on the companion site.",
      "**Profile → Message** — jump straight into a peer chat from a profile.",
      "**Clearer send errors** — friendly copy when a message fails to send.",
    ],
  },
  {
    version: "0.2.15",
    title: "Friend actions that just work",
    summary:
      "Send, Accept, Deny, and Cancel friend requests — plus session invites — work smoothly from the client.",
    platform: "Windows OS",
    highlights: [
      "**Friend controls** — Accept / Deny / Cancel behave the same on web and desktop.",
      "**Friendly errors** — permission noise is scrubbed into plain language.",
      "**Update path** — 0.2.14 installs can move up to v0.2.15 cleanly.",
    ],
  },
  {
    version: "0.2.14",
    title: "Accept friends + full D-pad reach",
    summary:
      "Recipients can Accept friend requests, and every interactive desktop control is reachable with the D-pad.",
    platform: "Windows OS",
    highlights: [
      "**Accept requests** — the person you invited can confirm from their side.",
      "**D-pad focus** — Library Refresh, Invite, and the rest of the shell stay pad-reachable.",
      "**Update path** — 0.2.13 installs can move up to v0.2.14 cleanly.",
    ],
  },
  {
    version: "0.2.13",
    title: "Guide overlay, on-screen keyboard, Library Refresh",
    summary:
      "Steam-style Guide overlay with N64/handheld netplay, spatial D-pad / bio keyboard, and Library Refresh from the header.",
    platform: "Windows OS",
    highlights: [
      "**Guide overlay** — overlay-style Guide with N64 and handheld netplay hooks.",
      "**On-screen keyboard** — spatial D-pad typing for bios and text fields.",
      "**Library Refresh** — rescan games from the Library header.",
    ],
  },
  {
    version: "0.2.12",
    title: "Party invites + mobile menu",
    summary:
      "Living-room netplay party invites on desktop, plus a proper hamburger menu on the landing mobile chrome.",
    platform: "Windows OS",
    highlights: [
      "**Party invites** — invite friends into a living-room netplay session.",
      "**Mobile menu** — landing hamburger matches the rest of the companion chrome.",
      "**Update path** — 0.2.11 installs can move up to v0.2.12 cleanly.",
    ],
  },
  {
    version: "0.2.11",
    title: "Cancel invites, Obsidian profiles, mobile harden",
    summary:
      "Cancel outgoing friend requests, Obsidian profile bodies, and tighter mobile Get App / avatar behavior.",
    platform: "Windows OS",
    highlights: [
      "**Cancel requests** — take back an outgoing friend invite on web and desktop.",
      "**Obsidian profiles** — profile bodies match the dark console chrome.",
      "**Mobile harden** — Get App and avatar chrome behave more reliably on small screens.",
    ],
  },
  {
    version: "0.2.10",
    title: "Ambient pad, Guide, Play/About, auto cores",
    summary:
      "Ambient menu pad, Guide/Friends flow, Play→About, automatic cores, plus companion profile Obsidian polish.",
    platform: "Windows OS",
    highlights: [
      "**Ambient pad** — soft menu bed that ducks when a game launches.",
      "**Guide + Friends** — overlay and friends flow refinements.",
      "**Profile chrome** — Obsidian bodies with navbar search on the companion.",
    ],
  },
  {
    version: "0.2.0",
    title: "First-run & living room",
    summary:
      "Fullscreen launch fixed, setup wizard for emulator + ROMs, controllers screen, and Now Playing presence.",
    platform: "Windows OS",
    highlights: [
      "**Setup wizard** — detect or browse your emulator path and ROM folder.",
      "**Controllers** — gamepad detection with live input mapping.",
      "**Now Playing** — in-game status while you play.",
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

/** Render `**Lead** — detail` highlights with a bold lead-in. */
function renderHighlight(text: string): ReactNode {
  const m = text.match(/^\*\*(.+?)\*\*\s*(?:[—–-]\s*)?(.*)$/);
  if (!m) return text;
  const [, lead, rest] = m;
  if (!rest) return <strong className="font-semibold text-[var(--text)]">{lead}</strong>;
  return (
    <>
      <strong className="font-semibold text-[var(--text)]">{lead}</strong>
      {" — "}
      {rest}
    </>
  );
}

function platformPill(platform: PlatformKind) {
  return (
    <span className="updates-platform-pill">{platform}</span>
  );
}

export default function UpdatesView() {
  const [featured, setFeatured] = useState<ReleaseNote>(FEATURED_FALLBACK);
  const [releaseUrl, setReleaseUrl] = useState<string | null>(null);
  /** Earlier versions stay collapsed until the player opens one. */
  const [open, setOpen] = useState<Record<string, boolean>>({});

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
      // Prefer curated copy; only adopt cached version / keep groups from fallback if missing.
      setFeatured({
        ...FEATURED_FALLBACK,
        version: cached.featured.version || FEATURED_FALLBACK.version,
      });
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
        const apiVersion = versionFromTag(data.tag_name);
        const next: ReleaseNote = {
          ...FEATURED_FALLBACK,
          version: apiVersion || DESKTOP_VERSION,
        };
        setFeatured(next);
        const html =
          typeof data.html_url === "string" && data.html_url
            ? data.html_url
            : null;
        if (html) setReleaseUrl(html);
        writeTtlJson(
          RELEASES_CACHE_KEY,
          { featured: next, html_url: html } satisfies CachedRelease,
          { appVersion: RELEASES_CACHE_VER, ttlMs: RELEASES_TTL_MS },
        );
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

  return (
    <SiteChrome active="updates">
      <div className="updates-page">
        <section className="updates-hero">
          <div className="updates-hero-inner mx-auto max-w-5xl px-5 py-16 md:px-8 md:py-20">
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
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
                {downloadLabel}
              </a>
              <span className="updates-os-badge">Windows 10/11 • 64-bit</span>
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
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-mono text-[0.68rem] uppercase tracking-[0.18em] text-[var(--vx-deep)]">
                    Featured · v{featured.version}
                  </p>
                  {platformPill(featured.platform)}
                </div>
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
              <span className="updates-latest-pill shrink-0" aria-label="Latest release">
                Latest Release ✓
              </span>
            </div>

            <div className="updates-cats">
              {featured.groups?.map((g) => (
                <div key={g.label} className="updates-cat">
                  <h3 className="updates-cat-label">{g.label}</h3>
                  <ul>
                    {g.items.map((item) => (
                      <li key={item}>{renderHighlight(item)}</li>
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
                    <span className="updates-acc-ver-row">
                      <span className="updates-acc-ver">v{rel.version}</span>
                      {platformPill(rel.platform)}
                    </span>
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
                            <li key={h}>{renderHighlight(h)}</li>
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
