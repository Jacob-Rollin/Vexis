import { useEffect, useState } from "react";
import { getSession, type AuthSession } from "@retro-gaming/shared";
import AuthScreen from "./AuthScreen";
import ConsoleShell from "./ConsoleShell";
import UpdatePrompt from "./UpdatePrompt";
import { getAppwrite } from "./lib/appwrite";

type LoadState = "loading" | "ready";

export default function App() {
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

  return (
    <main className="console-shell flex h-full flex-col">
      {load === "loading" ? (
        <div className="flex flex-1 items-center justify-center px-8">
          <p className="font-mono text-sm text-console-muted">Loading session…</p>
        </div>
      ) : session ? (
        <ConsoleShell session={session} onSessionChange={setSession} />
      ) : (
        <>
          <AuthScreen onAuthed={setSession} />
          <footer className="border-t border-white/5 px-8 py-5">
            <p className="console-legal-stub">
              Bring-your-own files only. This launcher never bundles, downloads, or
              links to ROMs, ISOs, or BIOS files.
            </p>
          </footer>
        </>
      )}
      <UpdatePrompt />
    </main>
  );
}
