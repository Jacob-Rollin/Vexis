"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  resolveAvatarSrc,
  VexisAvatar,
  VexisFooter,
  VexisLogo,
  type AuthSession,
} from "@retro-gaming/shared";
import { DESKTOP_DOWNLOAD_URL, DESKTOP_VERSION } from "../lib/downloads";
import { DEFAULT_POOL_AVATAR } from "../lib/version";
import AccountPill from "./AccountPill";
import AuthPanel, { type AuthMode } from "./AuthPanel";
import ConvexChromeAuth from "./ConvexChromeAuth";
import { ConvexChromeSessionProvider } from "./ConvexChromeSessionContext";
import ConvexMedalRuntime from "./ConvexMedalRuntime";
import ConvexProfileSearch from "./ConvexProfileSearch";

type NavKey =
  | "home"
  | "updates"
  | "profile"
  | "medals"
  | "multiplayer"
  | "messages"
  | "admin"
  | "setup"
  | "none";

type Props = {
  children: ReactNode;
  /** Active nav highlight. */
  active?: NavKey;
  /**
   * @deprecated Obsidian chrome + white bodies are mandatory sitewide. Ignored.
   */
  tone?: "light" | "console";
  className?: string;
  /** Hide site footer (mobile full-screen message threads). */
  hideFooter?: boolean;
};

type LoadState = "loading" | "ready";

/** Always-visible companion links (guests + signed-in). */
const PUBLIC_PRIMARY_LINKS: { href: string; label: string; key: NavKey }[] = [
  { href: "/setup", label: "Setup Guide", key: "setup" },
  { href: "/updates", label: "Updates", key: "updates" },
];

/** Signed-in only — Multiplayer hub is gated like Medals / Messages. */
const SIGNED_IN_PRIMARY_LINKS: {
  href: string;
  label: string;
  key: NavKey;
}[] = [{ href: "/multiplayer", label: "Multiplayer", key: "multiplayer" }];

/**
 * Shared top nav + optional auth dialog for companion routes.
 * Obsidian navbar/footer sitewide; page bodies stay white/slate (Jacob).
 * Primary links: Multiplayer (signed-in) / Setup Guide / Updates (+ Download when logged out).
 * Medals & VX + Messages (+ Admin for owners) live in the signed-in Profile pill menu.
 * Search sits next to the logo; mobile uses a drawer.
 */
