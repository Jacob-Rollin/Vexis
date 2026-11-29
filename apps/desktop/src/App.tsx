import { consoleTheme, isGamepadConnected } from "@retro-gaming/shared";

declare global {
  interface Window {
    retroConsole?: {
      platform: string;
      phase: number;
    };
  }
}

export default function App() {
  const platform = window.retroConsole?.platform ?? "desktop";
  const gamepadHint = isGamepadConnected()
    ? "Controller detected"
    : "Controller nav arrives in Phase 2";

  return (
    <main className="console-shell flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-white/5 px-8 py-4">
        <span className="console-brand text-lg tracking-wide">
          Retro Console OS
        </span>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-console-dim">
          {platform} · phase 1
        </span>
      </header>

      <section className="relative flex flex-1 flex-col justify-center px-8 py-12 md:px-14">
        <div
          className="animate-scan pointer-events-none absolute inset-x-0 top-1/3 h-px bg-gradient-to-r from-transparent via-console-accent/40 to-transparent"
          aria-hidden
        />
        <p className="animate-fade-up mb-3 font-mono text-xs uppercase tracking-[0.28em] text-console-accent">
          Desktop launcher shell
        </p>
        <h1 className="console-brand animate-fade-up text-5xl md:text-6xl">
          Retro Console OS
        </h1>
        <p className="animate-fade-up-delay mt-5 max-w-lg text-base text-console-muted md:text-lg">
          Full-screen console home for local play. Theme shared with the web
          companion — accent {consoleTheme.colors.accent}. Library, gamepad
          focus, and emulator launch land next.
        </p>
        <div className="animate-fade-up-delay mt-8 flex flex-wrap gap-3">
          <button type="button" className="console-cta" disabled>
            Enter library (Phase 2)
          </button>
          <span className="self-center font-mono text-xs text-console-dim">
            {gamepadHint}
          </span>
        </div>
      </section>

      <footer className="border-t border-white/5 px-8 py-5">
        <p className="console-legal-stub">
          Bring-your-own files only. This launcher never bundles, downloads, or
          links to ROMs, ISOs, or BIOS files. Point it at software you already
          own on this machine.
        </p>
      </footer>
    </main>
  );
}
