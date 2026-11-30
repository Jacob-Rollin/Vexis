"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  VexisAvatar,
  getSession,
  listActiveGameSessions,
  listProfilesByIds,
  type AuthSession,
  type GameSession,
  type JoinMethod,
  type Profile,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { DESKTOP_DOWNLOAD_URL } from "../lib/downloads";
import SiteChrome from "./SiteChrome";

const STEPS = [
  {
    n: "01",
    title: "Sign in",
    body: "Use the same Vexis account on web and Windows so friends, avatars, and live status stay in sync.",
  },
  {
    n: "02",
    title: "Launch on desktop",
    body: "Open any game in Vexis for Windows and start a co-op session directly from the Guide overlay.",
  },
  {
    n: "03",
    title: "Invite from Guide",
    body: "Hit Guide on the console, invite friends, or jump into a lobby when co-op is live.",
  },
] as const;

const JOIN_METHOD_LABEL: Record<JoinMethod, string> = {
  webrtc_stream: "WebRTC Stream",
  parsec: "Parsec Room",
  retroarch_netplay: "RetroArch Netplay",
};

type LobbyRow = {
  session: GameSession;
  host: Profile | null;
};

/**
 * Multiplayer hub — 3-step flow + live open lobbies when sessions exist.
 */
export default function MultiplayerHubView() {
  const [rows, setRows] = useState<LobbyRow[]>([]);
  const [session, setSession] = useState<AuthSession | null>(null);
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
        const [sessions, auth] = await Promise.all([
          listActiveGameSessions(clients, 24),
          getSession(clients).catch(() => null),
        ]);
        if (cancelled) return;
        if (!cancelled) setSession(auth);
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
            sessions.map((lobby) => ({
              session: lobby,
              host: byId.get(lobby.host_id) ?? null,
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
            See when friends go live, send instant co-op invites from your
            console overlay, and jump into shared sessions from anywhere.
          </p>
          <div className="hub-cta-row">
            <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
              Get Vexis
            </a>
            {session ? (
              <Link href="/profile" className="vx-ghost">
                My Profile
              </Link>
            ) : (
              <Link href="/signup" className="vx-ghost">
                Create account
              </Link>
            )}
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
            Live co-op sessions hosted by players across Vexis right now.
          </p>

          {loadState === "loading" ? (
            <div className="hub-empty">
              <p>Checking for live sessions…</p>
            </div>
          ) : loadState === "unavailable" ? (
            <div className="hub-empty hub-empty--stub">
              <p className="hub-empty-title">Companion not linked</p>
              <p>
                Connect the companion backend to list lobbies. Meanwhile,
                download the Windows build and host from Guide.
              </p>
              <a href={DESKTOP_DOWNLOAD_URL} className="vx-cta">
                Download for Windows
              </a>
            </div>
          ) : rows.length === 0 ? (
            <div className="hub-empty hub-empty--stub">
              <p className="hub-empty-title">No open lobbies right now</p>
              <p>
                Host from the console Guide to appear here. Lobbies show title,
                host, system, and join method as soon as a session is live.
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
              {rows.map(({ session: lobby, host }) => {
                const consoleLabel =
                  host?.current_console?.trim() || null;
                const joinLabel =
                  JOIN_METHOD_LABEL[lobby.join_method] ??
                  lobby.join_method.replace(/_/g, " ");
                return (
                  <li key={lobby.id} className="mp-lobby-card">
                    <div className="mp-lobby-badges">
                      {consoleLabel ? (
                        <span className="mp-lobby-system">{consoleLabel}</span>
                      ) : null}
                      <span className="mp-lobby-live" aria-label="Live">
                        <span className="mp-lobby-live-dot" aria-hidden>
                          ●
                        </span>{" "}
                        LIVE
                      </span>
                    </div>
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
                        <strong>{lobby.title || "Party session"}</strong>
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
                        <dd>{joinLabel}</dd>
                      </div>
                      <div>
                        <dt>Seats</dt>
                        <dd>{lobby.max_players}</dd>
                      </div>
                    </dl>
                    <a
                      href={`vexis://join/${lobby.id}`}
                      className="vx-cta mp-lobby-join"
                    >
                      Open in Vexis
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
    </SiteChrome>
  );
}