export default function SiteChrome({
  children,
  active = "none",
  className = "",
  hideFooter = false,
}: Props) {
  const router = useRouter();
  const [load, setLoad] = useState<LoadState>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("sign-in");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const dialogTitleId = useId();
  const drawerTitleId = useId();
  const convexSignOutRef = useRef<(() => Promise<void>) | null>(null);

  const onConvexSession = useCallback(
    (next: AuthSession | null, ready: boolean) => {
      setSession(next);
      if (ready) setLoad("ready");
    },
    [],
  );

  useEffect(() => {
    if (!authOpen && !drawerOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAuthOpen(false);
        setDrawerOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [authOpen, drawerOpen]);

  useEffect(() => {
    if (!drawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawerOpen]);

  function openAuth(mode: AuthMode) {
    setDrawerOpen(false);
    // Sign-up always uses full /signup (avatar + First Light medals).
    if (mode === "sign-up") {
      router.push("/signup");
      return;
    }
    setAuthMode(mode);
    setAuthOpen(true);
  }

  function onAuthed(next: AuthSession) {
    setSession(next);
    setAuthOpen(false);
    router.push("/profile");
  }

  async function onDrawerSignOut() {
    setDrawerOpen(false);
    try {
      await convexSignOutRef.current?.();
    } catch {
      /* still clear local session */
    }
    setSession(null);
    router.push("/");
  }

  const primaryLinks = [
    ...(load === "ready" && session ? SIGNED_IN_PRIMARY_LINKS : []),
    ...PUBLIC_PRIMARY_LINKS,
    ...(load === "ready" && !session
      ? ([{ href: DESKTOP_DOWNLOAD_URL, label: "Download", key: "none" as NavKey }] as const)
      : []),
  ];

  const pillNavClass = (key: NavKey) =>
    active === key
      ? "rounded-full bg-white/12 px-3.5 py-1.5 font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-[#B84DFF]"
      : "rounded-full px-3.5 py-1.5 text-slate-400 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-[#B84DFF]";

  const drawerNavClass = (key: NavKey) =>
    `site-nav-link${active === key ? " is-active" : ""}`;

  return (
    <ConvexChromeSessionProvider
      value={{ session, ready: load === "ready" }}
    >
    <div
      className={`site-chrome site-chrome--obsidian flex min-h-screen flex-col ${className}`.trim()}
    >
      <ConvexChromeAuth
        onSession={onConvexSession}
        signOutRef={convexSignOutRef}
      />
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[rgba(9,9,11,0.92)] backdrop-blur-md text-[#F8FAFC]">
        <div className="mx-auto grid h-14 max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-5 lg:grid-cols-[1fr_auto_1fr] md:gap-5 md:px-8">
          <div className="flex min-w-0 items-center gap-2 md:gap-4">
            <button
              type="button"
              className="site-menu-btn is-console md:hidden"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
            >
              <span aria-hidden />
              <span aria-hidden />
              <span aria-hidden />
            </button>
            <Link href="/" className="flex shrink-0 items-center gap-2.5" aria-label="Vexis home">
              <VexisLogo variant="dark" layout="mark" size="sm" />
              <span
                className="text-[1.05rem] font-bold tracking-tight text-[#F8FAFC]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Vexis
              </span>
            </Link>
            {load === "ready" && session ? (
              <div className="hidden min-w-0 max-w-md flex-1 sm:block">
                <ConvexProfileSearch tone="console" />
              </div>
            ) : null}
          </div>

          <nav
            className="hidden items-center rounded-full border border-white/10 bg-white/[0.04] p-1 text-[0.78rem] lg:flex"
            aria-label="Primary"
          >
            {primaryLinks.map((link) =>
              link.href.startsWith("http") ? (
                <a
                  key={link.href}
                  href={link.href}
                  className={pillNavClass(link.key)}
                >
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.href}
                  href={link.href}
                  className={pillNavClass(link.key)}
                >
                  {link.label}
                </Link>
              ),
            )}
          </nav>

          <div className="flex items-center justify-end gap-2 sm:gap-3">
            {load === "ready" && session ? (
              <AccountPill
                session={session}
                onSessionChange={setSession}
                onSignOut={async () => {
                  await convexSignOutRef.current?.();
                }}
                active={active === "profile" || active === "admin"}
                tone="console"
                avatarFallbackSrc={DEFAULT_POOL_AVATAR}
              />
            ) : (
              <>
                <Link
                  href="/login"
                  className="vx-ghost site-chrome-ghost-dark hidden sm:inline-flex"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="vx-cta !px-3.5 !py-2 !text-[0.78rem]"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="site-chrome-body flex-1">{children}</div>

      {load === "ready" && session ? <ConvexMedalRuntime enabled /> : null}

      {hideFooter ? null : (
        <VexisFooter // pragma: allowlist secret
          variant="dark"
          version={DESKTOP_VERSION}
          downloadHref={DESKTOP_DOWNLOAD_URL}
          signedIn={Boolean(session?.user)}
        />
      )}

      {drawerOpen && (
        <div
          className="site-drawer-root fixed inset-0 z-50 md:hidden"
          role="presentation"
        >
          <button
            type="button"
            className="site-drawer-backdrop absolute inset-0"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
          />
          <aside
            className="site-drawer is-console"
            role="dialog"
            aria-modal="true"
            aria-labelledby={drawerTitleId}
          >
            <div className="site-drawer-head">
              <p id={drawerTitleId} className="site-drawer-title">
                Menu
              </p>
              <button
                type="button"
                className="vx-ghost site-chrome-ghost-dark !px-2.5 !py-1.5"
                onClick={() => setDrawerOpen(false)}
              >
                Close
              </button>
            </div>
            {load === "ready" && session ? (
              <ConvexProfileSearch
                tone="console"
                compact
                onNavigate={() => setDrawerOpen(false)}
              />
            ) : null}
            <nav className="site-drawer-nav" aria-label="Mobile">
              {load === "ready" && session
                ? SIGNED_IN_PRIMARY_LINKS.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={drawerNavClass(link.key)}
                      onClick={() => setDrawerOpen(false)}
                    >
                      {link.label}
                    </Link>
                  ))
                : null}
              {PUBLIC_PRIMARY_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={drawerNavClass(link.key)}
                  onClick={() => setDrawerOpen(false)}
                >
                  {link.label}
                </Link>
              ))}
              {load === "ready" && !session ? (
                <a href={DESKTOP_DOWNLOAD_URL}>Download</a>
              ) : null}
              {load === "ready" && session ? (
                <>
                  <Link
                    href={
                      session.profile?.username
                        ? `/profile/${encodeURIComponent(session.profile.username)}`
                        : "/profile"
                    }
                    onClick={() => setDrawerOpen(false)}
                  >
                    Profile
                  </Link>
                  <Link href="/medals" onClick={() => setDrawerOpen(false)}>
                    Medals & VX
                  </Link>
                  <Link href="/messages" onClick={() => setDrawerOpen(false)}>
                    Messages
                  </Link>
                  {session.profile?.is_admin ? (
                    <Link href="/admin" onClick={() => setDrawerOpen(false)}>
                      Admin
                    </Link>
                  ) : null}
                </>
              ) : null}
            </nav>
            {load === "ready" && session ? (
              <div className="site-drawer-auth flex flex-col gap-3">
                <div className="flex items-center gap-3 px-1">
                  <VexisAvatar
                    src={
                      session.profile?.avatar_url
                        ? resolveAvatarSrc(session.profile.avatar_url)
                        : DEFAULT_POOL_AVATAR
                    }
                    size={40}
                    alt=""
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#F8FAFC]">
                      {session.profile?.display_name ||
                        session.profile?.username ||
                        session.user.name ||
                        "Account"}
                    </p>
                    <p className="truncate text-[0.72rem] text-[#94A3B8]">
                      Signed in
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="vx-ghost site-chrome-ghost-dark w-full"
                  onClick={() => void onDrawerSignOut()}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="site-drawer-auth">
                <button
                  type="button"
                  className="vx-ghost site-chrome-ghost-dark w-full"
                  onClick={() => openAuth("sign-in")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className="vx-cta w-full"
                  onClick={() => openAuth("sign-up")}
                >
                  Sign up
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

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
            <div className="relative mb-5">
              <button
                type="button"
                className="vx-ghost absolute right-0 top-0 !px-2.5 !py-1.5"
                onClick={() => setAuthOpen(false)}
                aria-label="Close"
              >
                Close
              </button>
              <div className="flex flex-col items-center text-center">
                <VexisLogo
                  variant="light"
                  layout="mark"
                  size="md"
                  className="mx-auto"
                />
                <h2
                  id={dialogTitleId}
                  className="mt-3 text-xl font-bold tracking-tight"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {authMode === "sign-up" ? "Sign up" : "Sign in"}
                </h2>
              </div>
            </div>
            <AuthPanel key={authMode} initialMode={authMode} onAuthed={onAuthed} />
            <p className="mt-4 text-center text-[0.78rem] text-[var(--muted)]">
              Prefer a full page?{" "}
              <Link
                href={authMode === "sign-up" ? "/signup" : "/login"}
                className="text-[var(--vx)] underline"
                onClick={() => setAuthOpen(false)}
              >
                {authMode === "sign-up" ? "Sign up" : "Sign in"}
              </Link>
            </p>
          </div>
        </div>
      )}
    </div>
    </ConvexChromeSessionProvider>
  );
}

/**
 * Legacy helper — Appwrite session restore removed (hard-cut).
 * Prefer ConvexChromeAuth / useConvexAuth for live session state.
 */
export function useCompanionSession() {
  const [session, setSession] = useState<AuthSession | null>(null);
  return { load: "ready" as LoadState, session, setSession };
}
