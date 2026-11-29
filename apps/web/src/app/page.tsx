import { consoleTheme } from "@retro-gaming/shared";

export default function HomePage() {
  return (
    <main className="console-shell relative flex min-h-screen flex-col">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-16 md:px-10">
        <p className="animate-fade-up mb-4 font-mono text-xs uppercase tracking-[0.28em] text-console-accent">
          Companion · Phase 1
        </p>
        <h1 className="console-brand animate-fade-up text-5xl leading-none md:text-7xl">
          Retro Console OS
        </h1>
        <p className="animate-fade-up-delay mt-6 max-w-xl text-lg text-console-muted md:text-xl">
          Your social home for local play — friends, trophies, and presence.
          Bring your own legally obtained game files; nothing is bundled here.
        </p>
        <div className="animate-fade-up-delay mt-10 flex flex-wrap items-center gap-4">
          <a className="console-cta animate-pulse-glow" href="#legal">
            BYO files only
          </a>
          <span
            className="rounded-md border border-console-accent/20 bg-console-elevated/80 px-3 py-2 font-mono text-xs text-console-dim"
            style={{ borderColor: `${consoleTheme.colors.accent}33` }}
          >
            theme · {consoleTheme.colors.accent}
          </span>
        </div>
      </div>

      <footer
        id="legal"
        className="border-t border-white/5 px-6 py-8 md:px-10"
      >
        <p className="console-legal-stub">
          Legal: Retro Console OS is a bring-your-own-files platform. Do not
          upload, link to, or distribute copyrighted ROMs, ISOs, or BIOS files.
          Emulators and game dumps must be provided by you on your own machine.
        </p>
      </footer>
    </main>
  );
}
