import { useCallback, useEffect, useRef, useState } from "react";
import {
  ensureProgressLoaded,
  getSession,
  installUiAudioUnlock,
  isConvexConfigured,
  setUiSfxMuted,
  setUiVolume,
  VexisLogo,
  type AuthSession,
} from "@retro-gaming/shared";
import AuthScreen from "./AuthScreen";
import ConvexAuthScreen from "./ConvexAuthScreen";
import ConsoleShell from "./ConsoleShell";
import UpdatePrompt from "./UpdatePrompt";
import ProfilePickerScreen from "./screens/ProfilePickerScreen";
import BootSplash from "./components/BootSplash";
import ShellErrorBoundary from "./components/ShellErrorBoundary";
import ConvexSessionBootstrap from "./ConvexSessionBootstrap";
import { getAppwrite } from "./lib/appwrite";
import { VEXIS_BRAND_BASE as BRAND_BASE } from "./lib/assets"; // pragma: allowlist secret
import { getSavedAvatarId, syncLocalPoolFromAvatarUrl } from "./lib/avatars";
import { preloadBootSfx } from "./lib/bootSfx";
import ConvexSignOutCapture from "./lib/ConvexSignOutCapture";
import {
  pruneLegacyAppwriteProfiles,
  saveLocalProfile,
  touchLocalProfile,
  type LocalProfile,
} from "./lib/localProfiles";

type LoadState = "loading" | "ready";

type AuthView = {
  mode: "sign-in" | "sign-up";
  email?: string;
  username?: string;
};

function rememberFromSession(session: AuthSession): void {
  const display =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email ||
    "Player";
  const poolId =
    syncLocalPoolFromAvatarUrl(session.profile?.avatar_url) ??
    getSavedAvatarId();
  saveLocalProfile({
    userId: session.user.$id,
    displayName: display,
    username: session.profile?.username || "",
    email: session.user.email || "",
    avatarUrl: session.profile?.avatar_url || null,
    avatarFrame: session.profile?.avatar_frame || null,
    avatarPoolId: poolId,
    backend: "convex",
  });
}

/**
 * Cold desktop session: CRT boot splash always plays first (before Who's Playing /
 * shell). Mute only silences Sound A; reduced-motion shortens settle — neither skips.
 */
