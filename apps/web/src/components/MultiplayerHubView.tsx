"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  VexisAvatar,
  declineSessionInvite,
  formatSocialError,
  getSession,
  listActiveGameSessions,
  listPendingSessionInvites,
  listProfilesByIds,
  subscribeSessionInvites,
  type AuthSession,
  type GameSession,
  type JoinMethod,
  type Profile,
  type SessionInvite,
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
    title: "Host on desktop",
    body: "Play an allowlisted game (NES / SNES / Genesis / GB / GBC / GBA / N64) in Vexis for Windows — RetroArch starts a relay netplay lobby automatically. N64 can be flakier than 8/16-bit titles; PSP/PS1 are not allowlisted.",
  },
  {
    n: "03",
    title: "Invite & Accept",
    body: "From Guide → Invite friends, send a party invite. Friends Accept on desktop (or Open in Vexis from here) to join the same ROM and core.",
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
  const [invites, setInvites] = useState<SessionInvite[]>([]);
  const [inviteBusy, setInviteBusy] = useState<string | null>(null);
  const [inviteHint, setInviteHint] = useState<string | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "unavailable">(
    "loading",
  );

  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | null = null;

    async function refreshSessions(
      clients: NonNullable<ReturnType<typeof getAppwrite>>,
    ) {
      const sessions = await listActiveGameSessions(clients, 24);
      if (cancelled) return;
      if (sessions.length === 0) {
        setRows([]);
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
      }
    }

    async function refreshInvites(
      clients: NonNullable<ReturnType<typeof getAppwrite>>,
      auth: AuthSession | null,
    ) {
      if (!auth) return;
      const pending = await listPendingSessionInvites(
        clients,
        auth.user.$id,
        12,
      ).catch(() => [] as SessionInvite[]);
      if (!cancelled) setInvites(pending);
    }

    (async () => {
      const clients = getAppwrite();
      if (!clients) {
        if (!cancelled) setLoadState("unavailable");
        return;
      }
      try {
        const auth = await getSession(clients).catch(() => null);
        if (cancelled) return;
        setSession(auth);
        await Promise.all([
          refreshSessions(clients),
          refreshInvites(clients, auth),
        ]);
        if (!cancelled) setLoadState("ready");
        // Invite Realtime: invites only — do not re-list game_sessions.
        let hubDebounce: ReturnType<typeof setTimeout> | null = null;
        let sessionsTimer: ReturnType<typeof setInterval> | null = null;
        unsub = subscribeSessionInvites(clients, () => {
          if (hubDebounce != null) clearTimeout(hubDebounce);
          hubDebounce = setTimeout(() => {
            hubDebounce = null;
            void refreshInvites(clients, auth);
          }, 5000);
        });
        // Slow lobby refresh while hub is mounted (not on every invite event).
        sessionsTimer = setInterval(() => {
          void refreshSessions(clients);
        }, 60_000);
        const prevUnsub = unsub;
        unsub = () => {
          if (hubDebounce != null) clearTimeout(hubDebounce);
          if (sessionsTimer != null) clearInterval(sessionsTimer);
          prevUnsub();
        };
      } catch {
        if (!cancelled) {
          setRows([]);
          setLoadState("ready");
        }
      }
    })();
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);

  async function declineInvite(invite: SessionInvite) {
    const clients = getAppwrite();
    if (!clients || !session) return;
    setInviteBusy(invite.id);
    setInviteHint(null);
    try {
      await declineSessionInvite(clients, invite.id, session.user.$id);
      setInvites((prev) => prev.filter((i) => i.id !== invite.id));
      setInviteHint("Invite declined.");
    } catch (err) {
      setInviteHint(formatSocialError(err, "Could not decline invite."));
    } finally {
      setInviteBusy(null);
    }
  }

  return (
    <SiteChrome active="multiplayer">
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

        {session && invites.length > 0 ? (
          <section className="hub-section" aria-labelledby="mp-invites">
            <h2 id="mp-invites">Your party invites</h2>
            <p className="hub-section-lede">
              Accept opens Vexis for Windows to match your ROM and join via
              RetroArch relay. Browser netplay is not supported.
            </p>
            {inviteHint ? (
              <p className="mp-invite-hint" role="status">
                {inviteHint}
              </p>
            ) : null}
            <ul className="mp-lobby-grid">
              {invites.map((invite) => (
                <li key={invite.id} className="mp-lobby-card">
                  <strong>{invite.body || "Party invite"}</strong>
                  <div className="hub-cta-row" style={{ marginTop: "0.75rem" }}>
                    <a
                      href={`vexis://join/${invite.session_id}`}
                      className="vx-cta mp-lobby-join"
                      onClick={() =>
                        setInviteHint(
                          "Opening Vexis… If nothing happens, install the Windows app.",
                        )
                      }
                    >
                      Accept in Vexis
                    </a>
                    <button
                      type="button"
                      className="vx-ghost"
                      disabled={inviteBusy === invite.id}
                      onClick={() => void declineInvite(invite)}
                    >
                      Decline
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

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
              <p className="hub-empty-title">No active co-op sessions</p>
              <p>
                No active co-op sessions right now — launch a game in Vexis for
                Windows to host one.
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
                  lobby.console_system?.trim() ||
                  host?.current_console?.trim() ||
                  null;
                const isNetplay = lobby.join_method === "retroarch_netplay";
                const joinLabel =
                  JOIN_METHOD_LABEL[lobby.join_method] ??
                  lobby.join_method.replace(/_/g, " ");
                return (
                  <li key={lobby.id} className="mp-lobby-card">
                    <div className="mp-lobby-badges">
                      {consoleLabel ? (
                        <span className="mp-lobby-system">{consoleLabel}</span>
                      ) : null}
                      {isNetplay ? (
                        <span className="mp-lobby-system">Netplay</span>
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
                        frameId={host?.avatar_frame}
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
                        <dd>
                          {joinLabel}
                          {isNetplay && lobby.netplay_mode === "relay"
                            ? " · Relay"
                            : ""}
                        </dd>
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
                    <p className="mp-lobby-handoff">
                      Opens the desktop app to match your ROM and join the
                      lobby. Browser play is not available — BYO ROMs only.
                    </p>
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
