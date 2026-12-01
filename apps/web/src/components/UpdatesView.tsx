"use client";

import { useState } from "react";
import Link from "next/link";
import { VexisLogo } from "@retro-gaming/shared";
import { DESKTOP_DOWNLOAD_URL, DESKTOP_VERSION } from "../lib/downloads";
import SiteChrome from "./SiteChrome";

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

const FEATURED: ReleaseNote = {
  version: "0.2.19",
  title: "Desktop sounds restored",
  summary:
    "Boot, navigation SFX, and ambient pad work again after a Vite chunk split duplicated the shared audio graph (#99). Mute / volume / autoplay stay in sync.",
  groups: [
    {
      label: "Audio",
      items: [
        "Single shared audio-*.js chunk so mute/volume/AudioContext stay one bus",
        "Boot Sound A uses the same graph as UI SFX + ambient",
        "Explicit autoplayPolicy + unlock/resume so short cues aren’t dropped",
      ],
    },
    {
      label: "Staying current",
      items: [
        "Windows NSIS installs update via latest.yml to 0.2.19",
        "System → About → Check for updates picks up this feed",
      ],
    },
  ],
};

const HISTORY: ReleaseNote[] = [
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
      "Friend send/Accept/Deny/Cancel and session invites work from Client SDKs (#83) — no more Appwrite “Permissions must be one of…” failures — on top of the 0.2.14 dual-party + focus stack.",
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
      "Recipients can Accept friend requests (#80), and every interactive desktop control is D-pad reachable with nearest-band spatial snap (#81).",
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
      "Steam-style Guide overlay + N64/handheld netplay (#75), spatial D-pad / bio OSK (#76), and Library Refresh games (#78) on top of the 0.2.12 party-invites stack.",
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
      "Living-room netplay party invites (#73) and landing mobile SiteChrome hamburger (#72) on top of the 0.2.11 friends/mobile stack.",
    highlights: [
      "Party invites + RetroArch MITM relay (NES / SNES / Genesis / N64)",
      "Landing mobile SiteChrome hamburger",
      "v0.2.12 update path for 0.2.11 installs",
    ],
  },
  {
    version: "0.2.11",
    title: "Friends cancel, mobile chrome, Obsidian profiles",
    summary:
      "Combined #67–#69: Obsidian profile bodies, cancel outgoing friend requests, and mobile Get App / avatar harden — plus everything already in 0.2.10.",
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
      "Post-#66 console era on Windows: ambient menu pad, Guide/Friends, Play→About, auto cores, plus companion profile Obsidian polish.",
    highlights: [
      "Ambient menu pad that ducks when a game launches",
      "Guide overlay + Friends flow improvements",
      "Profile Obsidian bodies + navbar search chrome",
    ],
  },
  {
    version: "0.2.9",
    title: "About, picker glow, smoother updates",
    summary:
      "Check your installed version and updates from System → About. Who’s Playing focus rings stay fully visible, and the Vexis mark sits cleanly in the bottom prompt bar.",
    highlights: [
      "System → About with Check for updates",
      "Who’s Playing focus glow no longer clips",
      "v0.2.9 update path for 0.2.8 installs",
    ],
  },
  {
    version: "0.2.8",
    title: "Desktop icon + auto-update",
    summary:
      "Windows Start Menu, desktop shortcut, and taskbar now use the locked Vexis mark. In-app updates are more reliable for published Windows builds.",
    highlights: [
      "Official Vexis mark embedded in the Windows app",
      "Smoother check-for-updates from System → About",
      "One-time reinstall if shortcuts still showed the old Electron icon",
    ],
  },
  {
    version: "0.2.7",
    title: "Landing, profile, day-one console",
    summary:
      "Console-brand landing, gamer profile + System Software updates, day-one polish, and controller landing pad fix.",
    highlights: [
      "One-click Windows .exe download CTAs",
      "Auto-update prompts + slimmer first-run wizard",
      "Button-prompt footer, ambient pad, D-pad / shoulder SFX",
    ],
  },
  {
    version: "0.2.6",
    title: "Brand lock, Medals, seamless play",
    summary:
      "Official logo boot, 37 neon avatars, Medals & VX, quieter RetroArch launches, and UI sound that respects mute.",
    highlights: [
      "CRT boot settle with indigo chrome accents",
      "Medals & VX Score with Sync Level",
      "Seamless fullscreen play + Guide overlay",
    ],
  },
  {
    version: "0.2.5",
    title: "Console game hub",
    summary:
      "Xbox-Home-style chrome, Who’s Playing picker, game detail hub with Play primary, and hash/sidecar metadata slots.",
    highlights: [
      "Profile left · menu center · clock right top bar",
      "Guide-style account panel; B / Esc never drops fullscreen",
      "CRC / SHA-1 metadata index + Advanced details drawer",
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
  {
    version: "0.1.0",
    title: "First Windows build",
    summary:
      "Initial Windows installer — bring-your-own files only, no ROMs or BIOS bundled.",
    highlights: [
      "Packaged Electron console shell for Windows",
      "Release feed ready for future in-app updates",
      "BYO emulator + library foundation",
    ],
  },
];


export default function UpdatesView() {
  const [open, setOpen] = useState<Record<string, boolean>>({
    "0.2.8": true,
    "0.2.7": false,
    "0.2.6": false,
    "0.2.5": false,
    "0.2.0": false,
    "0.1.0": false,
  });

  function toggle(version: string) {
    setOpen((prev) => ({ ...prev, [version]: !prev[version] }));
  }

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
                Download v{DESKTOP_VERSION}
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
                  Featured · v{FEATURED.version}
                </p>
                <h2
                  className="mt-2 text-2xl font-bold text-[var(--text)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {FEATURED.title}
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
                  {FEATURED.summary}
                </p>
              </div>
              <a
                href={DESKTOP_DOWNLOAD_URL}
                className="vx-cta shrink-0 !px-3.5 !py-2 !text-[0.78rem]"
              >
                Get v{FEATURED.version}
              </a>
            </div>

            <div className="updates-cats">
              {FEATURED.groups?.map((g) => (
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
