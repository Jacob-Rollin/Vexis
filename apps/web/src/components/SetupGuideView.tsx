"use client";

import Link from "next/link";
import {
  DESKTOP_DOWNLOAD_URL,
  DESKTOP_VERSION,
} from "../lib/downloads";
import SiteChrome from "./SiteChrome";

const STEPS = [
  {
    title: "Download Vexis",
    time: "~1 min",
    body: "Grab the Windows installer. Bring-your-own ROMs and BIOS only — nothing copyrighted is bundled.",
  },
  {
    title: "Sign in",
    time: "~1 min",
    body: "Use the same Vexis account you create on the web so Medals, VX, and friends sync to your console profile.",
  },
  {
    title: "Point at your emulator",
    time: "~1 min",
    body: "In Setup, link RetroArch (or your preferred core host). Vexis uses automatic emulator core selection so Play launches fullscreen without picking a core by hand.",
  },
  {
    title: "Add your library folder",
    time: "~1 min",
    body: "Pick the folder where your personal game backups live. Titles clean up automatically; covers resolve when metadata is available.",
  },
  {
    title: "Plug in a pad & play",
    time: "~1 min",
    body: "Xbox and PlayStation pads navigate the shell. Guide returns you to Vexis — Close game or Invite friends without alt-tabbing.",
  },
] as const;

/** Five-minute first-run guide + download CTA. */
export default function SetupGuideView() {
  return (
    <SiteChrome active="setup">
      <main className="hub-page setup-hub">
        <header className="hub-hero setup-hub-hero">
          <p className="hub-eyebrow">Setup Guide</p>
          <h1>Living-room ready in about five minutes.</h1>
          <p className="hub-lede">
            Install, sign in, link your emulator, add personal game backups you
            already own, and play with a controller. Legal: never upload or link
            copyrighted dumps.
          </p>
          <div className="hub-cta-row">
            <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
              Download for Windows
            </a>
            <Link href="/signup" className="vx-ghost">
              Create account first
            </Link>
          </div>
          <p className="setup-version" style={{ fontFamily: "var(--font-mono)" }}>
            v{DESKTOP_VERSION} • Windows 10/11 (64-bit) • Free
          </p>
        </header>

        <section className="hub-section" aria-labelledby="setup-steps">
          <h2 id="setup-steps">The five-minute path</h2>
          <ol className="setup-steps">
            {STEPS.map((step, i) => (
              <li key={step.title} className="setup-step">
                <span className="setup-step-n">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <div className="setup-step-head">
                    <strong>{step.title}</strong>
                    <span>{step.time}</span>
                  </div>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="hub-section setup-tips" aria-labelledby="setup-tips">
          <h2 id="setup-tips">Before you launch</h2>
          <ul className="setup-tips-list">
            <li>Own the dumps you load — Vexis never hosts ROMs, ISOs, or BIOS.</li>
            <li>
              First Light awards when you boot the console; Face Forward
              unlocks when you set your avatar.
            </li>
            <li>
              Stuck? Check{" "}
              <Link href="/updates" className="text-[var(--vx)] underline">
                Updates
              </Link>{" "}
              or skim{" "}
              <Link href="/medals" className="text-[var(--vx)] underline">
                Medals &amp; VX
              </Link>
              .
            </li>
          </ul>
          <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
            Get Vexis v{DESKTOP_VERSION}
          </a>
        </section>
      </main>
    </SiteChrome>
  );
}
