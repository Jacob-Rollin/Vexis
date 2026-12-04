"use client";

import Link from "next/link";
import { useConvexAuth } from "convex/react";
import {
  MedalBadge,
  medalById,
  VexisLogo,
} from "@retro-gaming/shared";
import {
  DESKTOP_DOWNLOAD_URL,
  VEXIS_DESKTOP_VERSION,
} from "../lib/version";
import ControllerGraphic from "./landing/ControllerGraphic";
import SquadOnline from "./landing/SquadOnline";
import TvDashboardMock from "./landing/TvDashboardMock";
import SiteChrome from "./SiteChrome";

/** Landing strip samples — catalog medals with short gamer labels. */
const LANDING_MEDAL_STRIP = [
  { id: "sys_vexis_pioneer", label: "Pioneer" },
  { id: "sys_dual_pads", label: "Couch Co-Op" },
  { id: "sys_controller_nav", label: "Pad Master" },
] as const;

export default function CompanionApp() {
  const { isAuthenticated } = useConvexAuth();

  return (
    <SiteChrome active="home">
      <main>
        <section className="relative isolate overflow-hidden bg-[var(--medal-obsidian)]">
          <div
            className="hero-media-motion absolute inset-0 -z-10"
            aria-hidden
            style={{
              background: `
                radial-gradient(ellipse at 72% 40%, rgba(99,102,241,0.28) 0%, transparent 42%),
                radial-gradient(circle at 18% 78%, rgba(99,102,241,0.12) 0%, transparent 38%),
                linear-gradient(125deg, #09090b 0%, #0c0c10 45%, #121216 100%)
              `,
            }}
          />

          <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-12 pb-16 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-8 md:px-8 lg:pt-16 lg:pb-20">
            <div className="relative z-10 max-w-xl text-white">
              <div className="brand-mark-settle mb-5 flex items-center gap-3">
                <VexisLogo
                  variant="dark"
                  layout="mark"
                  size="md"
                  className="drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
                />
                <span
                  className="hero-eyebrow"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  VEXIS OS FOR WINDOWS • v{VEXIS_DESKTOP_VERSION}
                </span>
              </div>
              <h1
                className="animate-fade-up text-[clamp(2.05rem,4.6vw,3.25rem)] font-bold leading-[1.08] tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Every classic console.
                <br />
                One living-room OS.
              </h1>
              <p className="animate-fade-up-delay mt-4 max-w-[38ch] text-[1.02rem] leading-relaxed text-white/85">
                Pick up a controller, browse your library from the couch, drop
                into co-op with friends, and chase VX Medals — all in one sleek
                console shell for Windows.
              </p>
              <div className="animate-fade-up-late mt-7 flex flex-wrap items-center gap-3">
                <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
                  Get Vexis
                </a>
                <Link
                  href="/updates"
                  className="inline-flex items-center rounded-[10px] border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/16"
                >
                  Release notes
                </Link>
              </div>
            </div>

            <div className="animate-fade-up-late relative mt-4 min-h-[240px] md:mt-0 md:min-h-[280px]">
              <TvDashboardMock />
            </div>
          </div>
        </section>

        <section id="features" className="border-t border-[var(--line)] bg-[var(--surf)]">
          <div className="mx-auto grid max-w-6xl gap-0 md:grid-cols-2">
            <article className="border-b border-[var(--line)] px-5 py-14 md:border-b-0 md:border-r md:px-8 md:py-16">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--vx-deep)]">
                Controllers
              </p>
              <h2
                className="mt-3 text-[1.65rem] font-bold tracking-tight md:text-[1.85rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Plug in. Play from the couch.
              </h2>
              <p className="mt-3 max-w-[42ch] text-[0.95rem] leading-relaxed text-[var(--muted)]">
                Xbox and PlayStation pads feel native — remap once, then navigate
                tiles, launch games, and hit Guide without leaving the living
                room.
              </p>
              <ControllerGraphic />
            </article>

            <article
              id="multiplayer"
              className="scroll-mt-20 px-5 py-14 md:px-8 md:py-16"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--vx-deep)]">
                Friends
              </p>
              <h2
                className="mt-3 text-[1.65rem] font-bold tracking-tight md:text-[1.85rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Your squad, always on screen.
              </h2>
              <p className="mt-3 max-w-[36ch] text-[0.95rem] leading-relaxed text-[var(--muted)]">
                See who&apos;s online, jump into co-op, and keep VX medals in
                view — presence that stays secondary to play.
              </p>
              <div className="mt-8">
                <SquadOnline />
              </div>
              <div className="mt-6 flex flex-wrap gap-2">
                <Link href="/multiplayer" className="vx-cta">
                  Multiplayer hub
                </Link>
                {!isAuthenticated ? (
                  <Link href="/signup" className="vx-ghost">
                    Create account
                  </Link>
                ) : (
                  <Link href="/profile" className="vx-ghost">
                    Open profile
                  </Link>
                )}
              </div>
            </article>
          </div>
        </section>

        <section
          id="medals"
          className="scroll-mt-20 border-t border-[var(--line)] bg-[var(--bg)]"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-14 md:flex-row md:items-center md:justify-between md:px-8 md:py-16">
            <div className="max-w-xl">
              <p
                className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--vx-deep)]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                Medals &amp; VX
              </p>
              <h2
                className="mt-3 text-[1.65rem] font-bold tracking-tight md:text-[1.85rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Progress that feels like a console.
              </h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-[var(--muted)]">
                Unlock Medals, bank VX, and climb Sync Level — indigo chrome
                built for the living room, not a desktop trophy shelf.
              </p>
            </div>
            <div className="flex flex-col items-start gap-4 md:items-end">
              <div className="flex flex-wrap gap-2.5" aria-label="Sample Medals">
                {LANDING_MEDAL_STRIP.map((item) => {
                  const medal = medalById(item.id);
                  if (!medal) return null;
                  return (
                    <span key={medal.id} className="medal-chip">
                      <MedalBadge
                        medalId={medal.id}
                        iconName={medal.icon_name}
                        tier={medal.tier}
                        size={14}
                        className="medal-chip-badge"
                      />
                      <span className="medal-chip-label">{item.label}</span>
                      <span className="medal-chip-vx">+{medal.vx_value} VX</span>
                    </span>
                  );
                })}
              </div>
              {isAuthenticated ? (
                <Link href="/medals" className="vx-cta">
                  Open Medals hub
                </Link>
              ) : (
                <Link href="/signup" className="vx-cta">
                  Create account
                </Link>
              )}
            </div>
          </div>
        </section>

        <section
          id="updates"
          className="scroll-mt-20 border-t border-white/10 bg-[#09090B] text-white"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-14 md:flex-row md:items-center md:justify-between md:px-8 md:py-16">
            <div className="max-w-xl">
              <p
                className="text-xs font-semibold uppercase tracking-[0.18em] text-[#a5b4fc]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                Desktop
              </p>
              <h2
                className="mt-3 text-[1.65rem] font-bold tracking-tight md:text-[1.85rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Get Vexis for Windows
              </h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-white/75">
                Built for Windows 10 and 11. One free install puts the living-room
                OS on your PC — friends, Medals, and VX sync with your web
                profile, and new builds drop over the air so you stay current
                without hunting installers.
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-2 md:items-end">
              <a
                id="download"
                href={DESKTOP_DOWNLOAD_URL}
                className="vx-cta scroll-mt-24"
              >
                Download for Windows
              </a>
              <p
                className="text-[0.72rem] text-white/55"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                Version {VEXIS_DESKTOP_VERSION} • Windows 10/11 (64-bit) • Free
              </p>
            </div>
          </div>
        </section>
      </main>
    </SiteChrome>
  );
}
