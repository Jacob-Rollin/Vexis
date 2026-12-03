import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  AVATAR_SILHOUETTE_SRC,
  detectPadFamily,
  formatSocialError,
  getSession,
  isRealtimePollFallback,
  listDirectMessages,
  listFriends,
  listInboxMessages,
  patchFriendsCacheFromProfileDoc,
  playUiSfx,
  sendDirectMessage,
  sendSessionInvite,
  subscribeMessages,
  subscribeProfiles,
  type AuthSession,
  type Message,
  type PadFamily,
} from "@retro-gaming/shared";
import { getAppwrite } from "../lib/appwrite";
import { friendAvatarSrc } from "../lib/avatars";
import { loadQuickChatSlots } from "../lib/quickChat";
import OnScreenKeyboard, { type OskTarget } from "../components/OnScreenKeyboard";

type OverlayState = {
  gameTitle: string;
  netplay: boolean;
  canInvite: boolean;
  sessionId: string | null;
  partyHint: string | null;
  canSaveLoad?: boolean;
  coverArtUrl?: string | null;
  consoleSystem?: string | null;
};

type FriendRow = {
  userId: string;
  label: string;
  status: string;
  avatarUrl?: string | null;
};

type StateSlot = {
  slot: number;
  exists: boolean;
  mtimeMs: number | null;
};

type InboxPeek = {
  peerUserId: string;
  label: string;
  body: string;
  createdAt: string;
  avatarUrl?: string | null;
  status?: string;
};

type View =
  | "menu"
  | "save"
  | "load"
  | "save-overwrite"
  | "friends"
  | "friend-dm"
  | "invite";

const SLOT_COUNT = 3;
const QUICK_REPLY_COUNT = 4;

/**
 * Steam-style in-game Guide overlay — sits over borderless RetroArch.
 * A/Confirm · B/Back or Resume · D-pad navigate. UI-only — never opens RA menu.
 */
