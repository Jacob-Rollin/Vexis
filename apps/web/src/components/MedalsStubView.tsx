"use client";

import Link from "next/link";
import SiteChrome from "./SiteChrome";

/** Light marketing stub so Platform → Medals & VX has a real route. */
export default function MedalsStubView() {
  return (
    <SiteChrome active="none" tone="light">
      <section className="medals-stub">
        <p
          className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[var(--vx)]"
          style={{ fontFamily: "var(--font-mono)" }}
        >
          Medals &amp; VX
        </p>
        <h1>Earn Medals. Climb Sync Level.</h1>
        <p>
          Medals, VX, and Sync Level live in the Windows console and on your{" "}
          <Link href="/profile" className="text-[var(--vx)] underline">
            profile
          </Link>
          . The landing page highlights a sample strip; full unlocks sync
          through Appwrite when you play.
        </p>
        <p>
          <Link href="/#medals" className="text-[var(--vx)] underline">
            Back to landing Medals
          </Link>
          {" · "}
          <Link href="/updates" className="text-[var(--vx)] underline">
            Updates
          </Link>
        </p>
      </section>
    </SiteChrome>
  );
}
