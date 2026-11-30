"use client";

import { useEffect, useState } from "react";
import { getSession, type AuthSession } from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import AuthPanel from "./AuthPanel";
import ProfileStub from "./ProfileStub";

type LoadState = "loading" | "ready";

/** NSIS installer on the latest GitHub Release (electron-updater feed). */
const DESKTOP_DOWNLOAD_URL =
  "https://github.com/Jacob-Rollin/vexis/releases/latest/download/Vexis-0.1.0-win-x64.exe";

export default function CompanionApp() {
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
    <main className="console-shell relative flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-white/5 px-6 py-4 md:px-10">
        <span className="console-brand text-lg tracking-wide">Vexis</span>
        <div className="flex items-center gap-4">
          <a
            href={DESKTOP_DOWNLOAD_URL}
            className="font-mono text-xs uppercase tracking-[0.2em] text-console-accent underline-offset-4 hover:underline"
          >
            Download Windows
          </a>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-console-dim">
            companion · phase 2
          </span>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-12 md:px-10">
        {load === "loading" ? (
          <p className="font-mono text-sm text-console-muted">Loading session…</p>
        ) : session ? (
          <ProfileStub session={session} onSessionChange={setSession} />
        ) : (
          <>
            <p className="mb-3 font-mono text-xs uppercase tracking-[0.28em] text-console-accent">
              Sign in
            </p>
            <h1 className="console-brand mb-8 text-4xl md:text-5xl">Vexis</h1>
            <AuthPanel onAuthed={setSession} />
            <p className="mt-8 font-mono text-sm text-console-muted">
              Prefer the desktop console?{" "}
              <a
                href={DESKTOP_DOWNLOAD_URL}
                className="text-console-accent underline-offset-4 hover:underline"
              >
                Download Vexis for Windows
              </a>
              .
            </p>
          </>
        )}
      </div>

      <footer id="legal" className="border-t border-white/5 px-6 py-8 md:px-10">
        <p className="console-legal-stub">
          Legal: Vexis is a bring-your-own-files platform. Do not upload, link to,
          or distribute copyrighted ROMs, ISOs, or BIOS files. Emulators and game
          dumps must be provided by you on your own machine.
        </p>
      </footer>
    </main>
  );
}
