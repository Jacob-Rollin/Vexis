"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  MedalBadge,
  medalById,
  getSession,
  VexisLogo,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import {
  DEFAULT_POOL_AVATAR,
  DESKTOP_DOWNLOAD_URL,
  VEXIS_DESKTOP_VERSION,
} from "../lib/version";
import AuthPanel, { type AuthMode } from "./AuthPanel";
import ControllerGraphic from "./landing/ControllerGraphic";
import SquadOnline from "./landing/SquadOnline";
import TvDashboardMock from "./landing/TvDashboardMock";

type LoadState = "loading" | "ready";

const NAV_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#medals", label: "Medals & VX" },
  { href: "#multiplayer", label: "Multiplayer" },
  { href: "/updates", label: "Updates" },
] as const;

/** Landing strip samples — catalog medals with short gamer labels. */
const LANDING_MEDAL_STRIP = [
  { id: "sys_vexis_pioneer", label: "Pioneer" },
  { id: "sys_dual_pads", label: "Couch Co-Op" },
  { id: "sys_controller_nav", label: "Pad Master" },
] as const;

export default function CompanionApp() {
  const router = useRouter();
  const [load, setLoad] = useState<LoadState>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const dialogTitleId = useId();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const clients = getAppwrite();
      if (!clients) {
        if (!cancelled) setLoad("ready");
        return;
      }
      try {
        const s = await getSession(clients);
        if (!cancelled) setSession(s);
      } catch {
        if (!cancelled) setSession(null);
      } finally {
        if (!cancelled) setLoad("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!authOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setAuthOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [authOpen]);

  function openAuth(mode: AuthMode) {
    setAuthMode(mode);
    setAuthOpen(true);
  }

  function onAuthed(next: AuthSession) {
    setSession(next);
    setAuthOpen(false);
    router.push("/profile");
  }

  const displayName =
    session?.profile?.display_name ||
    session?.profile?.username ||
    session?.user.name ||
    session?.user.email ||
    "Account";

  const avatarUrl = session?.profile?.avatar_url || DEFAULT_POOL_AVATAR;
  const vxScore = session?.profile?.vx_score;
  const showVx =
    typeof vxScore === "number" && Number.isFinite(vxScore) && vxScore > 0;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[rgba(248,250,252,0.92)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-5 md:gap-5 md:px-8">
          <a href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Vexis home">
            <VexisLogo variant="light" layout="mark" size="sm" />
            <span
              className="text-[1.05rem] font-bold tracking-tight text-[var(--vx)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Vexis
            </span>
          </a>

          <nav
            className="ml-auto hidden items-center gap-5 text-[0.78rem] font-semibold text-[var(--muted)] lg:flex"
            aria-label="Primary"
          >
            {NAV_LINKS.map((link) =>
              link.href.startsWith("/") ? (
                <Link key={link.href} href={link.href} className="hover:text-[var(--text)]">
                  {link.label}
                </Link>
              ) : (
                <a key={link.href} href={link.href} className="hover:text-[var(--text)]">
                  {link.label}
                </a>
              ),
            )}
          </nav>

          <div className="ml-auto flex items-center justify-end gap-2 sm:gap-3 lg:ml-4">
            <a
              href={DESKTOP_DOWNLOAD_URL}
              className="vx-cta !px-3.5 !py-2 !text-[0.78rem]"
            >
              Get Vexis
            </a>
            {load === "ready" && session ? (
              <Link
                href="/profile"
                className="profile-pill"
                aria-label="Your profile"
              >
                <span className="profile-pill-avatar">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={avatarUrl} alt="" width={28} height={28} />
                  <span className="profile-pill-online" title="Online" />
                </span>
                <span className="profile-pill-name">{displayName}</span>
                {showVx ? (
                  <span className="profile-pill-vx" title="VX score">
                    <span>VX</span> {vxScore}
                  </span>
                ) : null}
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  className="vx-ghost"
                  onClick={() => openAuth("sign-in")}
                  disabled={load === "loading"}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className="vx-ghost hidden !border-[var(--vx)] !text-[var(--vx-deep)] md:inline-flex"
                  onClick={() => openAuth("sign-up")}
                  disabled={load === "loading"}
                >
                  Sign up
                </button>
              </>
            )}
          </div>
        </div>
        <nav
          className="flex gap-4 overflow-x-auto border-t border-[var(--line)] px-5 py-2 text-[0.72rem] font-semibold text-[var(--muted)] lg:hidden"
          aria-label="Sections"
        >
          {NAV_LINKS.map((link) =>
            link.href.startsWith("/") ? (
              <Link
                key={link.href}
                href={link.href}
                className="shrink-0 hover:text-[var(--text)]"
              >
                {link.label}
              </Link>
            ) : (
              <a
                key={link.href}
                href={link.href}
                className="shrink-0 hover:text-[var(--text)]"
              >
                {link.label}
              </a>
            ),
          )}
        </nav>
      </header>

      <main className="flex-1">
        <section className="relative isolate min-h-[min(88vh,820px)] overflow-hidden bg-[var(--medal-obsidian)]">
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

          <div className="mx-auto grid min-h-[min(88vh,820px)] max-w-6xl items-center gap-10 px-5 pb-20 pt-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:gap-8 md:px-8 md:pb-20 md:pt-14">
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
                {!session ? (
                  <>
                    <button
                      type="button"
                      className="vx-cta"
                      onClick={() => openAuth("sign-up")}
                    >
                      Create account
                    </button>
                    <button
                      type="button"
                      className="vx-ghost"
                      onClick={() => openAuth("sign-in")}
                    >
                      Sign in
                    </button>
                  </>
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
          className="scroll-mt-20 border-t border-[var(--line)] bg-[var(--medal-obsidian)] text-white"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-14 md:flex-row md:items-center md:justify-between md:px-8 md:py-16">
            <div className="max-w-xl">
              <p
                className="text-xs font-semibold uppercase tracking-[0.18em] text-[#a5b4fc]"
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
              <p className="mt-3 text-[0.95rem] leading-relaxed text-white/75">
                Unlock Medals, bank VX, and climb Sync Level — indigo chrome
                built for the living room, not a desktop trophy shelf.
              </p>
            </div>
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
          </div>
        </section>

        <section
          id="updates"
          className="scroll-mt-20 border-t border-[var(--line)] bg-[var(--bg)]"
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-14 md:flex-row md:items-center md:justify-between md:px-8 md:py-16">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--vx-deep)]">
                Desktop
              </p>
              <h2
                className="mt-3 text-[1.65rem] font-bold tracking-tight md:text-[1.85rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Get Vexis for Windows
              </h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-[var(--muted)]">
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
                className="text-[0.72rem] text-[var(--muted)]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                Version {VEXIS_DESKTOP_VERSION} • Windows 10/11 (64-bit) • Free
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer
        id="legal"
        className="border-t border-[var(--line)] bg-[var(--surf)] px-5 py-10 md:px-8"
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex items-center gap-2.5">
            <VexisLogo variant="light" layout="mark" size="sm" />
            <span
              className="font-bold tracking-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Vexis
            </span>
          </div>
          <p className="max-w-xl text-[0.75rem] leading-relaxed text-[var(--muted)]">
            Legal: Vexis is a bring-your-own-files platform. Do not upload, link
            to, or distribute copyrighted ROMs, ISOs, or BIOS files. Emulators
            and game dumps must be provided by you on your own machine.
          </p>
        </div>
      </footer>

      {authOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="presentation"
          onClick={() => setAuthOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby={dialogTitleId}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-[16px] border border-[var(--line)] bg-[var(--surf)] p-6 shadow-[var(--shadow)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-5 flex items-start justify-between gap-3">
              <h2
                id={dialogTitleId}
                className="text-xl font-bold tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {authMode === "sign-up" ? "Sign up" : "Sign in"}
              </h2>
              <button
                type="button"
                className="vx-ghost !px-2.5 !py-1.5"
                onClick={() => setAuthOpen(false)}
                aria-label="Close"
              >
                Close
              </button>
            </div>
            <AuthPanel
              key={authMode}
              initialMode={authMode}
              onAuthed={onAuthed}
            />
          </div>
        </div>
      )}
    </div>
  );
}
