"use client";

import { useEffect, useId, useState } from "react";
import { getSession, type AuthSession } from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import AuthPanel, { type AuthMode } from "./AuthPanel";
import ProfileStub from "./ProfileStub";

type LoadState = "loading" | "ready";
type Panel = null | "auth" | "profile";

/** NSIS installer on GitHub Release v0.2.5 (electron-updater feed). */
const DESKTOP_DOWNLOAD_URL =
  "https://github.com/Jacob-Rollin/vexis/releases/download/v0.2.5/Vexis-0.2.5-win-x64.exe";

/** Official triad: boot mark on dark hero; light mark on sticky header. */
const MARK_BOOT = "/vexis-mark-purple.png";
const MARK_LIGHT = "/vexis-mark-light.png";

export default function CompanionApp() {
  const [load, setLoad] = useState<LoadState>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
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
    if (!panel) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setPanel(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel]);

  function openAuth(mode: AuthMode) {
    setAuthMode(mode);
    setPanel("auth");
  }

  function onAuthed(next: AuthSession) {
    setSession(next);
    setPanel("profile");
  }

  function onSessionChange(next: AuthSession | null) {
    setSession(next);
    setPanel(next ? "profile" : null);
  }

  const displayName =
    session?.profile?.display_name ||
    session?.profile?.username ||
    session?.user.name ||
    session?.user.email ||
    "Account";

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-[rgba(255,255,255,0.92)] backdrop-blur-md">
        <div className="mx-auto grid h-14 max-w-6xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 md:gap-5 md:px-8">
          <a href="/" className="flex items-center gap-2.5" aria-label="Vexis home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={MARK_LIGHT}
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 object-contain"
            />
            <span
              className="text-[1.05rem] font-bold tracking-tight text-[var(--vx)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Vexis
            </span>
          </a>

          <label className="hidden w-full max-w-md justify-self-center sm:flex">
            <span className="sr-only">Search</span>
            <input
              type="search"
              readOnly
              placeholder="Search for games, people, and more"
              className="w-full rounded-full border border-[var(--line)] bg-[#f3f4f6] px-4 py-2 text-[0.82rem] text-[var(--muted)] outline-none focus:border-[var(--vx)] focus:ring-2 focus:ring-[rgba(184,77,255,0.2)]"
              title="Desktop app search — web companion is download + account"
            />
          </label>

          <div className="flex items-center justify-end gap-2 sm:gap-3">
            <nav
              className="hidden items-center gap-4 text-[0.78rem] font-semibold text-[var(--muted)] md:flex"
              aria-label="Primary"
            >
              <a href="#download" className="hover:text-[var(--text)]">
                Download
              </a>
              <a href="#features" className="hover:text-[var(--text)]">
                Features
              </a>
            </nav>
            <a
              href={DESKTOP_DOWNLOAD_URL}
              className="vx-cta hidden !px-3.5 !py-2 !text-[0.78rem] lg:inline-flex"
            >
              Get app
            </a>
            {load === "ready" && session ? (
              <button
                type="button"
                className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-white py-1 pl-1 pr-3 text-[0.8rem] font-semibold text-[var(--text)] shadow-sm hover:border-[var(--vx)]"
                onClick={() => setPanel("profile")}
                aria-label="Account"
              >
                <span
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--vx-soft)] text-[0.75rem] font-bold text-[var(--vx-deep)]"
                  aria-hidden
                >
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[7rem] truncate">{displayName}</span>
              </button>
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
                  className="vx-cta !px-3.5 !py-2 !text-[0.78rem]"
                  onClick={() => openAuth("sign-up")}
                  disabled={load === "loading"}
                >
                  Sign up
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* One-composition hero — brand, headline, support, CTA, media */}
        <section
          id="download"
          className="relative isolate min-h-[min(78vh,720px)] overflow-hidden"
        >
          <div
            className="hero-media-motion absolute inset-0 -z-10"
            aria-hidden
            style={{
              background: `
                radial-gradient(ellipse at 78% 42%, rgba(126,200,255,0.35) 0%, transparent 32%),
                radial-gradient(circle at 62% 70%, rgba(184,77,255,0.18) 0%, transparent 40%),
                linear-gradient(115deg, #070b14 0%, #101828 38%, #1a2840 100%)
              `,
            }}
          />
          <div
            className="pointer-events-none absolute inset-0 -z-10"
            aria-hidden
            style={{
              background: `
                radial-gradient(1.5px 1.5px at 12% 22%, #fff, transparent),
                radial-gradient(1px 1px at 28% 48%, #cde, transparent),
                radial-gradient(2px 2px at 55% 18%, #fff, transparent),
                radial-gradient(1px 1px at 72% 35%, #9cf, transparent),
                radial-gradient(1.5px 1.5px at 88% 60%, #fff, transparent),
                linear-gradient(90deg, rgba(7,11,20,0.92) 0%, rgba(7,11,20,0.55) 42%, rgba(7,11,20,0.15) 68%, transparent 82%)
              `,
            }}
          />
          <div
            className="pointer-events-none absolute -right-[4%] top-[6%] -z-10 h-[78%] w-[58%] opacity-95"
            aria-hidden
            style={{
              background: `
                radial-gradient(ellipse at 40% 35%, rgba(154,212,255,0.55) 0%, transparent 45%),
                linear-gradient(200deg, transparent 20%, rgba(26,64,104,0.55) 50%, rgba(10,24,40,0.93) 85%),
                linear-gradient(160deg, #2a6090 0%, #102038 60%)
              `,
              clipPath:
                "polygon(8% 100%, 22% 42%, 38% 18%, 52% 8%, 68% 22%, 82% 48%, 95% 100%)",
            }}
          />

          <div className="mx-auto flex min-h-[min(78vh,720px)] max-w-6xl flex-col justify-end px-5 pb-14 pt-24 md:px-8 md:pb-16">
            <div className="max-w-xl text-white">
              <div className="brand-mark-settle mb-5 flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={MARK_BOOT}
                  alt="Vexis"
                  width={48}
                  height={48}
                  className="h-12 w-12 object-contain drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)]"
                />
              </div>
              <h1
                className="animate-fade-up text-[clamp(2rem,5vw,3.15rem)] font-bold leading-[1.05] tracking-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Your library.
                <br />
                Couch-ready.
              </h1>
              <p className="animate-fade-up-delay mt-4 max-w-[36ch] text-[1.02rem] leading-relaxed text-white/85">
                The Vexis companion for Windows — map a pad, play on the big
                screen, and stay online with friends.
              </p>
              <div className="animate-fade-up-late mt-7 flex flex-wrap items-center gap-3">
                <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
                  Download for Windows
                </a>
                <a
                  href="https://github.com/Jacob-Rollin/vexis/releases/tag/v0.2.5"
                  className="inline-flex items-center rounded-[10px] border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/16"
                >
                  Release notes
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Media-led asymmetric features — one job each, no equal card grid */}
        <section id="features" className="border-t border-[var(--line)] bg-[var(--surf)]">
          <div className="mx-auto grid max-w-6xl gap-0 md:grid-cols-[1.15fr_0.85fr]">
            <article className="border-b border-[var(--line)] px-5 py-14 md:border-b-0 md:border-r md:px-8 md:py-16">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--vx-deep)]">
                Controllers
              </p>
              <h2
                className="mt-3 max-w-[18ch] text-[1.65rem] font-bold tracking-tight md:text-[1.85rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Map a pad. Play from the couch.
              </h2>
              <p className="mt-3 max-w-[42ch] text-[0.95rem] leading-relaxed text-[var(--muted)]">
                First-party focus on XInput and dual-stick layouts — remaps that
                feel native on a 10-foot UI, not a desktop settings maze.
              </p>
              <div
                className="mt-8 h-40 overflow-hidden rounded-[14px] md:h-48"
                aria-hidden
                style={{
                  background: `
                    radial-gradient(circle at 30% 40%, rgba(184,77,255,0.18), transparent 45%),
                    linear-gradient(145deg, #1a2030, #0a1018 55%, #121820)
                  `,
                }}
              />
            </article>

            <article className="px-5 py-14 md:px-8 md:py-16">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--vx-deep)]">
                Friends
              </p>
              <h2
                className="mt-3 max-w-[16ch] text-[1.65rem] font-bold tracking-tight md:text-[1.85rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Presence without the noise.
              </h2>
              <p className="mt-3 max-w-[36ch] text-[0.95rem] leading-relaxed text-[var(--muted)]">
                Sign in here to sync your profile across the companion and
                desktop console — status, avatar, and online friends stay light
                and secondary to play.
              </p>
              <div className="mt-8 flex flex-wrap gap-2">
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
                  <button
                    type="button"
                    className="vx-ghost"
                    onClick={() => setPanel("profile")}
                  >
                    Open profile
                  </button>
                )}
              </div>
            </article>
          </div>
        </section>

        <section className="border-t border-[var(--line)] bg-[var(--bg)]">
          <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-14 md:flex-row md:items-center md:justify-between md:px-8 md:py-16">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[var(--vx-deep)]">
                Desktop
              </p>
              <h2
                className="mt-3 text-[1.65rem] font-bold tracking-tight md:text-[1.85rem]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Install Vexis 0.2.5 for Windows
              </h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-[var(--muted)]">
                Grab the NSIS installer from the official GitHub Release. Same
                account works in the browser companion and the desktop app.
                Installed 0.2.x builds can auto-update once this release is live.
              </p>
            </div>
            <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta shrink-0 self-start md:self-center">
              Download Vexis-0.2.5-win-x64.exe
            </a>
          </div>
        </section>
      </main>

      <footer
        id="legal"
        className="border-t border-[var(--line)] bg-[var(--surf)] px-5 py-10 md:px-8"
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MARK_LIGHT} alt="" width={28} height={28} className="h-7 w-7 object-contain" />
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

      {panel && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="presentation"
          onClick={() => setPanel(null)}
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
                {panel === "profile" ? "Your profile" : authMode === "sign-up" ? "Sign up" : "Sign in"}
              </h2>
              <button
                type="button"
                className="vx-ghost !px-2.5 !py-1.5"
                onClick={() => setPanel(null)}
                aria-label="Close"
              >
                Close
              </button>
            </div>
            {panel === "profile" && session ? (
              <ProfileStub session={session} onSessionChange={onSessionChange} />
            ) : (
              <AuthPanel
                key={authMode}
                initialMode={authMode}
                onAuthed={onAuthed}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
