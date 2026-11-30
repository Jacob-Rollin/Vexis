"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  VexisAvatar,
  listActiveGameSessions,
  listProfilesByIds,
  type GameSession,
  type Profile,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { DESKTOP_DOWNLOAD_URL } from "../lib/downloads";
import SiteChrome from "./SiteChrome";

const STEPS = [
  {
    n: "01",
    title: "Sign in",
    body: "Use the same Appwrite account on web and Windows so friends and presence stay in sync.",
  },
  {
    n: "02",
    title: "Launch on desktop",
    body: "Open a game in Vexis for Windows — party stubs register as active game sessions.",
  },
  {
    n: "03",
    title: "Invite from Guide",
    body: "Hit Guide on the console, invite friends, or jump into a lobby when co-op is live.",
  },
] as const;

type LobbyRow = {
  session: GameSession;
  host: Profile | null;
};

/**
 * Multiplayer hub — 3-step flow + live Appwrite lobbies when `game_sessions`
 * has active rows; otherwise a polished empty state (no broken UI).
 */
export default function MultiplayerHubView() {
  const [rows, setRows] = useState<LobbyRow[]>([]);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "unavailable">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const clients = getAppwrite();
      if (!clients) {
        if (!cancelled) setLoadState("unavailable");
        return;
      }
      try {
        const sessions = await listActiveGameSessions(clients, 24);
        if (cancelled) return;
        if (sessions.length === 0) {
          setRows([]);
          setLoadState("ready");
          return;
        }
        const hosts = await listProfilesByIds(
          clients,
          sessions.map((s) => s.host_id),
        );
        const byId = new Map(hosts.map((p) => [p.id, p]));
        if (!cancelled) {
          setRows(
            sessions.map((session) => ({
              session,
              host: byId.get(session.host_id) ?? null,
            })),
          );
          setLoadState("ready");
        }
      } catch {
        if (!cancelled) {
          setRows([]);
          setLoadState("ready");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <SiteChrome active="multiplayer" tone="light">
      <main className="hub-page multiplayer-hub">
        <header className="hub-hero multiplayer-hub-hero">
          <p className="hub-eyebrow">Multiplayer</p>
          <h1>Couch co-op that stays on screen.</h1>
          <p className="hub-lede">
            Presence, invites, and party stubs ride Appwrite — the living-room
            session still launches from the Windows console.
          </p>
          <div className="hub-cta-row">
            <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
              Get Vexis
            </a>
            <Link href="/signup" className="vx-ghost">
              Create account
            </Link>
          </div>
        </header>

        <section className="hub-section" aria-labelledby="mp-steps">
          <h2 id="mp-steps">Three steps</h2>
          <ol className="mp-steps">
            {STEPS.map((step) => (
              <li key={step.n} className="mp-step">
                <span className="mp-step-n">{step.n}</span>
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="hub-section" aria-labelledby="mp-lobbies">
          <h2 id="mp-lobbies">Open lobbies</h2>
          <p className="hub-section-lede">
            Active rows from Appwrite <code>game_sessions</code>. Host a party
            from the desktop Guide to appear here.
          </p>

          {loadState === "loading" ? (
            <div className="hub-empty">
              <p>Checking Appwrite for live sessions…</p>
            </div>
          ) : loadState === "unavailable" ? (
            <div className="hub-empty hub-empty--stub">
              <p className="hub-empty-title">Companion not linked</p>
              <p>
                Set <code>NEXT_PUBLIC_APPWRITE_*</code> env vars to list lobbies.
                Meanwhile, download the Windows build and host from Guide.
              </p>
              <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
                Download for Windows
              </a>
            </div>
          ) : rows.length === 0 ? (
            <div className="hub-empty hub-empty--stub">
              <p className="hub-empty-title">No open lobbies right now</p>
              <p>
                Party Host medals unlock when you host from the console. Lobbies
                will show title, host, and join method as soon as a session is
                active.
              </p>
              <div className="hub-cta-row">
                <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
                  Launch Vexis
                </a>
                <Link href="/medals" className="vx-ghost">
                  Browse Medals
                </Link>
              </div>
            </div>
          ) : (
            <ul className="mp-lobby-grid">
              {rows.map(({ session, host }) => (
                <li key={session.id} className="mp-lobby-card">
                  <div className="mp-lobby-top">
                    <VexisAvatar
                      src={host?.avatar_url}
                      name={host?.display_name || host?.username || "Host"}
                      size="sm"
                      showStatus
                      status="in_game"
                      alt=""
                    />
                    <div>
                      <strong>{session.title || "Party session"}</strong>
                      <p>
                        {host ? (
                          <Link
                            href={`/profile/${encodeURIComponent(host.username)}`}
                          >
                            @{host.username}
                          </Link>
                        ) : (
                          "Host online"
                        )}
                      </p>
                    </div>
                  </div>
                  <dl className="mp-lobby-meta">
                    <div>
                      <dt>Join</dt>
                      <dd>{session.join_method.replace(/_/g, " ")}</dd>
                    </div>
                    <div>
                      <dt>Seats</dt>
                      <dd>{session.max_players}</dd>
                    </div>
                  </dl>
                  <p className="mp-lobby-hint">
                    Join from the Vexis desktop Guide — web is discovery only.
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </SiteChrome>
  );
}