export default function App() {
  const [load, setLoad] = useState<LoadState>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  /** Xbox-style: stay on picker until a profile is chosen. */
  const [consoleActive, setConsoleActive] = useState(false);
  const [authView, setAuthView] = useState<AuthView | null>(null);
  /** Restore Who's Playing focus after B from auth (e.g. stay on Add new). */
  const [pickerFocusId, setPickerFocusId] = useState<string | null>(null);
  const [bootDone, setBootDone] = useState(false);
  /**
   * Defer ConvexSessionBootstrap until after Who's Playing first paint.
   * Mounting getMyProfile under the picker still forced a warm-chip remount
   * via requestIdleCallback({ timeout: 400 }) mid-settle on 0.2.123–124.
   */
  const [sessionBootstrapAllowed, setSessionBootstrapAllowed] =
    useState(false);
  /** null until settings resolve so Sound A respects mute from first play. */
  const [muteBoot, setMuteBoot] = useState<boolean | null>(null);
  const convexSignOutRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    // Unlock shared Web Audio graph early (boot + UI SFX + ambient).
    installUiAudioUnlock();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const s = await window.retroConsole?.settings?.get();
        if (!cancelled) setMuteBoot(Boolean(s?.muteBootSound));
      } catch {
        if (!cancelled) setMuteBoot(false);
      }
    })();
    // Browser/dev without preload: don't block boot forever
    const fallback = window.setTimeout(() => {
      if (!cancelled) setMuteBoot((m) => (m === null ? false : m));
    }, 400);
    return () => {
      cancelled = true;
      window.clearTimeout(fallback);
    };
  }, []);

  // Prefetch PNG + WAV during mute-gate (#09090b) so first CRT frame is clean.
  useEffect(() => {
    if (muteBoot === null) {
      void preloadBootSfx();
      try {
        const img = new Image();
        img.src = `${BRAND_BASE}/vexis-dark-full.png`; // pragma: allowlist secret
      } catch {
        // ignore
      }
    }
  }, [muteBoot]);

  useEffect(() => {
    let cancelled = false;
    // Apply Audio mute + volume before profile picker / shell pad SFX fire.
    void window.retroConsole?.settings?.get().then((s) => {
      if (cancelled) return;
      setUiSfxMuted(Boolean(s?.muteBootSound));
      if (typeof s?.uiVolume === "number") setUiVolume(s.uiVolume);
    });
    // Convex session restore runs in ConvexSessionBootstrap (Auth cookie / local).
    if (isConvexConfigured()) {
      // Discard Appwrite-era Who's Playing chips so they are not selectable.
      pruneLegacyAppwriteProfiles();
      if (!cancelled) setLoad("ready");
      return () => {
        cancelled = true;
      };
    }
    (async () => {
      const clients = getAppwrite();
      if (!clients) {
        if (!cancelled) setLoad("ready");
        return;
      }
      try {
        const s = await getSession(clients);
        if (!cancelled) {
          setSession(s);
          rememberFromSession(s);
          void window.retroConsole?.session?.setVexisUser?.(s.user.$id);
          // One shared profile + medals_catalog + user_medals load per boot.
          void ensureProgressLoaded(clients, s.user.$id);
        }
      } catch {
        if (!cancelled) {
          setSession(null);
          void window.retroConsole?.session?.setVexisUser?.(null);
        }
      } finally {
        if (!cancelled) setLoad("ready");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep main-process save/state dirs scoped to the signed-in Vexis user.
  useEffect(() => {
    void window.retroConsole?.session?.setVexisUser?.(
      session?.user.$id ?? null,
    );
  }, [session?.user.$id]);

  const onBootComplete = useCallback(() => {
    setBootDone(true);
  }, []);

  // Bridge main→renderer focus reclaim for Who's Playing / auth (ConsoleShell
  // is not mounted yet). Soft claim after boot so pad works without a click.
  useEffect(() => {
    const off = window.retroConsole?.shell?.onFocusRestored?.(() => {
      window.dispatchEvent(new Event("vexis:shell-focus-restored")); // pragma: allowlist secret
    });
    return () => {
      off?.();
    };
  }, []);

  // One soft claim after Who's Playing settle — 0.2.123 double-rAF + 180ms
  // trail still stacked with main's boot 80ms retry (up to 4 FG wakes) while
  // atmosphere/topo paint + Convex idle remount raced → intermittent NR.
  useEffect(() => {
    if (!bootDone) return;
    let cancelled = false;
    const trail = window.setTimeout(() => {
      if (cancelled) return;
      void window.retroConsole?.shell?.claimFocus?.();
    }, 520);
    return () => {
      cancelled = true;
      window.clearTimeout(trail);
    };
  }, [bootDone]);

  // Allow Convex bootstrap only after picker/local chips have a quiet window.
  useEffect(() => {
    if (!bootDone) {
      setSessionBootstrapAllowed(false);
      return;
    }
    let cancelled = false;
    let idleHandle: number | undefined;
    let timeoutHandle: number | undefined;
    const enable = () => {
      if (!cancelled) setSessionBootstrapAllowed(true);
    };
    const w = window as Window & {
      requestIdleCallback?: (
        cb: () => void,
        opts?: { timeout: number },
      ) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    // Prefer true idle; hard cap at 1.2s so warm session still appears.
    if (typeof w.requestIdleCallback === "function") {
      idleHandle = w.requestIdleCallback(enable, { timeout: 1_200 });
    } else {
      timeoutHandle = window.setTimeout(enable, 700);
    }
    return () => {
      cancelled = true;
      if (idleHandle !== undefined) w.cancelIdleCallback?.(idleHandle);
      if (timeoutHandle !== undefined) window.clearTimeout(timeoutHandle);
    };
  }, [bootDone]);

  function enterConsole(next: AuthSession) {
    rememberFromSession(next);
    setSession(next);
    void window.retroConsole?.session?.setVexisUser?.(next.user.$id);
    setAuthView(null);
    setPickerFocusId(null);
    setConsoleActive(true);
  }

  function handleSessionChange(next: AuthSession | null) {
    if (!next) {
      setSession(null);
      void window.retroConsole?.session?.setVexisUser?.(null);
      setConsoleActive(false);
      setAuthView(null);
      setPickerFocusId(null);
      return;
    }
    rememberFromSession(next);
    setSession(next);
    void window.retroConsole?.session?.setVexisUser?.(next.user.$id);
  }

  /** Soft switch — Who's Playing without deleting the Appwrite session. */
  function handleSwitchProfile() {
    setAuthView(null);
    setPickerFocusId(null);
    setConsoleActive(false);
  }

  function onSelectProfile(profile: LocalProfile) {
    // Warm session: enter shell only after an explicit tile pick on Who's Playing.
    if (session?.user.$id === profile.userId) {
      touchLocalProfile(profile.userId);
      setPickerFocusId(null);
      setConsoleActive(true);
      return;
    }
    setPickerFocusId(`picker-profile-${profile.userId}`);
    setAuthView({
      mode: "sign-in",
      email: profile.email,
      username: profile.username || "",
    });
  }

  function onSignInExisting(profile: LocalProfile) {
    setPickerFocusId(`picker-profile-${profile.userId}`);
    setAuthView({
      mode: "sign-in",
      email: profile.email,
      username: profile.username || "",
    });
  }

  function openAddNewAccount() {
    setPickerFocusId("picker-add");
    // Add new opens auth with Sign in active; user can switch to Sign up.
    setAuthView({ mode: "sign-in" });
  }

  const onConvexSessionReady = useCallback((s: AuthSession | null) => {
    setSession(s);
    if (s) rememberFromSession(s);
  }, []);

  /** Options → Delete profile: clear warm Convex cookie so the chip cannot return. */
  const onProfileRemoved = useCallback(
    (profile: LocalProfile) => {
      if (session?.user.$id !== profile.userId) return;
      void convexSignOutRef.current?.().catch(() => {
        // Best-effort — local chip already removed.
      });
      setSession(null);
      void window.retroConsole?.session?.setVexisUser?.(null); // pragma: allowlist secret
      setConsoleActive(false);
      setAuthView(null);
      setPickerFocusId(null);
    },
    [session?.user.$id],
  );

  const convexOn = isConvexConfigured();

  // UpdatePrompt must mount once across boot → Who's Playing → shell.
  // Prior dual mounts (boot branch + ready branch) remounted the prompt and
  // dropped phase after `updater:available` already fired — UI flashed away.
  // Keep a single <main> too so shell.inert from the modal survives the swap.
  return (
    <>
      <main className="console-shell flex h-full flex-col">
        {!bootDone ? (
          muteBoot === null ? (
            <div className="flex flex-1 bg-[#09090b]" aria-hidden />
          ) : (
            <BootSplash muted={muteBoot} onComplete={onBootComplete} />
          )
        ) : (
          <>
            {/*
              ConvexSessionBootstrap must sit inside ShellErrorBoundary —
              useQuery / auth throws used to escape past the boundary (sibling)
              and unmount UpdatePrompt. Keep UpdatePrompt as a sibling of <main>.
            */}
            <ShellErrorBoundary>
              {convexOn ? (
                <>
                  {sessionBootstrapAllowed ? (
                    <ConvexSessionBootstrap onReady={onConvexSessionReady} />
                  ) : null}
                  <ConvexSignOutCapture signOutRef={convexSignOutRef} />
                </>
              ) : null}
              {load === "loading" ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-6 px-8 bg-[#09090b]">
                  <VexisLogo // pragma: allowlist secret
                    variant="dark"
                    layout="full"
                    size="hero"
                    basePath={BRAND_BASE}
                  />
                  <p className="font-mono text-sm text-console-muted">
                    Loading session…
                  </p>
                </div>
              ) : consoleActive && session ? (
                <ConsoleShell
                  key={session.user.$id}
                  session={session}
                  onSessionChange={handleSessionChange}
                  onSwitchProfile={handleSwitchProfile}
                />
              ) : authView ? (
                convexOn ? (
                  <ConvexAuthScreen
                    key={`${authView.mode}-${authView.username || ""}`}
                    initialMode={authView.mode}
                    initialUsername={authView.username || ""}
                    onAuthed={enterConsole}
                    onBack={() => setAuthView(null)}
                  />
                ) : (
                  <AuthScreen
                    key={`${authView.mode}-${authView.email || ""}`}
                    initialMode={authView.mode}
                    initialEmail={authView.email || ""}
                    onAuthed={enterConsole}
                    onBack={() => setAuthView(null)}
                  />
                )
              ) : (
                <ProfilePickerScreen
                  session={session}
                  onSelectProfile={onSelectProfile}
                  onAddNew={openAddNewAccount}
                  onSignInExisting={onSignInExisting}
                  onProfileRemoved={onProfileRemoved}
                  initialFocusId={pickerFocusId}
                />
              )}
            </ShellErrorBoundary>
          </>
        )}
      </main>
      <UpdatePrompt />
    </>
  );
}
