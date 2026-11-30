import { useEffect, useState } from "react";
import type { AuthSession } from "@retro-gaming/shared";
import { formatGamertag } from "../lib/identity";

type DesktopSettings = {
  fullscreenOnLaunch: boolean;
  zoomFactor: number;
  emulatorPath: string;
  emulatorArgs: string;
  libraryFolders: string[];
};

type Category = "account" | "display" | "emulator" | "library";

type Props = {
  open: boolean;
  onClose: () => void;
  session: AuthSession;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  onOpenProfile: () => void;
};

const CATEGORIES: { id: Category; label: string }[] = [
  { id: "account", label: "Account" },
  { id: "display", label: "Display" },
  { id: "emulator", label: "Emulator" },
  { id: "library", label: "Library" },
];

export default function SettingsScreen({
  open,
  onClose,
  session,
  fullscreen,
  onToggleFullscreen,
  onOpenProfile,
}: Props) {
  const [category, setCategory] = useState<Category>("account");
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void window.retroConsole?.settings?.get().then(setSettings);
    setCategory("account");
    setNotice(null);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function patch(partial: Partial<DesktopSettings>) {
    setBusy(true);
    setNotice(null);
    try {
      const next = await window.retroConsole?.settings?.set(partial);
      if (next) setSettings(next);
      setNotice("Saved.");
    } finally {
      setBusy(false);
    }
  }

  async function pickEmulator() {
    setBusy(true);
    try {
      const result = await window.retroConsole?.dialog?.pickEmulator();
      if (result && !result.cancelled) {
        setSettings(result.settings);
        setNotice(`Emulator set: ${result.emulatorPath}`);
      }
    } finally {
      setBusy(false);
    }
  }

  const display =
    session.profile?.display_name ||
    session.profile?.username ||
    session.user.name ||
    session.user.email;
  const tag = formatGamertag(
    session.profile?.username || display,
    session.user.$id,
  );

  return (
    <div className="settings-overlay" role="presentation" onClick={onClose}>
      <div
        className="settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="settings-modal-top">
          <h1 id="settings-title">Settings</h1>
          <button type="button" className="settings-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className="settings-modal-body">
          <nav className="settings-cats" aria-label="Settings categories">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`settings-cat ${category === c.id ? "is-active" : ""}`}
                onClick={() => setCategory(c.id)}
              >
                {c.label}
              </button>
            ))}
          </nav>

          <div className="settings-content">
            {!settings ? (
              <p className="font-mono text-sm text-console-muted">Loading…</p>
            ) : category === "account" ? (
              <section className="settings-block">
                <h2>Account</h2>
                <div className="settings-account-card">
                  <div className="console-avatar is-circle is-lg">
                    {session.profile?.avatar_url ? (
                      <img src={session.profile.avatar_url} alt="" />
                    ) : (
                      <span>{(display ?? "?").slice(0, 1).toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <p className="font-display text-lg font-semibold">{display}</p>
                    <p className="text-sm text-console-muted">{tag}</p>
                    <p className="mt-1 text-xs text-console-dim">{session.user.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="console-cta mt-4"
                  onClick={() => {
                    onOpenProfile();
                    onClose();
                  }}
                >
                  Manage profile & avatar
                </button>
              </section>
            ) : category === "display" ? (
              <section className="settings-block">
                <h2>Display</h2>
                <label className="settings-toggle">
                  <input
                    type="checkbox"
                    checked={settings.fullscreenOnLaunch}
                    disabled={busy}
                    onChange={(e) =>
                      void patch({ fullscreenOnLaunch: e.target.checked })
                    }
                  />
                  <span>Fullscreen on launch</span>
                </label>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className="console-cta"
                    onClick={onToggleFullscreen}
                  >
                    {fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  </button>
                  <span className="font-mono text-xs text-console-dim">
                    F11 toggles · Esc exits
                  </span>
                </div>
                <label className="console-field mt-6">
                  <span>UI zoom ({Math.round(settings.zoomFactor * 100)}%)</span>
                  <input
                    type="range"
                    min={75}
                    max={150}
                    step={5}
                    value={Math.round(settings.zoomFactor * 100)}
                    disabled={busy}
                    onChange={(e) =>
                      void patch({ zoomFactor: Number(e.target.value) / 100 })
                    }
                  />
                </label>
              </section>
            ) : category === "emulator" ? (
              <section className="settings-block">
                <h2>Emulator</h2>
                <p className="mb-3 text-sm text-console-muted">
                  Point at RetroArch or another emulator. Use {"{rom}"} in args.
                  Leave empty for OS file association.
                </p>
                <label className="console-field">
                  <span>Emulator path</span>
                  <input
                    value={settings.emulatorPath}
                    onChange={(e) =>
                      setSettings({ ...settings, emulatorPath: e.target.value })
                    }
                    onBlur={() =>
                      void patch({ emulatorPath: settings.emulatorPath })
                    }
                    placeholder="C:\\RetroArch\\retroarch.exe"
                    disabled={busy}
                  />
                </label>
                <button
                  type="button"
                  className="console-ghost-btn mt-2"
                  onClick={() => void pickEmulator()}
                  disabled={busy}
                >
                  Browse…
                </button>
                <label className="console-field mt-4">
                  <span>Arguments</span>
                  <input
                    value={settings.emulatorArgs}
                    onChange={(e) =>
                      setSettings({ ...settings, emulatorArgs: e.target.value })
                    }
                    onBlur={() =>
                      void patch({ emulatorArgs: settings.emulatorArgs })
                    }
                    placeholder='"{rom}"'
                    disabled={busy}
                  />
                </label>
              </section>
            ) : (
              <section className="settings-block">
                <h2>Library folders</h2>
                {settings.libraryFolders.length === 0 ? (
                  <p className="text-sm text-console-muted">
                    No folders scanned yet — use Home or Library → Add ROM folder.
                  </p>
                ) : (
                  <ul className="space-y-1 font-mono text-xs text-console-dim">
                    {settings.libraryFolders.map((f) => (
                      <li key={f} className="break-all">
                        {f}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {notice && (
              <p className="mt-6 text-sm text-console-accent-bright" role="status">
                {notice}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
