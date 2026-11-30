import { useCallback, useEffect, useState } from "react";
import { getSession, VexisLogo, type AuthSession } from "@retro-gaming/shared";
import AuthScreen from "./AuthScreen";
import ConsoleShell from "./ConsoleShell";
import UpdatePrompt from "./UpdatePrompt";
import ProfilePickerScreen from "./screens/ProfilePickerScreen";
import BootSplash from "./components/BootSplash";
import { getAppwrite } from "./lib/appwrite";
import { VEXIS_BRAND_BASE } from "./lib/assets";
import { getSavedAvatarId } from "./lib/avatars";
import {
  saveLocalProfile,
  touchLocalProfile,
  type LocalProfile,
} from "./lib/localProfiles";

type LoadState = "loading" | "ready";

type AuthView = {
  mode: "sign-in" | "sign-up";
  email?: string;
};

function rememberFromSession(session: AuthSession): void {
  const display =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email ||
    "Player";
  saveLocalProfile({
    userId: session.user.$id,
    displayName: display,
    username: session.profile?.username || "",
    email: session.user.email || "",
    avatarUrl: session.profile?.avatar_url || null,
    avatarPoolId: getSavedAvatarId(),
  });
}

export default function App() {
  const [load, setLoad] = useState<LoadState>("loading");
  const [session, setSession] = useState<AuthSession | null>(null);
  /** Xbox-style: stay on picker until a profile is chosen. */
  const [consoleActive, setConsoleActive] = useState(false);
  const [authView, setAuthView] = useState<AuthView | null>(null);
  const [bootDone, setBootDone] = useState(false);
  const [muteBoot, setMuteBoot] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void window.retroConsole?.settings?.get().then((s) => {
      if (!cancelled && s) setMuteBoot(Boolean(s.muteBootSound));
    });
    return () => {
      cancelled = true;
    };
  }, []);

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
        if (!cancelled) {
          setSession(s);
          rememberFromSession(s);
        }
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

  const onBootComplete = useCallback(() => {
    setBootDone(true);
  }, []);

  function enterConsole(next: AuthSession) {
    rememberFromSession(next);
    setSession(next);
    setAuthView(null);
    setConsoleActive(true);
  }

  function handleSessionChange(next: AuthSession | null) {
    if (!next) {
      setSession(null);
      setConsoleActive(false);
      setAuthView(null);
      return;
    }
    rememberFromSession(next);
    setSession(next);
  }

  function onSelectProfile(profile: LocalProfile) {
    if (session?.user.$id === profile.userId) {
      touchLocalProfile(profile.userId);
      setConsoleActive(true);
      return;
    }
    setAuthView({ mode: "sign-in", email: profile.email });
  }

  function onSignInExisting(profile: LocalProfile) {
    setAuthView({ mode: "sign-in", email: profile.email });
  }

  if (!bootDone) {
    return (
      <main className="console-shell flex h-full flex-col">
        <BootSplash muted={muteBoot} onComplete={onBootComplete} />
        <UpdatePrompt />
      </main>
    );
  }

  return (
    <main className="console-shell flex h-full flex-col">
      {load === "loading" ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-6 px-8 bg-[#09090b]">
          <VexisLogo
            variant="dark"
            layout="full"
            size="hero"
            basePath={VEXIS_BRAND_BASE}
          />
          <p className="font-mono text-sm text-console-muted">
            Loading session…
          </p>
        </div>
      ) : consoleActive && session ? (
        <ConsoleShell session={session} onSessionChange={handleSessionChange} />
      ) : authView ? (
        <AuthScreen
          key={`${authView.mode}-${authView.email || ""}`}
          initialMode={authView.mode}
          initialEmail={authView.email || ""}
          onAuthed={enterConsole}
          onBack={() => setAuthView(null)}
        />
      ) : (
        <ProfilePickerScreen
          session={session}
          onSelectProfile={onSelectProfile}
          onAddNew={() => setAuthView({ mode: "sign-up" })}
          onSignInExisting={onSignInExisting}
        />
      )}
      <UpdatePrompt />
    </main>
  );
}
