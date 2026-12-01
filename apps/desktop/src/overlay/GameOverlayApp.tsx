import { useCallback, useEffect, useRef, useState } from "react";
import {
  formatSocialError,
  getSession,
  listFriends,
  playUiSfx,
  sendSessionInvite,
  type AuthSession,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";

type OverlayState = {
  gameTitle: string;
  netplay: boolean;
  canInvite: boolean;
  sessionId: string | null;
  partyHint: string | null;
};

type FriendRow = {
  userId: string;
  label: string;
  status: string;
};

type View = "menu" | "invite";

/**
 * Steam-style in-game Guide overlay — sits over borderless RetroArch.
 * A/Confirm · B/Resume · D-pad navigate.
 */
export default function GameOverlayApp() {
  const [state, setState] = useState<OverlayState | null>(null);
  const [view, setView] = useState<View>("menu");
  const [status, setStatus] = useState<string | null>(null);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [focusIdx, setFocusIdx] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const focusIdxRef = useRef(0);
  focusIdxRef.current = focusIdx;

  const focusFirstAction = useCallback(() => {
    setFocusIdx(0);
    // Chromium Gamepad API only exposes pads to a focused document. Nudge
    // getGamepads() after OS focus lands so the first A/D-pad press works.
    try {
      void navigator.getGamepads?.();
    } catch {
      /* ignore */
    }
    requestAnimationFrame(() => {
      const el = listRef.current?.querySelectorAll<HTMLElement>(
        "[data-console-focus]",
      )?.[0];
      el?.focus({ preventScroll: true });
    });
  }, []);

  useEffect(() => {
    const unsub = window.retroConsole?.overlay?.onState?.((next) => {
      setState(next);
      setView("menu");
      setStatus(null);
      setFocusIdx(0);
      focusFirstAction();
    });
    const unsubFocus = window.retroConsole?.overlay?.onFocusCapture?.(() => {
      focusFirstAction();
    });
    void window.retroConsole?.overlay?.getState?.().then((s) => {
      if (s) setState(s);
    });
    const onWinFocus = () => focusFirstAction();
    window.addEventListener("focus", onWinFocus);
    return () => {
      unsub?.();
      unsubFocus?.();
      window.removeEventListener("focus", onWinFocus);
    };
  }, [focusFirstAction]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const clients = getAppwrite();
      if (!clients) return;
      try {
        const s = await getSession(clients);
        if (!cancelled) setSession(s);
      } catch {
        if (!cancelled) setSession(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadFriends = useCallback(async () => {
    const clients = getAppwrite();
    if (!clients || !session) {
      setFriends([]);
      return;
    }
    try {
      const rows = await listFriends(clients, session.user.$id);
      const accepted = rows.filter((r) => r.friendship.status === "accepted");
      setFriends(
        accepted.map((r) => ({
          userId: r.peerUserId,
          label:
            r.peer?.display_name ||
            r.peer?.username ||
            r.peerUserId.slice(0, 8),
          status: r.peer?.status || "offline",
        })),
      );
    } catch {
      setFriends([]);
    }
  }, [session]);

  useEffect(() => {
    if (view === "invite") void loadFriends();
  }, [view, loadFriends]);

  // Also refresh a light party status line while on the menu.
  useEffect(() => {
    if (!session || view !== "menu") return;
    void loadFriends();
  }, [session, view, loadFriends]);

  const menuItems = buildMenuItems(state);
  const focusCount =
    view === "menu" ? menuItems.length : Math.max(friends.length + 1, 1);

  useEffect(() => {
    setFocusIdx(0);
  }, [view, menuItems.length, friends.length]);

  const activate = useCallback(
    async (idx: number) => {
      if (view === "invite") {
        if (idx >= friends.length) {
          setView("menu");
          playUiSfx("back");
          return;
        }
        const friend = friends[idx];
        if (!friend || !state?.sessionId || !session) return;
        const clients = getAppwrite();
        if (!clients) {
          setStatus("Cloud unavailable — invite from Friends after Resume.");
          return;
        }
        try {
          playUiSfx("confirm");
          await sendSessionInvite(clients, {
            hostId: session.user.$id,
            inviteeId: friend.userId,
            sessionId: state.sessionId,
            body: `Join me in ${state.gameTitle || "a co-op session"}!`,
          });
          setStatus(`Invited ${friend.label}`);
          playUiSfx("launch");
        } catch (err) {
          setStatus(formatSocialError(err, "Could not send invite."));
          playUiSfx("back");
        }
        return;
      }

      const item = menuItems[idx];
      if (!item) return;
      playUiSfx("confirm");
      if (item.id === "resume") {
        void window.retroConsole?.overlay?.resume?.();
        return;
      }
      if (item.id === "pass") {
        const result = await window.retroConsole?.emulator?.passController?.();
        setStatus(
          result?.message ?? "Press F9 in-game to toggle play/spectate.",
        );
        if (result?.ok) {
          void window.retroConsole?.overlay?.resume?.();
        }
        return;
      }
      if (item.id === "invite") {
        setView("invite");
        setStatus(null);
        return;
      }
      if (item.id === "close") {
        void window.retroConsole?.overlay?.closeGame?.();
      }
    },
    [view, friends, state, session, menuItems],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" || e.key === "Backspace") {
        e.preventDefault();
        if (view === "invite") {
          setView("menu");
          playUiSfx("back");
          return;
        }
        playUiSfx("guideClose");
        void window.retroConsole?.overlay?.resume?.();
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        setFocusIdx((i) => (i + 1) % focusCount);
        playUiSfx("moveDown");
      }
      if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        setFocusIdx((i) => (i - 1 + focusCount) % focusCount);
        playUiSfx("moveUp");
      }
      if (e.key === "Enter") {
        e.preventDefault();
        void activate(focusIdxRef.current);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, focusCount, activate]);

  useEffect(() => {
    let raf = 0;
    let prevA = false;
    let prevB = false;
    let prevUp = false;
    let prevDown = false;
    let prevCombo = false;
    let prevGuide = false;
    let cool = 0;
    let seeded = false;
    const seedFromPad = (pad: Gamepad) => {
      prevA = Boolean(pad.buttons[0]?.pressed);
      prevB = Boolean(pad.buttons[1]?.pressed);
      prevUp =
        Boolean(pad.buttons[12]?.pressed) ||
        Boolean(pad.buttons[14]?.pressed) ||
        (pad.axes[1] ?? 0) < -0.55 ||
        (pad.axes[0] ?? 0) < -0.55;
      prevDown =
        Boolean(pad.buttons[13]?.pressed) ||
        Boolean(pad.buttons[15]?.pressed) ||
        (pad.axes[1] ?? 0) > 0.55 ||
        (pad.axes[0] ?? 0) > 0.55;
      prevCombo =
        Boolean(pad.buttons[8]?.pressed) && Boolean(pad.buttons[9]?.pressed);
      prevGuide = Boolean(pad.buttons[16]?.pressed);
      seeded = true;
    };
    // Re-seed when main steals OS focus so residual Guide/Start edges don't
    // instant-close, and so A/D-pad work after Chromium attaches the pad.
    const onFocusCapture = () => {
      seeded = false;
      try {
        void navigator.getGamepads?.();
      } catch {
        /* ignore */
      }
    };
    window.addEventListener("focus", onFocusCapture);
    const unsubFocusCap = window.retroConsole?.overlay?.onFocusCapture?.(
      onFocusCapture,
    );
    const tick = () => {
      const now = performance.now();
      const pads = navigator.getGamepads?.() ?? [];
      const pad = pads.find(Boolean);
      if (pad) {
        // Seed while Start+Select / Guide may still be held from the open chord
        // so we don't instantly close the overlay on the same press.
        if (!seeded) {
          seedFromPad(pad);
          raf = window.requestAnimationFrame(tick);
          return;
        }
        const a = Boolean(pad.buttons[0]?.pressed);
        const b = Boolean(pad.buttons[1]?.pressed);
        const select = Boolean(pad.buttons[8]?.pressed);
        const start = Boolean(pad.buttons[9]?.pressed);
        const guide = Boolean(pad.buttons[16]?.pressed);
        const combo = select && start;
        const up =
          Boolean(pad.buttons[12]?.pressed) ||
          Boolean(pad.buttons[14]?.pressed) ||
          (pad.axes[1] ?? 0) < -0.55 ||
          (pad.axes[0] ?? 0) < -0.55;
        const down =
          Boolean(pad.buttons[13]?.pressed) ||
          Boolean(pad.buttons[15]?.pressed) ||
          (pad.axes[1] ?? 0) > 0.55 ||
          (pad.axes[0] ?? 0) > 0.55;

        // Guide (primary) / Start+Select (fallback) close — exclusive, no leaks.
        if ((guide && !prevGuide) || (combo && !prevCombo)) {
          playUiSfx("guideClose");
          void window.retroConsole?.overlay?.resume?.();
          prevCombo = combo;
          prevGuide = guide;
          prevA = a;
          prevB = b;
          prevUp = up;
          prevDown = down;
          raf = window.requestAnimationFrame(tick);
          return;
        }
        if (combo || guide) {
          prevCombo = combo;
          prevGuide = guide;
          prevA = a;
          prevB = b;
          prevUp = up;
          prevDown = down;
          raf = window.requestAnimationFrame(tick);
          return;
        }

        if (a && !prevA) void activate(focusIdxRef.current);
        if (b && !prevB) {
          if (view === "invite") {
            setView("menu");
            playUiSfx("back");
          } else {
            playUiSfx("guideClose");
            void window.retroConsole?.overlay?.resume?.();
          }
        }
        if (now > cool) {
          if (down && !prevDown) {
            setFocusIdx((i) => (i + 1) % focusCount);
            playUiSfx("moveDown");
            cool = now + 180;
          }
          if (up && !prevUp) {
            setFocusIdx((i) => (i - 1 + focusCount) % focusCount);
            playUiSfx("moveUp");
            cool = now + 180;
          }
        }
        prevA = a;
        prevB = b;
        prevUp = up;
        prevDown = down;
        prevCombo = combo;
        prevGuide = guide;
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("focus", onFocusCapture);
      unsubFocusCap?.();
    };
  }, [view, focusCount, activate]);

  useEffect(() => {
    const el = listRef.current?.querySelectorAll<HTMLElement>(
      "[data-console-focus]",
    )[focusIdx];
    el?.focus({ preventScroll: true });
  }, [focusIdx, view, menuItems.length, friends.length]);

  const onlineCount = friends.filter(
    (f) => f.status === "online" || f.status === "in_game",
  ).length;

  if (!state) {
    return (
      <div className="game-overlay-root">
        <div className="game-overlay-scrim" />
        <div className="game-overlay-panel">
          <p className="game-overlay-kicker">Vexis Guide</p>
          <p className="text-sm text-console-muted">Loading…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="game-overlay-root">
      <button
        type="button"
        className="game-overlay-scrim"
        aria-label="Resume"
        onClick={() => {
          playUiSfx("guideClose");
          void window.retroConsole?.overlay?.resume?.();
        }}
      />
      <div className="game-overlay-panel" role="dialog" aria-label="Guide">
        <p className="game-overlay-kicker">Vexis Guide</p>
        <h1 className="game-overlay-title">
          {state.gameTitle || "Now playing"}
        </h1>
        <p className="game-overlay-party">
          {state.netplay
            ? state.partyHint ||
              `Netplay · ${onlineCount} friend${onlineCount === 1 ? "" : "s"} online`
            : "Local session"}
        </p>

        {status ? (
          <p className="game-overlay-status" role="status">
            {status}
          </p>
        ) : null}

        <div className="system-power-list" ref={listRef}>
          {view === "menu"
            ? menuItems.map((item, i) => (
                <button
                  key={item.id}
                  type="button"
                  className={`system-power-item console-focusable${item.danger ? " is-danger" : ""}${
                    i === focusIdx ? " is-focused" : ""
                  }`}
                  data-console-focus={`overlay-${item.id}`}
                  tabIndex={0}
                  onClick={() => void activate(i)}
                  onFocus={() => setFocusIdx(i)}
                >
                  <span className="system-power-item-label">{item.label}</span>
                  <span className="system-power-item-meta">{item.meta}</span>
                </button>
              ))
            : [
                ...friends.map((f, i) => (
                  <button
                    key={f.userId}
                    type="button"
                    className={`system-power-item console-focusable${
                      i === focusIdx ? " is-focused" : ""
                    }`}
                    data-console-focus={`overlay-friend-${f.userId}`}
                    tabIndex={0}
                    onClick={() => void activate(i)}
                    onFocus={() => setFocusIdx(i)}
                  >
                    <span className="system-power-item-label">{f.label}</span>
                    <span className="system-power-item-meta">
                      {f.status} · Invite to session
                    </span>
                  </button>
                )),
                <button
                  key="back"
                  type="button"
                  className={`system-power-item console-focusable${
                    focusIdx >= friends.length ? " is-focused" : ""
                  }`}
                  data-console-focus="overlay-invite-back"
                  tabIndex={0}
                  onClick={() => void activate(friends.length)}
                  onFocus={() => setFocusIdx(friends.length)}
                >
                  <span className="system-power-item-label">Back</span>
                  <span className="system-power-item-meta">
                    Return to Guide menu
                  </span>
                </button>,
              ]}
        </div>

        <p className="game-overlay-prompts">
          A Confirm · B {view === "invite" ? "Back" : "Resume"} · D-pad move ·
          Guide close · Start+Select fallback
        </p>
      </div>
    </div>
  );
}

function buildMenuItems(state: OverlayState | null) {
  if (!state) return [];
  const items: Array<{
    id: string;
    label: string;
    meta: string;
    danger?: boolean;
  }> = [
    {
      id: "resume",
      label: "Resume",
      meta: "Dismiss overlay · return to game",
    },
  ];
  if (state.netplay) {
    items.push({
      id: "pass",
      label: "Pass controller",
      meta: "Toggle play ↔ spectate (friend Pass controller to take over)",
    });
  }
  if (state.netplay && state.canInvite && state.sessionId) {
    items.push({
      id: "invite",
      label: "Invite to party",
      meta: "Send a session invite to a friend",
    });
  }
  items.push({
    id: "close",
    label: "Close game",
    meta: "Quit RetroArch · return to Vexis",
    danger: true,
  });
  return items;
}
