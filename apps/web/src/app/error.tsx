"use client";

import { useEffect } from "react";
import Link from "next/link";

type Props = {
  error: Error & { digest?: string };
  reset: () => void;
};

function isChunkLoadError(error: Error): boolean {
  const name = error.name || "";
  const message = error.message || "";
  return (
    name === "ChunkLoadError" ||
    /Loading chunk [\w-]+ failed/i.test(message) ||
    /Failed to fetch dynamically imported module/i.test(message) ||
    /Importing a module script failed/i.test(message)
  );
}

/**
 * Route error UI — recover stale post-deploy chunks with a one-shot reload
 * instead of the Next white-screen "Application error" page.
 */
export default function Error({ error, reset }: Props) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isChunkLoadError(error)) return;
    const key = "companion:chunk-reload";
    try {
      if (sessionStorage.getItem(key) === "1") return;
      sessionStorage.setItem(key, "1");
    } catch {
      /* private mode — still attempt once via location reload */
    }
    window.location.reload();
  }, [error]);

  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#94A3B8]">
        Signal lost
      </p>
      <h1
        className="text-2xl font-bold text-[#F8FAFC]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Something went wrong
      </h1>
      <p className="max-w-md text-sm leading-relaxed text-[#94A3B8]">
        A client error interrupted this page. Retry, or head home if it keeps
        happening after a deploy.
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <button type="button" className="vx-cta" onClick={() => reset()}>
          Try again
        </button>
        <Link href="/" className="vx-ghost">
          Home
        </Link>
      </div>
    </main>
  );
}
