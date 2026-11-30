"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getSession,
  VexisLogo,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { DESKTOP_DOWNLOAD_URL } from "../lib/downloads";
import AuthPanel, { type AuthMode } from "./AuthPanel";

type Props = {
  children: ReactNode;
  /** Active nav highlight. */
  active?: "home" | "updates" | "profile" | "none";
  /** Dark console chrome for profile / updates. */
  tone?: "light" | "console";
  className?: string;
};

type LoadState = "loading" | "ready";

/**
 * Shared top nav + optional auth dialog for companion routes.
 * Profile pill navigates to `/profile` (no profile modal).
 */
export default function SiteChrome({
  children,
  active = "none",
  tone = "light",
  className = "",
}: Props) {
  const router = useRouter();
  const [load, setLoad] = useState<LoadState>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const dialogTitleId = useId();
  const consoleTone = tone === "console";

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

  const avatarUrl = session?.profile?.avatar_url;

  const navClass = (key: typeof active) =>
    `site-nav-link${active === key ? " is-active" : ""}`;

  return (
    <div
      className={`site-chrome site-chrome--${tone} flex min-h-screen flex-col ${className}`.trim()}
    >
      <header
        className={`sticky top-0 z-40 border-b backdrop-blur-md ${
          consoleTone
            ? "border-white/10 bg-[rgba(9,9,11,0.92)]"
            : "border-[var(--line)] bg-[rgba(248,250,252,0.92)]"
        }`}
      >
        <div className="mx-auto grid h-14 max-w-6xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-5 md:gap-5 md:px-8">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Vexis home">
            <VexisLogo
              variant={consoleTone ? "dark" : "light"}
              layout="mark"
              size="sm"
            />
            <span
              className={`text-[1.05rem] font-bold tracking-tight ${
                consoleTone ? "text-[#F8FAFC]" : "text-[var(--vx)]"
              }`}
              style={{ fontFamily: "var(--font-display)" }}
            >
              Vexis
            </span>
          </Link>

          <label className="hidden w-full max-w-md justify-self-center sm:flex">
            <span className="sr-only">Search</span>
            <input
              type="search"
              readOnly
              placeholder="Search for games, people, and more"
              className={`w-full rounded-full border px-4 py-2 text-[0.82rem] outline-none ${
                consoleTone
                  ? "border-white/10 bg-[#121216] text-[#94A3B8] focus:border-[#6366F1] focus:ring-2 focus:ring-[rgba(99,102,241,0.25)]"
                  : "border-[var(--line)] bg-[#f3f4f6] text-[var(--muted)] focus:border-[var(--vx)] focus:ring-2 focus:ring-[rgba(99,102,241,0.2)]"
              }`}
              title="Desktop app search — web companion is download + account"
            />
          </label>

          <div className="flex items-center justify-end gap-2 sm:gap-3">
            <nav
              className={`hidden items-center gap-4 text-[0.78rem] font-semibold md:flex ${
                consoleTone ? "text-[#94A3B8]" : "text-[var(--muted)]"
              }`}
              aria-label="Primary"
            >
              <Link href="/#features" className={navClass("none")}>
                Features
              </Link>
              <Link href="/#medals" className={navClass("none")}>
                Medals & VX
              </Link>
              <Link href="/#multiplayer" className={navClass("none")}>
                Multiplayer
              </Link>
              <Link href="/updates" className={navClass("updates")}>
                Updates
              </Link>
            </nav>
            <a
              href={DESKTOP_DOWNLOAD_URL}
              className="vx-cta hidden !px-3.5 !py-2 !text-[0.78rem] lg:inline-flex"
            >
              Get app
            </a>
            {load === "ready" && session ? (
              <Link
                href="/profile"
                className={`inline-flex items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-[0.8rem] font-semibold shadow-sm transition ${
                  consoleTone
                    ? "border-white/15 bg-[#121216] text-[#F8FAFC] hover:border-[#6366F1]"
                    : "border-[var(--line)] bg-white text-[var(--text)] hover:border-[var(--vx)]"
                }${active === "profile" ? " ring-2 ring-[rgba(99,102,241,0.35)]" : ""}`}
                aria-label="Your profile"
              >
                <span
                  className="inline-flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-[var(--vx-soft)] text-[0.75rem] font-bold text-[var(--vx-deep)]"
                  aria-hidden
                >
                  {avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    displayName.slice(0, 1).toUpperCase()
                  )}
                </span>
                <span className="max-w-[7rem] truncate">{displayName}</span>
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

      <div className="flex-1">{children}</div>

      <footer
        className={`border-t px-5 py-10 md:px-8 ${
          consoleTone
            ? "border-white/10 bg-[#09090B]"
            : "border-[var(--line)] bg-[var(--surf)]"
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex items-center gap-2.5">
            <VexisLogo
              variant={consoleTone ? "dark" : "light"}
              layout="mark"
              size="sm"
            />
            <span
              className={`font-bold tracking-tight ${
                consoleTone ? "text-[#F8FAFC]" : ""
              }`}
              style={{ fontFamily: "var(--font-display)" }}
            >
              Vexis
            </span>
          </div>
          <p
            className={`max-w-xl text-[0.75rem] leading-relaxed ${
              consoleTone ? "text-[#64748B]" : "text-[var(--muted)]"
            }`}
          >
            Legal: Vexis is a bring-your-own-files platform. Do not upload, link
            to, or distribute copyrighted ROMs, ISOs, or BIOS files. Emulators
            and game dumps must be provided by you on your own machine.
          </p>
        </div>
      </footer>

      {authOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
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
            <AuthPanel key={authMode} initialMode={authMode} onAuthed={onAuthed} />
          </div>
        </div>
      )}
    </div>
  );
}

/** Hook-friendly session helper for pages that need the signed-in user. */
export function useCompanionSession() {
  const [load, setLoad] = useState<LoadState>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);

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

  return { load, session, setSession };
}
