import { useEffect, useState } from "react";
import type { AuthSession } from "@retro-gaming/shared";
import { uploadAvatar } from "@retro-gaming/shared";
import AvatarPicker from "../components/AvatarPicker";
import {
  avatarFileFromPool,
  getSavedAvatarId,
  saveAvatarId,
  type AvatarOption,
} from "../lib/avatars";
import { getAppwrite } from "../lib/appwrite";

type DesktopSettings = {
  fullscreenOnLaunch: boolean;
  zoomFactor: number;
  emulatorPath: string;
  emulatorArgs: string;
  libraryFolders: string[];
  setupComplete: boolean;
};

type DetectedEmulator = {
  path: string;
  label: string;
  exists: boolean;
};

type Step = "welcome" | "emulator" | "cores" | "library" | "avatar" | "done";

type Props = {
  open: boolean;
  session: AuthSession;
  onSessionChange: (session: AuthSession) => void;
  onComplete: (settings: DesktopSettings) => void;
  onLibraryChange: () => void;
  onMedalUnlock?: (medalId: string) => void;
};

const STEPS: Step[] = [
  "welcome",
  "emulator",
  "cores",
  "library",
  "avatar",
  "done",
];

export default function SetupWizard({
  open,
  session,
  onSessionChange,
  onMedalUnlock,
  onComplete,
  onLibraryChange,
}: Props) {
  const [step, setStep] = useState<Step>("welcome");
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [detected, setDetected] = useState<DetectedEmulator[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [romCount, setRomCount] = useState(0);
  const [poolId, setPoolId] = useState<string | null>(getSavedAvatarId());

  useEffect(() => {
    if (!open) return;
    setStep("welcome");
    setNotice(null);
    setError(null);
    void window.retroConsole?.settings?.get().then(setSettings);
    void window.retroConsole?.emulator?.detect().then(setDetected);
  }, [open]);

  if (!open) return null;

  const stepIndex = STEPS.indexOf(step);

  async function patch(partial: Partial<DesktopSettings>) {
    const next = await window.retroConsole?.settings?.set(partial);
    if (next) setSettings(next);
    return next;
  }

  async function useDetected(path: string) {
    setBusy(true);
    setError(null);
    try {
      const next = await patch({ emulatorPath: path, emulatorArgs: '"{rom}"' });
      if (next) {
        setNotice(`Using ${path}`);
        setStep("cores");
        onMedalUnlock?.("sys_emulator_path");
      }
    } finally {
      setBusy(false);
    }
  }

  async function browseEmulator() {
    setBusy(true);
    setError(null);
    try {
      const result = await window.retroConsole?.dialog?.pickEmulator();
      if (result && !result.cancelled) {
        setSettings(result.settings);
        setNotice(`Emulator set: ${result.emulatorPath}`);
        setStep("cores");
        onMedalUnlock?.("sys_emulator_path");
      }
    } finally {
      setBusy(false);
    }
  }

  async function openRetroArchDownload() {
    await window.retroConsole?.shell?.openRetroArchDownload();
    setNotice("Opened RetroArch download page in your browser.");
  }

  async function pickRomFolder() {
    setBusy(true);
    setError(null);
    try {
      const result = await window.retroConsole?.library?.pickFolder();
      if (result && !result.cancelled) {
        setRomCount(result.added);
        setNotice(`Added ${result.added} titles from ${result.folder}`);
        onLibraryChange();
        const next = await window.retroConsole?.settings?.get();
        if (next) setSettings(next);
        setStep("avatar");
      }
    } finally {
      setBusy(false);
    }
  }

  async function selectAvatar(avatar: AvatarOption) {
    setBusy(true);
    setError(null);
    try {
      saveAvatarId(avatar.id);
      setPoolId(avatar.id);
      const clients = getAppwrite();
      if (clients && session.profile) {
        const file = await avatarFileFromPool(avatar);
        const next = await uploadAvatar(clients, session.profile.id, file);
        onSessionChange({ user: session.user, profile: next });
        setNotice(`Avatar saved: ${avatar.name}`);
        onMedalUnlock?.("sys_set_avatar");
      } else {
        setNotice(`Avatar saved locally: ${avatar.name}`);
        onMedalUnlock?.("sys_set_avatar");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save avatar.");
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      const next = await patch({ setupComplete: true });
      if (next) {
        setStep("done");
        onComplete(next);
      }
    } finally {
      setBusy(false);
    }
  }

  const canFinish = Boolean(settings?.emulatorPath?.trim());

  return (
    <div className="setup-overlay" role="presentation">
      <div
        className="setup-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
      >
        <header className="setup-header">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-console-muted">
              First-run setup · {stepIndex + 1}/{STEPS.length}
            </p>
            <h1 id="setup-title" className="font-display text-2xl font-semibold">
              Get Vexis ready to play
            </h1>
          </div>
          <div className="setup-progress" aria-hidden>
            {STEPS.map((s, i) => (
              <span
                key={s}
                className={`setup-dot ${i <= stepIndex ? "is-on" : ""}`}
              />
            ))}
          </div>
        </header>

        <div className="setup-body">
          {step === "welcome" && (
            <section className="setup-step">
              <p className="text-console-muted">
                Vexis is a console-style launcher. It never ships ROMs or BIOS —
                you point it at RetroArch (or another emulator) and a folder of
                files you already own.
              </p>
              <ul className="setup-list mt-4">
                <li>Find or install RetroArch</li>
                <li>Scan a ROM folder</li>
                <li>Optional: pick an avatar</li>
              </ul>
              <button
                type="button"
                className="console-cta mt-6"
                onClick={() => setStep("emulator")}
              >
                Continue
              </button>
            </section>
          )}

          {step === "emulator" && (
            <section className="setup-step">
              <h2>Emulator</h2>
              <p className="mb-4 text-sm text-console-muted">
                Browse to <code className="setup-code">retroarch.exe</code> or
                pick a detected install. Download RetroArch from the official
                site if you do not have it yet — Vexis does not bundle it.
              </p>

              {detected.length > 0 ? (
                <div className="setup-detect-list">
                  <p className="mb-2 font-mono text-xs uppercase tracking-[0.16em] text-console-brand-bright">
                    Detected
                  </p>
                  {detected.map((d) => (
                    <button
                      key={d.path}
                      type="button"
                      className="setup-detect-item"
                      disabled={busy}
                      onClick={() => void useDetected(d.path)}
                    >
                      <span>{d.label}</span>
                      <span className="setup-detect-path">{d.path}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mb-3 text-sm text-console-dim">
                  No RetroArch found in common folders. Use Browse or download
                  it first.
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="console-cta"
                  disabled={busy}
                  onClick={() => void browseEmulator()}
                >
                  Browse for emulator…
                </button>
                <button
                  type="button"
                  className="console-ghost-btn"
                  disabled={busy}
                  onClick={() => void openRetroArchDownload()}
                >
                  Download RetroArch
                </button>
              </div>

              {settings?.emulatorPath ? (
                <p className="mt-4 break-all font-mono text-xs text-console-brand-bright">
                  Current: {settings.emulatorPath}
                </p>
              ) : null}

              <div className="setup-nav mt-6">
                <button
                  type="button"
                  className="console-ghost-btn"
                  onClick={() => setStep("welcome")}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="console-cta"
                  disabled={!settings?.emulatorPath}
                  onClick={() => setStep("cores")}
                >
                  Next
                </button>
              </div>
            </section>
          )}

          {step === "cores" && (
            <section className="setup-step">
              <h2>Cores (brief)</h2>
              <p className="text-sm text-console-muted">
                RetroArch does not emulate systems by itself — it loads{" "}
                <strong className="text-console-text">cores</strong> (plugins)
                like Nestopia (NES), mGBA (GBA), or Beetle PSX. Install cores
                inside RetroArch (Online Updater → Core Downloader). Play auto-picks
                a matching core (e.g. melonDS for .nds) and launches with{" "}
                <code className="setup-code">-L &lt;core&gt; &lt;rom&gt;</code>. Override
                in Settings → Emulator with{" "}
                <code className="setup-code">
                  {`-L "{core}" "{rom}"`}
                </code>{" "}
                or a full core path.
              </p>
              <p className="mt-3 text-sm text-console-dim">
                BIOS files (when a core needs them) stay in your RetroArch
                system folder — never bundled by Vexis. Core path map:{" "}
                <code className="setup-code">docs/retroarch-cores.md</code>.
              </p>
              <p className="mt-3 text-sm text-console-dim">
                After Play, Guide / Y (or Ctrl+Shift+G) returns to Vexis with Close
                game, Invite friends, Log out, and Quit app — no keyboard required
                to leave the console.
              </p>
              <div className="setup-nav mt-6">
                <button
                  type="button"
                  className="console-ghost-btn"
                  onClick={() => setStep("emulator")}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="console-cta"
                  onClick={() => setStep("library")}
                >
                  Next
                </button>
              </div>
            </section>
          )}

          {step === "library" && (
            <section className="setup-step">
              <h2>ROM folder</h2>
              <p className="mb-4 text-sm text-console-muted">
                Scan a folder of game files you own. Common extensions (.nes,
                .gba, .n64, .iso, …) are indexed locally — nothing is uploaded.
              </p>
              <button
                type="button"
                className="console-cta"
                disabled={busy}
                onClick={() => void pickRomFolder()}
              >
                Choose ROM folder…
              </button>
              {romCount > 0 && (
                <p className="mt-3 text-sm text-console-brand-bright">
                  {romCount} titles added this scan.
                </p>
              )}
              {settings?.libraryFolders?.length ? (
                <ul className="mt-3 space-y-1 font-mono text-xs text-console-dim">
                  {settings.libraryFolders.map((f) => (
                    <li key={f} className="break-all">
                      {f}
                    </li>
                  ))}
                </ul>
              ) : null}
              <div className="setup-nav mt-6">
                <button
                  type="button"
                  className="console-ghost-btn"
                  onClick={() => setStep("cores")}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="console-ghost-btn"
                  onClick={() => setStep("avatar")}
                >
                  Skip for now
                </button>
                <button
                  type="button"
                  className="console-cta"
                  disabled={!settings?.libraryFolders?.length}
                  onClick={() => setStep("avatar")}
                >
                  Next
                </button>
              </div>
            </section>
          )}

          {step === "avatar" && (
            <section className="setup-step">
              <h2>Avatar (optional)</h2>
              <p className="mb-4 text-sm text-console-muted">
                Pick a profile mark for friends and presence. You can change it
                later under Account.
              </p>
              <AvatarPicker
                selectedId={poolId}
                onSelect={(a) => void selectAvatar(a)}
                disabled={busy}
              />
              <div className="setup-nav mt-6">
                <button
                  type="button"
                  className="console-ghost-btn"
                  onClick={() => setStep("library")}
                >
                  Back
                </button>
                <button
                  type="button"
                  className="console-ghost-btn"
                  disabled={busy || !canFinish}
                  onClick={() => void finish()}
                >
                  Skip & finish
                </button>
                <button
                  type="button"
                  className="console-cta"
                  disabled={busy || !canFinish}
                  onClick={() => void finish()}
                >
                  Finish setup
                </button>
              </div>
              {!canFinish && (
                <p className="mt-3 text-sm text-red-400">
                  Set an emulator path first (Back → Emulator).
                </p>
              )}
            </section>
          )}

          {step === "done" && (
            <section className="setup-step">
              <h2>You are set</h2>
              <p className="text-sm text-console-muted">
                Open Library, pick a title, hit Play. Vexis will launch your
                emulator and show Now Playing chrome. Re-run setup anytime from
                Settings → Emulator → Clear setup.
              </p>
              <button
                type="button"
                className="console-cta mt-6"
                onClick={() => {
                  if (settings) onComplete(settings);
                }}
              >
                Enter console
              </button>
            </section>
          )}

          {notice && (
            <p className="mt-4 text-sm text-console-brand-bright" role="status">
              {notice}
            </p>
          )}
          {error && (
            <p className="mt-2 text-sm text-red-400" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
