"use client";

import { useState } from "react";
import Link from "next/link";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  FRIDAY_NIGHT_COUCH_MEDAL_ID,
  formatSocialError,
  isFridayNightCouchLocal,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { DESKTOP_DOWNLOAD_URL } from "../lib/downloads";
import SiteChrome from "./SiteChrome";

/**
 * Phase 4 Convex parties — active lobbies + pending invites.
 * Hosting still starts from desktop; web accepts/declines invites.
 * Signed-in only (nav + hub) — guests get a Medals-style sign-in gate.
 */
export default function ConvexMultiplayerHubView() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  // Free-tier: no lobby / invite Convex reads for guests.
  const sessions = useQuery(
    api.sessions.listActive,
    isAuthenticated ? { limit: 40 } : "skip",
  );
  const invites = useQuery(
    api.sessions.listMyInvites,
    isAuthenticated ? {} : "skip",
  );
  const respond = useMutation(api.sessions.respondInvite);
  const awardMedal = useMutation(api.medals.awardMedal);
  const [busy, setBusy] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);

  async function onRespond(
    inviteId: string,
    status: "accepted" | "declined",
  ) {
    setBusy(inviteId);
    setHint(null);
    try {
      await respond({ inviteId: inviteId as never, status });
      setHint(status === "accepted" ? "Invite accepted" : "Invite declined");
      // Friday Night Couch — join party Fri/Sat after 7 PM local (unlock only then).
      if (status === "accepted" && isFridayNightCouchLocal(new Date())) {
        void awardMedal({ medalId: FRIDAY_NIGHT_COUCH_MEDAL_ID }).catch(
          () => undefined,
        );
      }
    } catch (err) {
      setHint(formatSocialError(err, "Could not update invite"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <SiteChrome active="multiplayer">
      <main className="hub-page">
        {isLoading ? (
          <div className="hub-empty">
            <p>Loading parties…</p>
          </div>
        ) : !isAuthenticated ? (
          <div className="hub-empty">
            <p className="hub-empty-title">Sign in to open Multiplayer</p>
            <p className="hub-lede">
              Parties, lobbies, and invites are for signed-in players.
            </p>
            <div className="hub-cta-row">
              <Link
                href={`/login?next=${encodeURIComponent("/multiplayer")}`}
                className="vx-cta"
              >
                Sign in
              </Link>
              <Link href="/signup" className="vx-ghost">
                Create account
              </Link>
            </div>
          </div>
        ) : (
          <>
            <header className="hub-hero">
              <p className="hub-eyebrow">Multiplayer</p>
              <h1>Parties</h1>
              <p className="hub-lede">
                Host from the Windows console; see open lobbies and party invites
                here. Same friends graph as Messages.
              </p>
            </header>

            {invites && invites.length > 0 ? (
              <section className="hub-section">
                <h2>Pending invites</h2>
                <ul>
                  {(
                    invites as Array<{
                      id: string;
                      session: { title: string } | null;
                    }>
                  ).map((inv) => (
                    <li key={String(inv.id)}>
                      {inv.session?.title || "Party"}{" "}
                      <button
                        type="button"
                        className="vx-cta"
                        disabled={busy === String(inv.id)}
                        onClick={() =>
                          void onRespond(String(inv.id), "accepted")
                        }
                      >
                        Accept
                      </button>{" "}
                      <button
                        type="button"
                        className="vx-ghost"
                        disabled={busy === String(inv.id)}
                        onClick={() =>
                          void onRespond(String(inv.id), "declined")
                        }
                      >
                        Decline
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section className="hub-section">
              <h2>Open lobbies</h2>
              {sessions === undefined ? (
                <p className="hub-empty">Loading…</p>
              ) : sessions.length === 0 ? (
                <p className="hub-empty">
                  No active parties. Host from{" "}
                  <a href={DESKTOP_DOWNLOAD_URL}>Vexis for Windows</a>.
                </p>
              ) : (
                <ul>
                  {(
                    sessions as Array<{
                      id: string;
                      title: string;
                      join_method: string;
                      console_system: string | null;
                      netplay_mode: string | null;
                    }>
                  ).map((s) => (
                    <li key={String(s.id)}>
                      <strong>{s.title}</strong>
                      {" · "}
                      {s.join_method}
                      {s.console_system ? ` · ${s.console_system}` : ""}
                      {s.netplay_mode ? ` · ${s.netplay_mode}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {hint ? (
              <p className="hub-error" role="status">
                {hint}
              </p>
            ) : null}
          </>
        )}
      </main>
    </SiteChrome>
  );
}
