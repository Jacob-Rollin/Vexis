import { useEffect, useState } from "react";

type DesktopSettings = {
  fullscreenOnLaunch: boolean;
  zoomFactor: number;
  emulatorPath: string;
  emulatorArgs: string;
  libraryFolders: string[];
};

type Props = {
  fullscreen: boolean;
  onToggleFullscreen: () => void;
};

export default function SettingsScreen({
  fullscreen,
  onToggleFullscreen,
}: Props) {
  const [settings, setSettings] = useState<DesktopSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void window.retroConsole?.settings?.get().then(setSettings);
  }, []);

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

  if (!settings) {
    return (
      <div className="screen-pad">
        <p className="font-mono text-sm text-console-muted">Loading settings…</p>
      </div>
    );
  }

  return (
    <div className="screen-pad animate-fade-up max-w-2xl">
      <div className="mb-8">
        <p className="font-mono text-xs uppercase tracking-[0.28em] text-console-muted">
          Settings
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold">Display & launch</h1>
      </div>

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
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="console-cta"
            onClick={onToggleFullscreen}
          >
            {fullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          </button>
          <span className="font-mono text-xs text-console-dim">
            F11 toggles · Esc exits fullscreen
          </span>
        </div>
        <label className="console-field mt-5">
          <span>UI scale ({Math.round(settings.zoomFactor * 100)}%)</span>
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

      <section className="settings-block mt-8">
        <h2>Emulator</h2>
        <p className="mb-3 text-sm text-console-muted">
          Point at RetroArch or another emulator binary. Use {"{rom}"} in args
          for the ROM path. Leave empty to open via OS file association (stub).
        </p>
        <label className="console-field">
          <span>Emulator path</span>
          <input
            value={settings.emulatorPath}
            onChange={(e) =>
              setSettings({ ...settings, emulatorPath: e.target.value })
            }
            onBlur={() => void patch({ emulatorPath: settings.emulatorPath })}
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
            onBlur={() => void patch({ emulatorArgs: settings.emulatorArgs })}
            placeholder='"{rom}"'
            disabled={busy}
          />
        </label>
      </section>

      <section className="settings-block mt-8">
        <h2>Library folders</h2>
        {settings.libraryFolders.length === 0 ? (
          <p className="text-sm text-console-muted">
            No folders scanned yet — use Home / Library → Add ROM folder.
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

      {notice && (
        <p className="mt-6 text-sm text-console-accent-bright" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
