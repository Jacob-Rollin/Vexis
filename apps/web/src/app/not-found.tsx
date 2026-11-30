import Link from "next/link";
import { VexisFooter } from "@retro-gaming/shared/components/VexisFooter";
import { VexisLogo } from "@retro-gaming/shared/components/VexisLogo";
import {
  DESKTOP_DOWNLOAD_URL,
  DESKTOP_VERSION,
} from "../lib/downloads";

export default function NotFound() {
  return (
    <div className="not-found-page flex min-h-screen flex-col bg-[var(--bg)]">
      <header className="border-b border-white/10 bg-[rgba(9,9,11,0.92)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-5 md:px-8">
          <Link href="/" className="flex items-center gap-2.5" aria-label="Vexis home">
            <VexisLogo variant="dark" layout="mark" size="sm" />
            <span
              className="text-[1.05rem] font-bold tracking-tight text-[#F8FAFC]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Vexis
            </span>
          </Link>
        </div>
      </header>
      <main className="not-found-main flex flex-1 flex-col items-center justify-center px-5 py-16 text-center">
        <VexisLogo variant="light" layout="mark" size="lg" className="not-found-mark" />
        <p
          className="mt-6 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[var(--vx-deep)]"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          404
        </p>
        <h1
          className="mt-3 text-[2rem] font-bold tracking-tight text-[var(--text)] md:text-[2.4rem]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Signal lost
        </h1>
        <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-[var(--muted)]">
          That route isn&apos;t on the companion map. Head home, open your
          profile, or jump into the Setup Guide.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/" className="vx-cta">
            Home
          </Link>
          <Link href="/setup" className="vx-ghost">
            Setup Guide
          </Link>
          <Link href="/medals" className="vx-ghost">
            Medals
          </Link>
        </div>
      </main>
      <VexisFooter
        variant="dark"
        version={DESKTOP_VERSION}
        downloadHref={DESKTOP_DOWNLOAD_URL}
      />
    </div>
  );
}
