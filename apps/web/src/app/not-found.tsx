import Link from "next/link";
import { VexisFooter } from "@retro-gaming/shared/components/VexisFooter";
import { VexisLogo } from "@retro-gaming/shared/components/VexisLogo";
import {
  DESKTOP_DOWNLOAD_URL,
  DESKTOP_VERSION,
} from "../lib/downloads";

export default function NotFound() {
  return (
    <div className="not-found-page flex min-h-screen flex-col">
      <main className="not-found-main flex flex-1 flex-col items-center justify-center px-5 py-16 text-center">
        <VexisLogo variant="dark" layout="mark" size="lg" className="not-found-mark" />
        <p
          className="mt-6 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#a5b4fc]"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          404
        </p>
        <h1
          className="mt-3 text-[2rem] font-bold tracking-tight text-white md:text-[2.4rem]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Signal lost
        </h1>
        <p className="mt-3 max-w-md text-[0.95rem] leading-relaxed text-white/70">
          That route isn&apos;t on the companion map. Head home, open your
          profile, or jump into the Setup Guide.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/" className="vx-cta">
            Home
          </Link>
          <Link href="/setup" className="vx-ghost not-found-ghost">
            Setup Guide
          </Link>
          <Link href="/medals" className="vx-ghost not-found-ghost">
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