export default function GameOverlayApp() {
  const [state, setState] = useState<OverlayState | null>(null);
  const [view, setView] = useState<View>("menu");
  const [status, setStatus] = useState<string | null>(null);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [inbox, setInbox] = useState<InboxPeek[]>([]);
  const [dmPeer, setDmPeer] = useState<FriendRow | null>(null);
  const [dmMessages, setDmMessages] = useState<Message[]>([]);
  const [slots, setSlots] = useState<StateSlot[]>([]);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [focusIdx, setFocusIdx] = useState(0);
  /** Slot pending Yes/No overwrite confirm (controller-friendly). */
  const [overwriteSlot, setOverwriteSlot] = useState<number | null>(null);
  /** In-flight save — keep pad responsive, show progress, block double-save. */
  const [savingSlot, setSavingSlot] = useState<number | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [oskTarget, setOskTarget] = useState<OskTarget | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const draftInputRef = useRef<HTMLInputElement>(null);
  const focusIdxRef = useRef(0);
  focusIdxRef.current = focusIdx;
  const savingRef = useRef(false);

  const quickReplies = useMemo(() => {
    if (!session) return [];
    return loadQuickChatSlots(session.user.$id).slice(0, QUICK_REPLY_COUNT);
  }, [session]);

  /** Fresh Guide open — land on first action. */
  const focusFirstAction = useCallback(() => {
    setFocusIdx(0);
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

  /** Focus-capture burst / re-foreground — keep nested idx, reassert OS focus. */
  const reassertFocus = useCallback(() => {
    try {
      void navigator.getGamepads?.();
    } catch {
      /* ignore */
    }
    requestAnimationFrame(() => {
      const els = listRef.current?.querySelectorAll<HTMLElement>(
        "[data-console-focus]",
      );
      const el = els?.[focusIdxRef.current] ?? els?.[0];
      el?.focus({ preventScroll: true });
    });
  }, []);

  const refreshSlots = useCallback(async () => {
    try {
      const next = await window.retroConsole?.overlay?.listStateSlots?.();
      setSlots(Array.isArray(next) ? next : []);
    } catch {
      setSlots([]);
    }
  }, []);

  useEffect(() => {
    const unsub = window.retroConsole?.overlay?.onState?.((next) => {
      setState(next);
      setView("menu");
      setStatus(null);
      setDmPeer(null);
      setDmMessages([]);
      setComposeOpen(false);
      setDraft("");
      setOskTarget(null);
      setFocusIdx(0);
      focusFirstAction();
      void refreshSlots();
    });
    const unsubSync = window.retroConsole?.overlay?.onSync?.((next) => {
      setState(next);
      reassertFocus();
    });
    const unsubFocus = window.retroConsole?.overlay?.onFocusCapture?.(() => {
      reassertFocus();
    });
    void window.retroConsole?.overlay?.getState?.().then((s) => {
      if (s) setState(s);
    });
    void refreshSlots();
    const onWinFocus = () => reassertFocus();
    window.addEventListener("focus", onWinFocus);
    return () => {
      unsub?.();
      unsubSync?.();
      unsubFocus?.();
      window.removeEventListener("focus", onWinFocus);
    };
  }, [focusFirstAction, reassertFocus, refreshSlots]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const clients = getAppwrite();
      if (!clients) return;
      try {
        const s = await getSession(clients);
        if (!cancelled) {
          setSession(s);
          void window.retroConsole?.session?.setVexisUser?.(s.user.$id);
        }
      } catch {
        if (!cancelled) setSession(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const mapAcceptedFriends = useCallback(
    (
      rows: Awaited<ReturnType<typeof listFriends>>,
    ): FriendRow[] =>
      rows
        .filter((r) => r.friendship.status === "accepted")
        .map((r) => ({
          userId: r.peerUserId,
          label:
            r.peer?.display_name ||
            r.peer?.username ||
            r.peerUserId.slice(0, 8),
          status: r.peer?.status || "offline",
          avatarUrl: r.peer?.avatar_url ?? null,
        })),
    [],
  );

  const loadFriends = useCallback(async () => {
    const clients = getAppwrite();
    if (!clients || !session) {
      setFriends([]);
      return;
    }
    try {
      const rows = await listFriends(clients, session.user.$id);
      setFriends(mapAcceptedFriends(rows));
    } catch {
      setFriends([]);
    }
  }, [mapAcceptedFriends, session]);

  const loadInbox = useCallback(async () => {
    const clients = getAppwrite();
    if (!clients || !session) {
      setInbox([]);
      return;
    }
    try {
      const msgs = await listInboxMessages(clients, session.user.$id, 8);
      const friendMap = new Map(friends.map((f) => [f.userId, f]));
      const seen = new Set<string>();
      const peeks: InboxPeek[] = [];
      for (const m of msgs) {
        const peer = m.sender_id;
        if (!peer || peer === session.user.$id || seen.has(peer)) continue;
        seen.add(peer);
        const friend = friendMap.get(peer);
        peeks.push({
          peerUserId: peer,
          label: friend?.label || peer.slice(0, 8),
          body: (m.body || "").slice(0, 72),
          createdAt: m.created_at || "",
          avatarUrl: friend?.avatarUrl ?? null,
          status: friend?.status || "offline",
        });
        if (peeks.length >= 3) break;
      }
      setInbox(peeks);
    } catch {
      setInbox([]);
    }
  }, [session, friends]);

  const openFriendDm = useCallback(
    async (friend: FriendRow) => {
      setDmPeer(friend);
      setView("friend-dm");
      setStatus(null);
      setDmMessages([]);
      const clients = getAppwrite();
      if (!clients || !session) return;
      try {
        const msgs = await listDirectMessages(
          clients,
          session.user.$id,
          friend.userId,
        );
        setDmMessages(msgs.slice(-12));
      } catch {
        setDmMessages([]);
      }
    },
    [session],
  );

  useEffect(() => {
    if (view === "invite" || view === "friends" || view === "menu") {
      void loadFriends();
    }
  }, [view, loadFriends]);

  useEffect(() => {
    if (view === "friends") void loadInbox();
  }, [view, loadInbox]);

  useEffect(() => {
    if (view === "save" || view === "load") void refreshSlots();
  }, [view, refreshSlots]);

  // Keep Friends / presence fresh while Guide stays open (Realtime + poll fallback).
  useEffect(() => {
    if (view !== "friends" && view !== "friend-dm" && view !== "invite") {
      return;
    }
    const clients = getAppwrite();
    if (!clients || !session) return;
    const unsubProfiles = subscribeProfiles(clients, (event) => {
      if (isRealtimePollFallback(event)) {
        void loadFriends();
        return;
      }
      const patched = patchFriendsCacheFromProfileDoc(event.payload);
      if (patched) {
        setFriends(mapAcceptedFriends(patched));
        return;
      }
      void loadFriends();
    });
    const unsubMessages =
      view === "friends" || view === "friend-dm"
        ? subscribeMessages(clients, () => {
            void loadInbox();
            if (view === "friend-dm" && dmPeer) {
              void listDirectMessages(
                clients,
                session.user.$id,
                dmPeer.userId,
              ).then((msgs) => setDmMessages(msgs.slice(-12)))
                .catch(() => undefined);
            }
          })
        : null;
    return () => {
      unsubProfiles();
      unsubMessages?.();
    };
  }, [view, session, loadFriends, loadInbox, dmPeer, mapAcceptedFriends]);

  const menuItems = buildMenuItems(state);
  const sortedFriends = useMemo(() => {
    const rank = (s: string) =>
      s === "in_game" ? 0 : s === "online" ? 1 : 2;
    return [...friends].sort((a, b) => {
      const d = rank(a.status) - rank(b.status);
      if (d !== 0) return d;
      return a.label.localeCompare(b.label);
    });
  }, [friends]);

  /** Friends sheet rows exclude inbox peeks so the same peer is not two focus targets. */
  const friendsSheetRows = useMemo(() => {
    const inboxIds = new Set(inbox.map((p) => p.peerUserId));
    return sortedFriends.filter((f) => !inboxIds.has(f.userId));
  }, [sortedFriends, inbox]);

  /** No Back rows in body — B layers chat → friends → pause → close. */
  const friendsFocusCount = inbox.length + friendsSheetRows.length;
  // Quick replies (≤4) · Type Custom · optional Invite Co-Op
  const friendDmFocusCount =
    quickReplies.length +
    1 +
    (state?.netplay && state.canInvite && state.sessionId ? 1 : 0);

  const focusCount = (() => {
    if (view === "menu") return Math.max(menuItems.length, 1);
    if (view === "save" || view === "load") return SLOT_COUNT;
    if (view === "save-overwrite") return 2; /* Yes · No */
    if (view === "invite") return Math.max(sortedFriends.length, 1);
    if (view === "friends") return Math.max(friendsFocusCount, 1);
    if (view === "friend-dm") return Math.max(friendDmFocusCount, 1);
    return 1;
  })();

  const bladeExpanded = view === "friend-dm" && Boolean(dmPeer);

  useEffect(() => {
    setFocusIdx(0);
    // Snap DOM focus to the top row when entering Save / Load / overwrite.
    if (view === "save" || view === "load" || view === "save-overwrite") {
      requestAnimationFrame(() => {
        const el = listRef.current?.querySelectorAll<HTMLElement>(
          "[data-console-focus]",
        )?.[0];
        el?.focus({ preventScroll: true });
      });
    }
    // Intentionally omit slots — save/load refresh must not yank focus mid-list.
  }, [view, menuItems.length, friends.length, inbox.length]);

  const goBack = useCallback(() => {
    if (savingRef.current) return;
    playUiSfx("back");
    if (view === "save-overwrite") {
      setOverwriteSlot(null);
      setView("save");
      return;
    }
    if (view === "friend-dm") {
      if (composeOpen || oskTarget) {
        setComposeOpen(false);
        setOskTarget(null);
        setDraft("");
        return;
      }
      setView("friends");
      setDmPeer(null);
      setDmMessages([]);
      return;
    }
    if (
      view === "invite" ||
      view === "friends" ||
      view === "save" ||
      view === "load"
    ) {
      setView("menu");
      return;
    }
    playUiSfx("guideClose");
    void window.retroConsole?.overlay?.resume?.();
  }, [view, composeOpen, oskTarget]);

  const openComposeWithOsk = useCallback(() => {
    setComposeOpen(true);
    setDraft("");
    playUiSfx("confirm");
    window.requestAnimationFrame(() => {
      const el = draftInputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      setOskTarget({ id: "overlay-dm-compose", element: el });
    });
  }, []);

  const sendCustomDraft = useCallback(async () => {
    const body = draft.trim();
    if (!body || !dmPeer || !session) return;
    const clients = getAppwrite();
    if (!clients) {
      setStatus("Cloud unavailable — message from Friends after Resume.");
      playUiSfx("back");
      return;
    }
    try {
      playUiSfx("confirm");
      await sendDirectMessage(clients, session.user.$id, dmPeer.userId, body);
      setStatus(`Sent to ${dmPeer.label}`);
      const msgs = await listDirectMessages(
        clients,
        session.user.$id,
        dmPeer.userId,
      );
      setDmMessages(msgs.slice(-12));
      setDraft("");
      setComposeOpen(false);
      setOskTarget(null);
      playUiSfx("launch");
    } catch (err) {
      setStatus(formatSocialError(err, "Could not send message."));
      playUiSfx("back");
    }
  }, [draft, dmPeer, session]);

  const runSave = useCallback(
    async (idx: number) => {
      if (savingRef.current) return;
      savingRef.current = true;
      setSavingSlot(idx);
      setStatus(`Saving to slot ${idx + 1}…`);
      playUiSfx("confirm");
      try {
        const result = await window.retroConsole?.overlay?.saveState?.(idx);
        setStatus(result?.message ?? "Save sent.");
        if (result?.slots?.length) setSlots(result.slots);
        else await refreshSlots();
        if (result?.ok) playUiSfx("launch");
        else playUiSfx("back");
      } finally {
        savingRef.current = false;
        setSavingSlot(null);
        setOverwriteSlot(null);
        if (view === "save-overwrite") setView("save");
      }
    },
    [refreshSlots, view],
  );

  const activate = useCallback(
    async (idx: number) => {
      if (view === "save-overwrite") {
        if (idx === 0 && overwriteSlot != null) {
          await runSave(overwriteSlot);
          return;
        }
        playUiSfx("back");
        setOverwriteSlot(null);
        setView("save");
        return;
      }

      if (view === "save") {
        if (idx >= SLOT_COUNT) return;
        if (savingRef.current) return;
        const existing = slots.find((s) => s.slot === idx);
        if (existing?.exists) {
          playUiSfx("confirm");
          setOverwriteSlot(idx);
          setView("save-overwrite");
          setStatus(null);
          return;
        }
        await runSave(idx);
        return;
      }

      if (view === "load") {
        if (idx >= SLOT_COUNT) return;
        const slot = slots.find((s) => s.slot === idx) ?? {
          slot: idx,
          exists: false,
          mtimeMs: null,
        };
        if (!slot.exists) {
          setStatus(`Slot ${idx + 1} is empty.`);
          playUiSfx("back");
          return;
        }
        playUiSfx("confirm");
        const result = await window.retroConsole?.overlay?.loadState?.(idx);
        setStatus(result?.message ?? "Load sent.");
        if (result?.slots?.length) setSlots(result.slots);
        else void refreshSlots();
        if (result?.ok) playUiSfx("launch");
        else playUiSfx("back");
        return;
      }

      if (view === "friends") {
        if (idx < inbox.length) {
          const peek = inbox[idx];
          if (!peek) return;
          const friend =
            sortedFriends.find((f) => f.userId === peek.peerUserId) ?? {
              userId: peek.peerUserId,
              label: peek.label,
              status: peek.status || "offline",
              avatarUrl: peek.avatarUrl ?? null,
            };
          playUiSfx("confirm");
          void openFriendDm(friend);
          return;
        }
        const friendIdx = idx - inbox.length;
        if (friendIdx < friendsSheetRows.length) {
          playUiSfx("confirm");
          void openFriendDm(friendsSheetRows[friendIdx]!);
          return;
        }
        return;
      }

      if (view === "friend-dm") {
        if (!dmPeer || !session) return;
        const clients = getAppwrite();
        const canInvite =
          Boolean(state?.netplay && state.canInvite && state.sessionId);
        if (idx < quickReplies.length) {
          const body = quickReplies[idx];
          if (!body || !clients) {
            setStatus(
              clients
                ? "Empty quick reply."
                : "Cloud unavailable — message from Friends after Resume.",
            );
            playUiSfx("back");
            return;
          }
          try {
            playUiSfx("confirm");
            await sendDirectMessage(
              clients,
              session.user.$id,
              dmPeer.userId,
              body,
            );
            setStatus(`Sent to ${dmPeer.label}`);
            const msgs = await listDirectMessages(
              clients,
              session.user.$id,
              dmPeer.userId,
            );
            setDmMessages(msgs.slice(-12));
            playUiSfx("launch");
          } catch (err) {
            setStatus(formatSocialError(err, "Could not send message."));
            playUiSfx("back");
          }
          return;
        }
        const typeIdx = quickReplies.length;
        if (idx === typeIdx) {
          openComposeWithOsk();
          return;
        }
        if (canInvite && idx === typeIdx + 1) {
          if (!clients || !state?.sessionId) {
            setStatus("Cloud unavailable — invite from Friends after Resume.");
            playUiSfx("back");
            return;
          }
          try {
            playUiSfx("confirm");
            await sendSessionInvite(clients, {
              hostId: session.user.$id,
              inviteeId: dmPeer.userId,
              sessionId: state.sessionId,
              body: `Join me in ${state.gameTitle || "a co-op session"}!`,
            });
            setStatus(`Invited ${dmPeer.label}`);
            playUiSfx("launch");
          } catch (err) {
            setStatus(formatSocialError(err, "Could not send invite."));
            playUiSfx("back");
          }
          return;
        }
        return;
      }

      if (view === "invite") {
        if (idx >= sortedFriends.length) return;
        const friend = sortedFriends[idx];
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
      if (item.id === "save") {
        setOverwriteSlot(null);
        setView("save");
        setStatus(null);
        setFocusIdx(0);
        void refreshSlots();
        return;
      }
      if (item.id === "load") {
        setView("load");
        setStatus(null);
        setFocusIdx(0);
        void refreshSlots();
        return;
      }
      if (item.id === "friends") {
        setView("friends");
        setStatus(null);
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
    [
      view,
      friends,
      sortedFriends,
      friendsSheetRows,
      inbox,
      state,
      session,
      menuItems,
      slots,
      overwriteSlot,
      dmPeer,
      quickReplies,
      goBack,
      openFriendDm,
      openComposeWithOsk,
      refreshSlots,
      runSave,
    ],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (oskTarget) return;
      if (e.key === "Escape" || e.key === "Backspace") {
        e.preventDefault();
        if (view !== "menu") {
          goBack();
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
      if (
        (e.key === "x" || e.key === "X") &&
        view === "friend-dm" &&
        focusIdxRef.current === quickReplies.length
      ) {
        e.preventDefault();
        openComposeWithOsk();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, focusCount, activate, goBack, oskTarget, quickReplies.length, openComposeWithOsk]);

  useEffect(() => {
    let raf = 0;
    let prevA = false;
    let prevB = false;
    let prevX = false;
    let prevUp = false;
    let prevDown = false;
    let prevCombo = false;
    let prevGuide = false;
    let cool = 0;
    let seeded = false;
    const seedFromPad = (pad: Gamepad) => {
      prevA = Boolean(pad.buttons[0]?.pressed);
      prevB = Boolean(pad.buttons[1]?.pressed);
      prevX = Boolean(pad.buttons[2]?.pressed);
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
        if (!seeded) {
          seedFromPad(pad);
          raf = window.requestAnimationFrame(tick);
          return;
        }
        const a = Boolean(pad.buttons[0]?.pressed);
        const b = Boolean(pad.buttons[1]?.pressed);
        const x = Boolean(pad.buttons[2]?.pressed);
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

        if (oskTarget) {
          prevA = a;
          prevB = b;
          prevX = x;
          prevUp = up;
          prevDown = down;
          prevCombo = combo;
          prevGuide = guide;
          raf = window.requestAnimationFrame(tick);
          return;
        }

        if ((guide && !prevGuide) || (combo && !prevCombo)) {
          // Main owns Guide / Start+Select toggle (debounced vs XInput) —
          // never call resume here or toggle can bounce-reopen after hide.
          playUiSfx("guideClose");
          void window.retroConsole?.overlay?.toggleGuide?.();
          prevCombo = combo;
          prevGuide = guide;
          prevA = a;
          prevB = b;
          prevX = x;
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
          prevX = x;
          prevUp = up;
          prevDown = down;
          raf = window.requestAnimationFrame(tick);
          return;
        }

        if (a && !prevA) void activate(focusIdxRef.current);
        if (
          x &&
          !prevX &&
          view === "friend-dm" &&
          focusIdxRef.current === quickReplies.length
        ) {
          openComposeWithOsk();
        }
        if (b && !prevB) {
          if (view !== "menu") {
            goBack();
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
        prevX = x;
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
  }, [
    view,
    focusCount,
    activate,
    goBack,
    oskTarget,
    quickReplies.length,
    openComposeWithOsk,
  ]);

  useEffect(() => {
    const el = listRef.current?.querySelectorAll<HTMLElement>(
      "[data-console-focus]",
    )[focusIdx];
    el?.focus({ preventScroll: true });
  }, [focusIdx, view, menuItems.length, friends.length, slots.length, inbox.length]);

  const onlineCount = friends.filter(
    (f) => f.status === "online" || f.status === "in_game",
  ).length;

  const promptBack =
    view === "menu"
      ? "Resume"
      : view === "friend-dm"
        ? "Friends"
        : view === "save-overwrite"
          ? "Cancel"
          : "Pause";
  const typeCustomFocused =
    view === "friend-dm" && focusIdx === quickReplies.length;
  const consoleLabel = (state?.consoleSystem || "").trim() || null;
  const padFamily: PadFamily = detectPadFamily(
    navigator.getGamepads?.()?.find(Boolean) ?? null,
  );
  const canInviteNow = Boolean(
    state?.netplay && state.canInvite && state.sessionId,
  );

  if (!state) {
    return (
      <div className="game-overlay-root">
        <div className="game-overlay-scrim" />
        <div className="game-overlay-panel">
          <div className="game-overlay-panel-body">
            <p className="game-overlay-paused-pill" aria-hidden>
              Paused
            </p>
            <p className="game-overlay-kicker">Vexis Guide</p>
            <p className="text-sm text-console-muted">Loading…</p>
          </div>
        </div>
      </div>
    );
  }

  const listArgs = {
    view,
    menuItems,
    focusIdx,
    slots,
    overwriteSlot,
    savingSlot,
    friends,
    sortedFriends,
    friendsSheetRows,
    inbox,
    quickReplies,
    onlineCount,
    canInvite: canInviteNow,
    composeOpen,
    draft,
    setDraft,
    draftInputRef,
    sendCustomDraft,
    activate,
    setFocusIdx,
  };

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
      <div
        className={`game-overlay-panel${bladeExpanded ? " is-expanded" : ""}`}
        role="dialog"
        aria-label="Guide"
      >
        <div className="game-overlay-panel-body">
          <p className="game-overlay-paused-pill" aria-live="polite">
            Paused
          </p>
          {view === "menu" ? (
            <div className="game-overlay-game">
              <div className="game-overlay-thumb" aria-hidden>
                {state.coverArtUrl ? (
                  <img src={state.coverArtUrl} alt="" />
                ) : (
                  <div className="game-overlay-thumb-fallback">
                    {(consoleLabel || "GAME").slice(0, 4)}
                  </div>
                )}
              </div>
              <div className="game-overlay-game-meta">
                <p className="game-overlay-kicker">Vexis Guide</p>
                <h1 className="game-overlay-title">
                  {state.gameTitle || "Now playing"}
                </h1>
                <p className="game-overlay-party">
                  {[
                    consoleLabel,
                    state.netplay
                      ? state.partyHint ||
                        `Netplay · ${onlineCount} friend${onlineCount === 1 ? "" : "s"} online`
                      : "Local session",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </div>
          ) : bladeExpanded ? null : (
            <>
              <p className="game-overlay-kicker">Vexis Guide</p>
              <h1 className="game-overlay-title">
                {viewTitle(view, state, dmPeer)}
              </h1>
              <p className="game-overlay-party">
                {viewSubtitle(view, onlineCount, dmPeer, overwriteSlot)}
              </p>
            </>
          )}

          {status && !bladeExpanded ? (
            <p className="game-overlay-status" role="status">
              {status}
            </p>
          ) : null}

          {bladeExpanded && dmPeer ? (
            <div className="game-overlay-two-pane">
              <div className="game-overlay-pane-list" aria-label="Friends">
                <p className="game-overlay-pane-kicker">Friends</p>
                <div className="game-overlay-list">
                  {[...inbox, ...friendsSheetRows].length === 0 ? (
                    <p className="game-overlay-party">No friends yet.</p>
                  ) : (
                    <>
                      {inbox.map((peek) => {
                        const selected = peek.peerUserId === dmPeer.userId;
                        return (
                          <button
                            key={`pane-inbox-${peek.peerUserId}`}
                            type="button"
                            className={`system-power-item console-focusable game-overlay-friend-row-btn${
                              selected ? " is-selected" : ""
                            }`}
                            tabIndex={-1}
                            onClick={() => {
                              const friend =
                                sortedFriends.find(
                                  (f) => f.userId === peek.peerUserId,
                                ) ?? {
                                  userId: peek.peerUserId,
                                  label: peek.label,
                                  status: peek.status || "offline",
                                  avatarUrl: peek.avatarUrl ?? null,
                                };
                              playUiSfx("confirm");
                              void openFriendDm(friend);
                            }}
                          >
                            <span className="game-overlay-friend-row">
                              <FriendAvatar
                                avatarUrl={peek.avatarUrl}
                                status={peek.status || "offline"}
                              />
                              <span className="game-overlay-friend-copy">
                                <span className="system-power-item-label">
                                  {peek.label}
                                </span>
                                <span className="system-power-item-meta">
                                  Recent · {peek.body || "Message"}
                                </span>
                              </span>
                            </span>
                          </button>
                        );
                      })}
                      {friendsSheetRows.map((f) => (
                        <button
                          key={`pane-friend-${f.userId}`}
                          type="button"
                          className={`system-power-item console-focusable game-overlay-friend-row-btn${
                            f.userId === dmPeer.userId ? " is-selected" : ""
                          }`}
                          tabIndex={-1}
                          onClick={() => {
                            playUiSfx("confirm");
                            void openFriendDm(f);
                          }}
                        >
                          <span className="game-overlay-friend-row">
                            <FriendAvatar
                              avatarUrl={f.avatarUrl}
                              status={f.status}
                            />
                            <span className="game-overlay-friend-copy">
                              <span className="system-power-item-label">
                                {f.label}
                              </span>
                              <span className="system-power-item-meta">
                                <span
                                  className={`friend-status-pill status-${f.status}`}
                                >
                                  {friendStatusLabel(f.status)}
                                </span>
                              </span>
                            </span>
                          </span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              </div>
              <div className="game-overlay-pane-chat" aria-label="Chat">
                <p className="game-overlay-pane-kicker">Chat</p>
                <h1 className="game-overlay-title">{dmPeer.label}</h1>
                <p className="game-overlay-party">
                  {viewSubtitle("friend-dm", onlineCount, dmPeer)}
                </p>
                {status ? (
                  <p className="game-overlay-status" role="status">
                    {status}
                  </p>
                ) : null}
                {dmMessages.length > 0 ? (
                  <ul
                    className="game-overlay-dm-log"
                    aria-label="Recent messages"
                  >
                    {dmMessages.map((m) => {
                      const mine = m.sender_id === session?.user.$id;
                      return (
                        <li
                          key={m.id}
                          className={`game-overlay-dm-row ${mine ? "is-mine" : "is-theirs"}`}
                        >
                          <span className="game-overlay-dm-bubble">
                            {m.body}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="game-overlay-party">
                    Quick reply or Type Custom with X.
                  </p>
                )}
                <div
                  className="game-overlay-list game-overlay-qr-host"
                  ref={listRef}
                >
                  {renderList({ ...listArgs, view: "friend-dm" })}
                </div>
              </div>
            </div>
          ) : (
            <div
              className={`game-overlay-list${view === "friend-dm" ? " game-overlay-qr-host" : ""}`}
              ref={listRef}
            >
              {renderList(listArgs)}
            </div>
          )}
        </div>

        <div className="game-overlay-footer" aria-hidden>
          <span>
            <strong>A</strong> Confirm
          </span>
          <span>
            <strong>B</strong> {promptBack}
          </span>
          {view === "friend-dm" ? (
            <span>
              <strong>X</strong> Type Custom
            </span>
          ) : null}
          <span>
            <strong>D-pad</strong> Move
          </span>
          <span>
            <strong>Guide</strong> Close
          </span>
        </div>
      </div>

      {oskTarget ? (
        <OnScreenKeyboard
          target={oskTarget}
          padFamily={padFamily}
          onChange={setDraft}
          onClose={() => {
            setOskTarget(null);
            window.requestAnimationFrame(() => {
              draftInputRef.current?.focus({ preventScroll: true });
            });
          }}
        />
      ) : null}
    </div>
  );
}

function viewTitle(
  view: View,
  state: OverlayState,
  dmPeer: FriendRow | null,
): string {
  if (view === "save") return "Save state";
  if (view === "save-overwrite") return "Overwrite save?";
  if (view === "load") return "Load state";
  if (view === "friends") return "Friends";
  if (view === "friend-dm") return dmPeer?.label || "Message";
  if (view === "invite") return "Invite Co-Op";
  return state.gameTitle || "Now playing";
}

function viewSubtitle(
  view: View,
  onlineCount: number,
  dmPeer: FriendRow | null,
  overwriteSlot?: number | null,
): string {
  if (view === "save") return "Writes to your Vexis user save folder";
  if (view === "save-overwrite") {
    const n = (overwriteSlot ?? 0) + 1;
    return `Slot ${n} already has a save · replace it?`;
  }
  if (view === "load") return "Restore a slot for this game";
  if (view === "friends") {
    return `${onlineCount} online · recent messages · quick reply`;
  }
  if (view === "friend-dm") {
    return dmPeer
      ? `${dmPeer.status} · quick reply${dmPeer.status === "in_game" ? " · playing" : ""}`
      : "Quick reply";
  }
  if (view === "invite") return "Send a co-op invite to a friend";
  return "";
}

function formatSlotMeta(
  slot: StateSlot | undefined,
  mode: "save" | "load",
  savingSlot: number | null,
) {
  if (mode === "save" && savingSlot != null && slot?.slot === savingSlot) {
    return "Saving…";
  }
  // exists alone is enough — never show Empty when the probe found a file.
  if (!slot?.exists) {
    return "Empty";
  }
  if (slot.mtimeMs == null) {
    return mode === "load" ? "Ready" : "Saved · A to overwrite";
  }
  try {
    const d = new Date(slot.mtimeMs);
    const stamp = d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    return mode === "save" ? `${stamp} · A to overwrite` : stamp;
  } catch {
    return mode === "save" ? "Saved · A to overwrite" : "Saved";
  }
}

function friendStatusLabel(status: string): string {
  if (status === "in_game") return "In Game";
  if (status === "online") return "Online";
  if (status === "away") return "Away";
  return "Offline";
}

function FriendAvatar({
  avatarUrl,
  status,
}: {
  avatarUrl?: string | null;
  status: string;
}) {
  const src = friendAvatarSrc(avatarUrl);
  return (
    <div className="game-overlay-friend-avatar" aria-hidden>
      <div
        className={`console-avatar is-circle friend-avatar-ring status-${status}`}
        data-status={status}
      >
        <img
          src={src}
          alt=""
          onError={(e) => {
            const el = e.currentTarget;
            if (el.dataset.avatarFallback === "1") return;
            el.dataset.avatarFallback = "1";
            el.src = AVATAR_SILHOUETTE_SRC;
          }}
        />
      </div>
    </div>
  );
}

function renderList(args: {
  view: View;
  menuItems: ReturnType<typeof buildMenuItems>;
  focusIdx: number;
  slots: StateSlot[];
  overwriteSlot: number | null;
  savingSlot: number | null;
  friends: FriendRow[];
  sortedFriends: FriendRow[];
  friendsSheetRows: FriendRow[];
  inbox: InboxPeek[];
  quickReplies: string[];
  onlineCount: number;
  canInvite: boolean;
  composeOpen: boolean;
  draft: string;
  setDraft: (v: string) => void;
  draftInputRef: RefObject<HTMLInputElement | null>;
  sendCustomDraft: () => void | Promise<void>;
  activate: (idx: number) => void | Promise<void>;
  setFocusIdx: (i: number) => void;
}) {
  const {
    view,
    menuItems,
    focusIdx,
    slots,
    overwriteSlot,
    savingSlot,
    sortedFriends,
    friendsSheetRows,
    inbox,
    quickReplies,
    onlineCount,
    canInvite,
    composeOpen,
    draft,
    setDraft,
    draftInputRef,
    sendCustomDraft,
    activate,
    setFocusIdx,
  } = args;

  if (view === "menu") {
    return menuItems.map((item, i) => (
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
        <span className="system-power-item-label">
          {item.label}
          {item.id === "friends" && onlineCount > 0 ? (
            <span className="game-overlay-online-pill">
              {onlineCount} online
            </span>
          ) : null}
        </span>
        <span className="system-power-item-meta">{item.meta}</span>
      </button>
    ));
  }

  if (view === "save-overwrite") {
    const n = (overwriteSlot ?? 0) + 1;
    return [
      <button
        key="overwrite-yes"
        type="button"
        className={`system-power-item console-focusable${
          focusIdx === 0 ? " is-focused" : ""
        }`}
        data-console-focus="overlay-overwrite-yes"
        tabIndex={0}
        disabled={savingSlot != null}
        onClick={() => void activate(0)}
        onFocus={() => setFocusIdx(0)}
      >
        <span className="system-power-item-label">Yes</span>
        <span className="system-power-item-meta">
          {savingSlot != null
            ? `Saving slot ${n}…`
            : `Replace slot ${n} save`}
        </span>
      </button>,
      <button
        key="overwrite-no"
        type="button"
        className={`system-power-item console-focusable${
          focusIdx === 1 ? " is-focused" : ""
        }`}
        data-console-focus="overlay-overwrite-no"
        tabIndex={0}
        disabled={savingSlot != null}
        onClick={() => void activate(1)}
        onFocus={() => setFocusIdx(1)}
      >
        <span className="system-power-item-label">No</span>
        <span className="system-power-item-meta">Keep existing save</span>
      </button>,
    ];
  }

  if (view === "save" || view === "load") {
    const items = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const slot = slots.find((s) => s.slot === i);
      items.push(
        <button
          key={`slot-${i}`}
          type="button"
          className={`system-power-item console-focusable${
            i === focusIdx ? " is-focused" : ""
          }`}
          data-console-focus={`overlay-${view}-slot-${i}`}
          tabIndex={0}
          disabled={savingSlot != null}
          onClick={() => void activate(i)}
          onFocus={() => setFocusIdx(i)}
        >
          <span className="system-power-item-label">Slot {i + 1}</span>
          <span className="system-power-item-meta">
            {formatSlotMeta(slot, view, savingSlot)}
          </span>
        </button>,
      );
    }
    return items;
  }

  if (view === "friends") {
    const items = [
      ...inbox.map((peek, i) => (
        <button
          key={`inbox-${peek.peerUserId}`}
          type="button"
          className={`system-power-item console-focusable${
            i === focusIdx ? " is-focused" : ""
          }`}
          data-console-focus={`overlay-inbox-${peek.peerUserId}`}
          tabIndex={0}
          onClick={() => void activate(i)}
          onFocus={() => setFocusIdx(i)}
        >
          <span className="game-overlay-friend-row">
            <FriendAvatar
              avatarUrl={peek.avatarUrl}
              status={peek.status || "offline"}
            />
            <span className="game-overlay-friend-copy">
              <span className="system-power-item-label">{peek.label}</span>
              <span className="system-power-item-meta">
                Recent · {peek.body || "Message"}
              </span>
            </span>
          </span>
        </button>
      )),
      ...friendsSheetRows.map((f, i) => {
        const idx = inbox.length + i;
        return (
          <button
            key={f.userId}
            type="button"
            className={`system-power-item console-focusable game-overlay-friend-row-btn${
              idx === focusIdx ? " is-focused" : ""
            }`}
            data-console-focus={`overlay-friend-${f.userId}`}
            tabIndex={0}
            onClick={() => void activate(idx)}
            onFocus={() => setFocusIdx(idx)}
          >
            <span className="game-overlay-friend-row">
              <FriendAvatar avatarUrl={f.avatarUrl} status={f.status} />
              <span className="game-overlay-friend-copy">
                <span className="system-power-item-label">{f.label}</span>
                <span className="system-power-item-meta">
                  <span className={`friend-status-pill status-${f.status}`}>
                    {friendStatusLabel(f.status)}
                  </span>
                  {" · Message"}
                </span>
              </span>
            </span>
          </button>
        );
      }),
    ];
    if (items.length === 0) {
      items.push(
        <div key="empty" className="game-overlay-party" role="status">
          No friends online yet — add friends from the shell Friends tab.
        </div>,
      );
    }
    return items;
  }

  if (view === "friend-dm") {
    const typeIdx = quickReplies.length;
    const items: ReactNode[] = [
      <div key="qr-grid" className="game-overlay-qr-grid">
        {quickReplies.map((text, i) => (
          <button
            key={`qr-${i}`}
            type="button"
            className={`system-power-item console-focusable${
              i === focusIdx ? " is-focused" : ""
            }`}
            data-console-focus={`overlay-dm-qr-${i}`}
            tabIndex={0}
            onClick={() => void activate(i)}
            onFocus={() => setFocusIdx(i)}
          >
            <span className="system-power-item-label">{text}</span>
            <span className="system-power-item-meta">Quick reply</span>
          </button>
        ))}
      </div>,
      <button
        key="type-custom"
        type="button"
        className={`system-power-item console-focusable${
          typeIdx === focusIdx ? " is-focused" : ""
        }`}
        data-console-focus="overlay-dm-type"
        tabIndex={0}
        onClick={() => void activate(typeIdx)}
        onFocus={() => setFocusIdx(typeIdx)}
      >
        <span className="system-power-item-label">Type Custom</span>
        <span className="system-power-item-meta">X · On-screen keyboard</span>
      </button>,
    ];
    if (composeOpen) {
      items.push(
        <form
          key="compose"
          className="game-overlay-compose-wrap"
          onSubmit={(e) => {
            e.preventDefault();
            void sendCustomDraft();
          }}
        >
          <input
            ref={draftInputRef as RefObject<HTMLInputElement>}
            className="game-overlay-compose-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Custom message"
            aria-label="Custom message"
            data-osk="overlay-dm-compose"
            data-osk-submit="true"
            autoComplete="off"
          />
          <button type="submit" className="sr-only">
            Send
          </button>
        </form>,
      );
    }
    if (canInvite) {
      const inviteIdx = typeIdx + 1;
      items.push(
        <button
          key="invite"
          type="button"
          className={`system-power-item console-focusable${
            inviteIdx === focusIdx ? " is-focused" : ""
          }`}
          data-console-focus="overlay-dm-invite"
          tabIndex={0}
          onClick={() => void activate(inviteIdx)}
          onFocus={() => setFocusIdx(inviteIdx)}
        >
          <span className="system-power-item-label">Invite Co-Op</span>
          <span className="system-power-item-meta">Send co-op invite</span>
        </button>,
      );
    }
    return items;
  }

  // invite — same presence sort as Friends sheet
  if (sortedFriends.length === 0) {
    return [
      <div key="empty" className="game-overlay-party" role="status">
        No friends to invite yet.
      </div>,
    ];
  }
  return sortedFriends.map((f, i) => (
    <button
      key={f.userId}
      type="button"
      className={`system-power-item console-focusable${
        i === focusIdx ? " is-focused" : ""
      }`}
      data-console-focus={`overlay-invite-friend-${f.userId}`}
      tabIndex={0}
      onClick={() => void activate(i)}
      onFocus={() => setFocusIdx(i)}
    >
      <span className="game-overlay-friend-row">
        <FriendAvatar avatarUrl={f.avatarUrl} status={f.status} />
        <span className="game-overlay-friend-copy">
          <span className="system-power-item-label">{f.label}</span>
          <span className="system-power-item-meta">
            <span className={`friend-status-pill status-${f.status}`}>
              {friendStatusLabel(f.status)}
            </span>
            {" · Invite Co-Op"}
          </span>
        </span>
      </span>
    </button>
  ));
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
  if (state.canSaveLoad !== false) {
    // Omit only when main explicitly reports no savestate roots (non-RA / fail).
    // Undefined → show (older payloads / first paint before sync).
    items.push(
      {
        id: "save",
        label: "Save",
        meta: "Savestate slots · your Vexis account folder",
      },
      {
        id: "load",
        label: "Load",
        meta: "Restore a savestate for this game",
      },
    );
  }
  items.push({
    id: "friends",
    label: "Friends",
    meta: "Online friends · recent DMs · quick reply",
  });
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
      label: "Invite Co-Op",
      meta: "Send a co-op invite to a friend",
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
