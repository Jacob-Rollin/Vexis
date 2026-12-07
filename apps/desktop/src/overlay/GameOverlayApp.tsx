import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import {
  AVATAR_SILHOUETTE_SRC,
  authSessionFromConvexProfile,
  detectPadFamily,
  formatSocialError,
  mapConvexProfile,
  MedalBadge,
  playUiSfx,
  presenceChromeLabel,
  resolvePresence,
  type AuthSession,
  type ConvexPublicProfile,
  type MedalTier,
  type Message,
  type PadFamily,
  type PresenceProfileFields,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { friendAvatarSrc } from "../lib/avatars";
import { useConvexFriends } from "../hooks/useConvexFriends";
import { loadQuickChatSlots } from "../lib/quickChat";
import OnScreenKeyboard, { type OskTarget } from "../components/OnScreenKeyboard";
import QuickChatRadial from "../components/QuickChatRadial";
import {
  DISPLAY_ASPECT_PRESETS,
  DISPLAY_SHADER_PRESETS,
  normalizeDisplayAspectPreset,
  normalizeDisplayShaderPreset,
  type DisplayAspectPresetId,
  type DisplayShaderPresetId,
} from "../lib/displayPresets";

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
  /** Presence fields for last-online chrome (from peer profile). */
  presence?: PresenceProfileFields | null;
};

type StateSlot = {
  slot: number;
  exists: boolean;
  mtimeMs: number | null;
  thumbDataUrl?: string | null;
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
  | "load-hardcore-warn"
  | "display"
  | "friends"
  | "friend-dm"
  | "invite";

const SLOT_COUNT = 3;

/** Friend DM focus rows: Quick Chat · Type Custom · optional Invite. */
const OVERLAY_DM_QUICK_CHAT = 0;
const OVERLAY_DM_TYPE_CUSTOM = 1;

type OverlayChatToast = {
  id: string;
  fromUserId: string;
  fromName: string;
  body: string;
};

type OverlayMedalToast = {
  id: string;
  medalId: string;
  title: string;
  vxValue: number;
  tier?: MedalTier;
  gameTitle?: string;
  iconName?: string;
};

/** Vertical-only friend-DM focus (no chip grid). */
function moveFriendDmFocus(
  current: number,
  dir: "up" | "down" | "left" | "right",
  totalCount: number,
): number {
  if (dir === "left" || dir === "right") return current;
  if (dir === "up") return current > 0 ? current - 1 : current;
  if (dir === "down") {
    return current + 1 < totalCount ? current + 1 : current;
  }
  return current;
}

/**
 * Steam-style in-game Guide overlay — sits over borderless RetroArch.
 * A/Confirm · B/Back or Resume · D-pad navigate. UI-only — never opens RA menu.
 */
export default function GameOverlayApp() {
  const [state, setState] = useState<OverlayState | null>(null);
  /** True while Guide blade is shown — drop social subs when Resume hides it. */
  const [guideOpen, setGuideOpen] = useState(false);
  const [view, setView] = useState<View>("menu");
  const [status, setStatus] = useState<string | null>(null);
  const [dmPeer, setDmPeer] = useState<FriendRow | null>(null);
  const [slots, setSlots] = useState<StateSlot[]>([]);
  const [session, setSession] = useState<AuthSession | null>(null);
  const [focusIdx, setFocusIdx] = useState(0);
  /** Slot pending Yes/No overwrite confirm (controller-friendly). */
  const [overwriteSlot, setOverwriteSlot] = useState<number | null>(null);
  const [pendingLoadSlot, setPendingLoadSlot] = useState<number | null>(null);
  const [hardcoreArmed, setHardcoreArmed] = useState(false);
  const [shaderPreset, setShaderPreset] = useState<DisplayShaderPresetId>("sharp");
  const [aspectPreset, setAspectPreset] = useState<DisplayAspectPresetId>("original");

  /** In-flight save — keep pad responsive, show progress, block double-save. */
  const [savingSlot, setSavingSlot] = useState<number | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [oskTarget, setOskTarget] = useState<OskTarget | null>(null);
  /** Select focuses the message log so D-pad scrolls older/newer. */
  const [dmLogFocused, setDmLogFocused] = useState(false);
  const [quickChatOpen, setQuickChatOpen] = useState(false);
  const [quickSlots, setQuickSlots] = useState<string[]>([]);
  const [chatToast, setChatToast] = useState<OverlayChatToast | null>(null);
  const [medalToast, setMedalToast] = useState<OverlayMedalToast | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dmLogRef = useRef<HTMLUListElement>(null);
  const draftInputRef = useRef<HTMLInputElement>(null);
  const focusIdxRef = useRef(0);
  focusIdxRef.current = focusIdx;
  const savingRef = useRef(false);
  const stickDmToBottomRef = useRef(true);
  const dmLogFocusedRef = useRef(false);
  dmLogFocusedRef.current = dmLogFocused;
  const quickChatOpenRef = useRef(false);
  quickChatOpenRef.current = quickChatOpen;
  const dmPeerRef = useRef<FriendRow | null>(null);
  dmPeerRef.current = dmPeer;
  const knownToastIdsRef = useRef<Set<string> | null>(null);
  const friendsRef = useRef<FriendRow[]>([]);

  const { isLoading: authLoading, isAuthenticated } = useConvexAuth();
  const myProfile = useQuery(
    api.profiles.getMyProfile,
    isAuthenticated ? {} : "skip",
  );
  /** Mount-scoped friends graph — Guide open + Friends / DM / Invite blade. */
  const friendsSocialOpen =
    guideOpen &&
    (view === "friends" || view === "friend-dm" || view === "invite");
  const friendsApi = useConvexFriends({
    enabled: Boolean(isAuthenticated && friendsSocialOpen),
  });
  const sendDm = useMutation(api.messages.send);
  const sendSessionInviteMut = useMutation(api.sessions.sendInvite);
  const markThreadRead = useMutation(api.messages.markThreadRead);
  const inboxRows = useQuery(
    api.messages.listInbox,
    isAuthenticated &&
      guideOpen &&
      (view === "friends" || view === "friend-dm")
      ? { limit: 8 }
      : "skip",
  );
  const threadMessages = useQuery(
    api.messages.listWithPeer,
    isAuthenticated && guideOpen && view === "friend-dm" && dmPeer
      ? { peerUserId: dmPeer.userId as never, limit: 12 }
      : "skip",
  );

  const openQuickChat = useCallback(() => {
    if (!session) return;
    setQuickSlots(loadQuickChatSlots(session.user.$id));
    setQuickChatOpen(true);
    setDmLogFocused(false);
  }, [session]);

  /** Resume game + drop Guide-scoped Convex social subs. */
  const resumeGame = useCallback(() => {
    setGuideOpen(false);
    void window.retroConsole?.overlay?.resume?.();
  }, []);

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

  const refreshDisplaySettings = useCallback(async () => {
    try {
      const s = await window.retroConsole?.settings?.get?.();
      setShaderPreset(
        normalizeDisplayShaderPreset(s?.displayShaderPreset),
      );
      setAspectPreset(
        normalizeDisplayAspectPreset(s?.displayAspectPreset),
      );
    } catch {
      // ignore
    }
  }, []);

  const refreshHardcoreArmed = useCallback(async () => {
    try {
      const status = await window.retroConsole?.ra?.getStatus?.();
      setHardcoreArmed(
        Boolean(status?.readyForInGame && status?.hardcoreEnabled !== false),
      );
    } catch {
      setHardcoreArmed(false);
    }
  }, []);


  useEffect(() => {
    const unsub = window.retroConsole?.overlay?.onState?.((next) => {
      setState(next);
      setGuideOpen(true);
      setView("menu");
      setStatus(null);
      setDmPeer(null);
      setDmLogFocused(false);
      setComposeOpen(false);
      setDraft("");
      setOskTarget(null);
      setFocusIdx(0);
      focusFirstAction();
      void refreshSlots();
    });
    const unsubSync = window.retroConsole?.overlay?.onSync?.((next) => {
      setState(next);
      setGuideOpen(true);
      reassertFocus();
    });    const unsubFocus = window.retroConsole?.overlay?.onFocusCapture?.(() => {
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

  // Convex Auth session — shares shell localStorage via default Electron partition.
  useEffect(() => {
    if (authLoading) return;
    if (!isAuthenticated) {
      setSession(null);
      return;
    }
    if (myProfile === undefined) return;
    if (!myProfile) {
      setSession(null);
      return;
    }
    const mapped = mapConvexProfile(myProfile as ConvexPublicProfile);
    const next = authSessionFromConvexProfile(mapped);
    setSession(next);
    void window.retroConsole?.session?.setVexisUser?.(next.user.$id); // pragma: allowlist secret
  }, [authLoading, isAuthenticated, myProfile]);

  const friends: FriendRow[] = useMemo(
    () =>
      friendsApi.friends
        .filter((r) => r.friendship.status === "accepted")
        .map((r) => {
          const presence = r.peer
            ? resolvePresence(r.peer).status
            : "offline";
          return {
            userId: r.peerUserId,
            label:
              r.peer?.display_name ||
              r.peer?.username ||
              r.peerUserId.slice(0, 8),
            status: presence,
            avatarUrl: r.peer?.avatar_url ?? null,
            presence: r.peer
              ? {
                  status: r.peer.status,
                  current_game_title: r.peer.current_game_title ?? null,
                  current_console: r.peer.current_console ?? null,
                  updated_at: r.peer.updated_at,
                }
              : null,
          };
        }),
    [friendsApi.friends],
  );
  friendsRef.current = friends;

  const inbox: InboxPeek[] = useMemo(() => {
    if (!inboxRows || !session) return [];
    const friendMap = new Map(friends.map((f) => [f.userId, f]));
    const peeks: InboxPeek[] = [];
    for (const row of inboxRows) {
      const peer = String(row.peer_user_id);
      if (!peer || peer === session.user.$id) continue;
      const friend = friendMap.get(peer);
      peeks.push({
        peerUserId: peer,
        label:
          friend?.label ||
          row.peer_display_name?.trim() ||
          peer.slice(0, 8),
        body: (row.last_body_preview || "").slice(0, 72),
        createdAt: row.last_message_at || "",
        avatarUrl: friend?.avatarUrl ?? row.peer_avatar_url ?? null,
        status: friend?.status || "offline",
      });
      if (peeks.length >= 3) break;
    }
    return peeks;
  }, [inboxRows, friends, session]);

  const dmMessages: Message[] = useMemo(() => {
    if (!threadMessages) return [];
    return threadMessages.map(
      (m: {
        id: string;
        sender_id: string;
        receiver_id: string;
        body: string;
        created_at: string;
      }) => ({
        id: String(m.id),
        sender_id: String(m.sender_id),
        receiver_id: String(m.receiver_id),
        session_id: null,
        session_invite_id: null,
        body: m.body,
        created_at: m.created_at,
      }),
    );
  }, [threadMessages]);

  const scrollDmLogToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    const el = dmLogRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  const openFriendDm = useCallback((friend: FriendRow) => {
    setDmPeer(friend);
    setView("friend-dm");
    setStatus(null);
    setDmLogFocused(false);
    stickDmToBottomRef.current = true;
  }, []);

  useEffect(() => {
    if (view === "save" || view === "load" || view === "load-hardcore-warn") {
      void refreshSlots();
    }
    if (view === "display") void refreshDisplaySettings();
    if (view === "load" || view === "load-hardcore-warn") void refreshHardcoreArmed();
  }, [view, refreshSlots, refreshDisplaySettings, refreshHardcoreArmed]);

  // Stick DM log to bottom when the reactive thread grows.
  useEffect(() => {
    if (view !== "friend-dm") return;
    if (!stickDmToBottomRef.current) return;
    window.requestAnimationFrame(() => scrollDmLogToBottom("auto"));
  }, [dmMessages, view, scrollDmLogToBottom]);

  // Clear unread while a Guide DM thread is open.
  useEffect(() => {
    if (view !== "friend-dm" || !dmPeer || !isAuthenticated) return;
    void markThreadRead({ peerUserId: dmPeer.userId as never }).catch(
      () => undefined,
    );
  }, [view, dmPeer, isAuthenticated, markThreadRead]);

  // Ambient inbound DM toast from mount-scoped inbox (Friends / DM blades).
  useEffect(() => {
    if (!session || !inboxRows) return;
    const userId = session.user.$id;
    if (!knownToastIdsRef.current) {
      knownToastIdsRef.current = new Set(
        inboxRows.map((r) => String(r.last_message_id)),
      );
      return;
    }
    for (const row of inboxRows) {
      const id = String(row.last_message_id);
      if (knownToastIdsRef.current.has(id)) continue;
      knownToastIdsRef.current.add(id);
      const sender = String(row.last_sender_id);
      if (sender === userId) continue;
      if (dmPeerRef.current?.userId === sender) continue;
      const friend = friendsRef.current.find((f) => f.userId === sender);
      setChatToast({
        id,
        fromUserId: sender,
        fromName:
          friend?.label ||
          row.peer_display_name?.trim() ||
          sender.slice(0, 8),
        body: (row.last_body_preview || "").slice(0, 120),
      });
      playUiSfx("confirm");
      break;
    }
  }, [inboxRows, session]);

  useEffect(() => {
    if (!chatToast) return;
    const id = window.setTimeout(() => setChatToast(null), 6000);
    return () => window.clearTimeout(id);
  }, [chatToast]);

  // RA / medal unlocks from shell MedalRuntime while Guide overlay is open.
  useEffect(() => {
    const unsub = window.retroConsole?.overlay?.onMedalToast?.((payload) => {
      if (!payload?.medalId || !payload.title) return;
      const tierRaw = (payload.tier || "standard").toLowerCase();
      const tier: MedalTier =
        tierRaw === "enhanced" ||
        tierRaw === "elite" ||
        tierRaw === "apex"
          ? tierRaw
          : "standard";
      setMedalToast({
        id: `${payload.medalId}-${Date.now()}`,
        medalId: payload.medalId,
        title: payload.title,
        vxValue: payload.vxValue ?? 0,
        tier,
        gameTitle: payload.gameTitle,
        iconName: payload.iconName,
      });
      playUiSfx("medalUnlock");
    });
    return () => {
      unsub?.();
    };
  }, []);

  useEffect(() => {
    if (!guideOpen) return;
    void refreshDisplaySettings();
    void refreshHardcoreArmed();
  }, [guideOpen, refreshDisplaySettings, refreshHardcoreArmed]);

  useEffect(() => {
    if (!medalToast) return;
    // Toast-only peek (Guide closed) hides with the main peek window (~8s).
    const ms = guideOpen ? 10_000 : 8_000;
    const id = window.setTimeout(() => setMedalToast(null), ms);
    return () => window.clearTimeout(id);
  }, [medalToast, guideOpen]);

  const menuItems = buildMenuItems(state);
  const sortedFriends = useMemo(() => {
    const rank = (s: string) =>
      s === "in_game"
        ? 0
        : s === "online" || s === "away"
          ? 1
          : s === "offline"
            ? 3
            : 2;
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
  // Quick Chat · Type Custom · optional Invite Co-Op (no chip grid).
  const friendDmFocusCount =
    2 + (state?.netplay && state.canInvite && state.sessionId ? 1 : 0);

  const focusCount = (() => {
    if (view === "menu") return Math.max(menuItems.length, 1);
    if (view === "save" || view === "load") return SLOT_COUNT;
    if (view === "save-overwrite" || view === "load-hardcore-warn") return 2;
    if (view === "display") {
      return DISPLAY_SHADER_PRESETS.length + DISPLAY_ASPECT_PRESETS.length;
    }
    if (view === "invite") return Math.max(sortedFriends.length, 1);
    if (view === "friends") return Math.max(friendsFocusCount, 1);
    if (view === "friend-dm") return Math.max(friendDmFocusCount, 1);
    return 1;
  })();

  const bladeExpanded = view === "friend-dm" && Boolean(dmPeer);

  useEffect(() => {
    setFocusIdx(0);
    // Snap DOM focus to the top row when entering Save / Load / overwrite.
    if (
      view === "save" ||
      view === "load" ||
      view === "save-overwrite" ||
      view === "load-hardcore-warn" ||
      view === "display"
    ) {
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
    if (view === "load-hardcore-warn") {
      setPendingLoadSlot(null);
      setView("load");
      return;
    }
    if (view === "friend-dm") {
      if (quickChatOpen) {
        setQuickChatOpen(false);
        return;
      }
      if (composeOpen || oskTarget) {
        setComposeOpen(false);
        setOskTarget(null);
        setDraft("");
        return;
      }
      if (dmLogFocused) {
        setDmLogFocused(false);
        return;
      }
      setView("friends");
      setDmPeer(null);
      setDmLogFocused(false);
      setQuickChatOpen(false);
      return;
    }
    if (
      view === "invite" ||
      view === "friends" ||
      view === "save" ||
      view === "load" ||
      view === "display"
    ) {
      setView("menu");
      return;
    }
    playUiSfx("guideClose");
    resumeGame();
  }, [view, composeOpen, oskTarget, dmLogFocused, quickChatOpen, resumeGame]);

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
    if (!isAuthenticated) {
      setStatus("Cloud unavailable — message from Friends after Resume.");
      playUiSfx("back");
      return;
    }
    try {
      playUiSfx("confirm");
      await sendDm({
        peerUserId: dmPeer.userId as never,
        body,
      });
      setStatus(`Sent to ${dmPeer.label}`);
      stickDmToBottomRef.current = true;
      window.requestAnimationFrame(() => scrollDmLogToBottom("smooth"));
      setDraft("");
      setComposeOpen(false);
      setOskTarget(null);
      playUiSfx("launch");
    } catch (err) {
      setStatus(formatSocialError(err, "Could not send message."));
      playUiSfx("back");
    }
  }, [
    draft,
    dmPeer,
    scrollDmLogToBottom,
    session,
    isAuthenticated,
    sendDm,
  ]);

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

  
  const runLoad = useCallback(
    async (idx: number) => {
      playUiSfx("confirm");
      const result = await window.retroConsole?.overlay?.loadState?.(idx);
      setStatus(result?.message ?? "Load sent.");
      if (result?.slots?.length) setSlots(result.slots);
      else void refreshSlots();
      if (result?.ok) playUiSfx("launch");
      else playUiSfx("back");
      setPendingLoadSlot(null);
      if (view === "load-hardcore-warn") setView("load");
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

      if (view === "load-hardcore-warn") {
        if (idx === 0 && pendingLoadSlot != null) {
          await runLoad(pendingLoadSlot);
          return;
        }
        playUiSfx("back");
        setPendingLoadSlot(null);
        setView("load");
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
        if (hardcoreArmed) {
          playUiSfx("confirm");
          setPendingLoadSlot(idx);
          setView("load-hardcore-warn");
          setStatus(null);
          return;
        }
        await runLoad(idx);
        return;
      }

      if (view === "display") {
        const shaderCount = DISPLAY_SHADER_PRESETS.length;
        if (idx < shaderCount) {
          const pack = DISPLAY_SHADER_PRESETS[idx]!;
          setShaderPreset(pack.id);
          await window.retroConsole?.settings?.set?.({
            displayShaderPreset: pack.id,
          });
          playUiSfx("confirm");
          setStatus(`${pack.label} · applies next Play`);
          return;
        }
        const aspect = DISPLAY_ASPECT_PRESETS[idx - shaderCount];
        if (!aspect) return;
        setAspectPreset(aspect.id);
        await window.retroConsole?.settings?.set?.({
          displayAspectPreset: aspect.id,
        });
        playUiSfx("confirm");
        setStatus(`${aspect.label} · applies next Play`);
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
        const canInvite =
          Boolean(state?.netplay && state.canInvite && state.sessionId);
        if (idx === OVERLAY_DM_QUICK_CHAT) {
          playUiSfx("confirm");
          openQuickChat();
          return;
        }
        if (idx === OVERLAY_DM_TYPE_CUSTOM) {
          openComposeWithOsk();
          return;
        }
        if (canInvite && idx === OVERLAY_DM_TYPE_CUSTOM + 1) {
          if (!isAuthenticated || !state?.sessionId) {
            setStatus("Cloud unavailable — invite from Friends after Resume.");
            playUiSfx("back");
            return;
          }
          try {
            playUiSfx("confirm");
            await sendSessionInviteMut({
              sessionId: state.sessionId as never,
              inviteeUserId: dmPeer.userId as never,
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
        if (!isAuthenticated) {
          setStatus("Cloud unavailable — invite from Friends after Resume.");
          return;
        }
        try {
          playUiSfx("confirm");
          await sendSessionInviteMut({
            sessionId: state.sessionId as never,
            inviteeUserId: friend.userId as never,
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
        resumeGame();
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
      if (item.id === "display") {
        setView("display");
        setStatus(null);
        setFocusIdx(0);
        void refreshDisplaySettings();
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
          resumeGame();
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
      goBack,
      openFriendDm,
      openComposeWithOsk,
      openQuickChat,
      refreshSlots,
      refreshDisplaySettings,
      runSave,
      runLoad,
      hardcoreArmed,
      pendingLoadSlot,
      isAuthenticated,
      sendSessionInviteMut,
      resumeGame,
    ],
  );

  const scrollDmLogBy = useCallback((dir: "up" | "down") => {
    const el = dmLogRef.current;
    if (!el) return;
    const step = Math.max(48, Math.floor(el.clientHeight * 0.4));
    el.scrollBy({ top: dir === "up" ? -step : step, behavior: "smooth" });
    stickDmToBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  }, []);

  const moveFocus = useCallback(
    (dir: "up" | "down" | "left" | "right") => {
      if (view === "friend-dm" && dmLogFocusedRef.current) {
        if (dir === "up" || dir === "down") {
          scrollDmLogBy(dir);
          playUiSfx(dir === "up" ? "moveUp" : "moveDown");
        }
        return;
      }
      if (view === "friend-dm") {
        setFocusIdx((i) => moveFriendDmFocus(i, dir, focusCount));
        playUiSfx(
          dir === "up" || dir === "left" ? "moveUp" : "moveDown",
        );
        return;
      }
      if (dir === "down" || dir === "right") {
        setFocusIdx((i) => (i + 1) % focusCount);
        playUiSfx("moveDown");
        return;
      }
      setFocusIdx((i) => (i - 1 + focusCount) % focusCount);
      playUiSfx("moveUp");
    },
    [focusCount, scrollDmLogBy, view],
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
        resumeGame();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        moveFocus("down");
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        moveFocus("up");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        moveFocus("right");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveFocus("left");
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (view === "friend-dm" && dmLogFocusedRef.current) return;
        void activate(focusIdxRef.current);
      }
      if (
        (e.key === "x" || e.key === "X") &&
        view === "friend-dm" &&
        !dmLogFocusedRef.current &&
        !quickChatOpenRef.current &&
        focusIdxRef.current === OVERLAY_DM_TYPE_CUSTOM
      ) {
        e.preventDefault();
        openComposeWithOsk();
      }
      if (
        (e.key === "y" || e.key === "Y") &&
        view === "friend-dm" &&
        !dmLogFocusedRef.current &&
        !quickChatOpenRef.current
      ) {
        e.preventDefault();
        openQuickChat();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    view,
    activate,
    goBack,
    oskTarget,
    openComposeWithOsk,
    openQuickChat,
    moveFocus,
    resumeGame,
  ]);

  useEffect(() => {
    let raf = 0;
    let prevA = false;
    let prevB = false;
    let prevX = false;
    let prevY = false;
    let prevSelect = false;
    let prevUp = false;
    let prevDown = false;
    let prevLeft = false;
    let prevRight = false;
    let prevCombo = false;
    let prevGuide = false;
    let cool = 0;
    let seeded = false;
    const seedFromPad = (pad: Gamepad) => {
      prevA = Boolean(pad.buttons[0]?.pressed);
      prevB = Boolean(pad.buttons[1]?.pressed);
      prevX = Boolean(pad.buttons[2]?.pressed);
      prevY = Boolean(pad.buttons[3]?.pressed);
      prevSelect = Boolean(pad.buttons[8]?.pressed);
      prevUp =
        Boolean(pad.buttons[12]?.pressed) || (pad.axes[1] ?? 0) < -0.55;
      prevDown =
        Boolean(pad.buttons[13]?.pressed) || (pad.axes[1] ?? 0) > 0.55;
      prevLeft =
        Boolean(pad.buttons[14]?.pressed) || (pad.axes[0] ?? 0) < -0.55;
      prevRight =
        Boolean(pad.buttons[15]?.pressed) || (pad.axes[0] ?? 0) > 0.55;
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
        const y = Boolean(pad.buttons[3]?.pressed);
        const select = Boolean(pad.buttons[8]?.pressed);
        const start = Boolean(pad.buttons[9]?.pressed);
        const guide = Boolean(pad.buttons[16]?.pressed);
        const combo = select && start;
        const up =
          Boolean(pad.buttons[12]?.pressed) || (pad.axes[1] ?? 0) < -0.55;
        const down =
          Boolean(pad.buttons[13]?.pressed) || (pad.axes[1] ?? 0) > 0.55;
        const left =
          Boolean(pad.buttons[14]?.pressed) || (pad.axes[0] ?? 0) < -0.55;
        const right =
          Boolean(pad.buttons[15]?.pressed) || (pad.axes[0] ?? 0) > 0.55;

        if (oskTarget || quickChatOpenRef.current) {
          prevA = a;
          prevB = b;
          prevX = x;
          prevY = y;
          prevSelect = select;
          prevUp = up;
          prevDown = down;
          prevLeft = left;
          prevRight = right;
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
          prevY = y;
          prevSelect = select;
          prevUp = up;
          prevDown = down;
          prevLeft = left;
          prevRight = right;
          raf = window.requestAnimationFrame(tick);
          return;
        }
        if (combo || guide) {
          prevCombo = combo;
          prevGuide = guide;
          prevA = a;
          prevB = b;
          prevX = x;
          prevY = y;
          prevSelect = select;
          prevUp = up;
          prevDown = down;
          prevLeft = left;
          prevRight = right;
          raf = window.requestAnimationFrame(tick);
          return;
        }

        // Select alone on DM → focus message list (D-pad scrolls older/newer).
        if (
          select &&
          !prevSelect &&
          !start &&
          view === "friend-dm" &&
          dmLogRef.current
        ) {
          setDmLogFocused((v) => {
            const next = !v;
            playUiSfx("confirm");
            if (next) {
              window.requestAnimationFrame(() => {
                dmLogRef.current?.focus({ preventScroll: true });
              });
            }
            return next;
          });
        }

        if (a && !prevA) {
          if (!(view === "friend-dm" && dmLogFocusedRef.current)) {
            void activate(focusIdxRef.current);
          }
        }
        if (
          x &&
          !prevX &&
          view === "friend-dm" &&
          !dmLogFocusedRef.current
        ) {
          openComposeWithOsk();
        }
        if (
          y &&
          !prevY &&
          view === "friend-dm" &&
          !dmLogFocusedRef.current
        ) {
          openQuickChat();
        }
        if (b && !prevB) {
          if (view !== "menu") {
            goBack();
          } else {
            playUiSfx("guideClose");
            resumeGame();
          }
        }
        if (now > cool) {
          if (down && !prevDown) {
            moveFocus("down");
            cool = now + 180;
          } else if (up && !prevUp) {
            moveFocus("up");
            cool = now + 180;
          } else if (right && !prevRight) {
            moveFocus("right");
            cool = now + 180;
          } else if (left && !prevLeft) {
            moveFocus("left");
            cool = now + 180;
          }
        }
        prevA = a;
        prevB = b;
        prevX = x;
        prevY = y;
        prevSelect = select;
        prevUp = up;
        prevDown = down;
        prevLeft = left;
        prevRight = right;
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
    activate,
    goBack,
    oskTarget,
    openComposeWithOsk,
    openQuickChat,
    moveFocus,
    resumeGame,
  ]);

  useEffect(() => {
    const el = listRef.current?.querySelectorAll<HTMLElement>(
      "[data-console-focus]",
    )[focusIdx];
    el?.focus({ preventScroll: true });
  }, [focusIdx, view, menuItems.length, friends.length, slots.length, inbox.length]);

  const onlineCount = friends.filter((f) => f.status !== "offline").length;

  const promptBack =
    view === "menu"
      ? "Resume"
      : view === "friend-dm"
        ? "Friends"
        : view === "save-overwrite"
          ? "Cancel"
          : "Pause";
  const consoleLabel = (state?.consoleSystem || "").trim() || null;
  const padFamily: PadFamily = detectPadFamily(
    navigator.getGamepads?.()?.find(Boolean) ?? null,
  );
  const canInviteNow = Boolean(
    state?.netplay && state.canInvite && state.sessionId,
  );

  if (!state) {
    // Toast-only peek can arrive before Guide session state — paint toast, not Loading.
    if (medalToast) {
      return (
        <div className="game-overlay-root is-toast-peek">
          <div
            className="game-overlay-chat-toast game-overlay-medal-toast"
            role="status"
            aria-live="polite"
            data-tier={medalToast.tier || "standard"}
          >
            <MedalBadge
              medalId={medalToast.medalId}
              iconName={medalToast.iconName}
              tier={medalToast.tier || "standard"}
              size={20}
              className={`game-overlay-medal-toast-icon${
                medalToast.tier === "apex" ? " is-apex" : ""
              }`}
            />
            <div className="game-overlay-medal-toast-body">
              <p className="game-overlay-chat-toast-kicker">MEDAL UNLOCKED</p>
              <p className="game-overlay-medal-toast-vx-hero">
                +{medalToast.vxValue} VX
              </p>
              <p className="game-overlay-chat-toast-title">
                {medalToast.gameTitle
                  ? `${medalToast.title} · ${medalToast.gameTitle}`
                  : medalToast.title}
              </p>
            </div>
          </div>
        </div>
      );
    }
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
    onlineCount,
    canInvite: canInviteNow,
    composeOpen,
    draft,
    setDraft,
    draftInputRef,
    sendCustomDraft,
    activate,
    setFocusIdx,
    shaderPreset,
    aspectPreset,
  };

  return (
    <div
      className={`game-overlay-root${
        !guideOpen && medalToast ? " is-toast-peek" : ""
      }`}
    >
      {guideOpen ? (
        <>
      <button
        type="button"
        className="game-overlay-scrim"
        aria-label="Resume"
        onClick={() => {
          playUiSfx("guideClose");
          resumeGame();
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
                                  {friendStatusLabel(f)}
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
                    ref={dmLogRef}
                    className={`game-overlay-dm-log${dmLogFocused ? " is-focused" : ""}`}
                    tabIndex={0}
                    role="log"
                    aria-label="Recent messages"
                    data-console-focus="overlay-dm-log"
                    onScroll={(e) => {
                      const el = e.currentTarget;
                      stickDmToBottomRef.current =
                        el.scrollHeight - el.scrollTop - el.clientHeight < 96;
                    }}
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
                    Quick Chat (Y) or Type Custom (X).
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
            <>
              <span>
                <strong>Y</strong> Quick Chat
              </span>
              <span>
                <strong>X</strong> Type Custom
              </span>
              <span>
                <strong>Select</strong>{" "}
                {dmLogFocused ? "Actions" : "Scroll messages"}
              </span>
            </>
          ) : null}
          <span>
            <strong>D-pad</strong>{" "}
            {dmLogFocused ? "Older / newer" : "Move"}
          </span>
          <span>
            <strong>Guide</strong> Close
          </span>
        </div>
      </div>
        </>
      ) : null}

      {chatToast ? (
        <div className="game-overlay-chat-toast" role="status" aria-live="polite">
          <p className="game-overlay-chat-toast-kicker">New message</p>
          <p className="game-overlay-chat-toast-title">{chatToast.fromName}</p>
          <p className="game-overlay-chat-toast-body">{chatToast.body}</p>
          <button
            type="button"
            className="game-overlay-chat-toast-dismiss"
            onClick={() => setChatToast(null)}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ) : null}

      {medalToast ? (
        <div
          className="game-overlay-chat-toast game-overlay-medal-toast"
          role="status"
          aria-live="polite"
          data-tier={medalToast.tier || "standard"}
        >
          <MedalBadge
            medalId={medalToast.medalId}
            iconName={medalToast.iconName}
            tier={medalToast.tier || "standard"}
            size={20}
            className={`game-overlay-medal-toast-icon${
              medalToast.tier === "apex" ? " is-apex" : ""
            }`}
          />
          <div className="game-overlay-medal-toast-body">
            <p className="game-overlay-chat-toast-kicker">MEDAL UNLOCKED</p>
            <p className="game-overlay-medal-toast-vx-hero">
              +{medalToast.vxValue} VX
            </p>
            <p className="game-overlay-chat-toast-title">
              {medalToast.gameTitle
                ? `${medalToast.title} · ${medalToast.gameTitle}`
                : medalToast.title}
            </p>
          </div>
          <button
            type="button"
            className="game-overlay-chat-toast-dismiss"
            onClick={() => setMedalToast(null)}
            aria-label="Dismiss"
          >
            ×
          </button>
        </div>
      ) : null}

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

      <QuickChatRadial
        open={quickChatOpen}
        slots={quickSlots}
        onSend={(text) => {
          setQuickChatOpen(false);
          if (!dmPeer || !session) return;
          if (!isAuthenticated) {
            setStatus("Cloud unavailable — message from Friends after Resume.");
            return;
          }
          void (async () => {
            try {
              playUiSfx("confirm");
              await sendDm({
                peerUserId: dmPeer.userId as never,
                body: text,
              });
              setStatus(`Sent to ${dmPeer.label}`);
              stickDmToBottomRef.current = true;
              window.requestAnimationFrame(() => scrollDmLogToBottom("smooth"));
              playUiSfx("launch");
            } catch (err) {
              setStatus(formatSocialError(err, "Could not send message."));
              playUiSfx("back");
            }
          })();
        }}
        onClose={() => setQuickChatOpen(false)}
      />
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
  if (view === "load-hardcore-warn") return "Leave Hardcore?";
  if (view === "display") return "Display";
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
  if (view === "load-hardcore-warn") {
    return "Loading a save demotes RetroAchievements Hardcore for this session";
  }
  if (view === "load") return "Restore a slot for this game";
  if (view === "display") return "Applies on next Play · soft-fails to Sharp if shaders missing";
  if (view === "friends") {
    return `${onlineCount} online · recent messages · Quick Chat`;
  }
  if (view === "friend-dm") {
    return dmPeer
      ? `${dmPeer.status} · Quick Chat${dmPeer.status === "in_game" ? " · playing" : ""}`
      : "Quick Chat";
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

function friendStatusLabel(friend: FriendRow): string {
  if (friend.presence) {
    return presenceChromeLabel(friend.presence, { density: "compact" });
  }
  if (friend.status === "in_game") return "In Game";
  if (friend.status === "online") return "Online";
  if (friend.status === "away") return "Away";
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
  onlineCount: number;
  canInvite: boolean;
  composeOpen: boolean;
  draft: string;
  setDraft: (v: string) => void;
  draftInputRef: RefObject<HTMLInputElement | null>;
  sendCustomDraft: () => void | Promise<void>;
  activate: (idx: number) => void | Promise<void>;
  setFocusIdx: (i: number) => void;
  shaderPreset: DisplayShaderPresetId;
  aspectPreset: DisplayAspectPresetId;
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
    onlineCount,
    canInvite,
    composeOpen,
    draft,
    setDraft,
    draftInputRef,
    sendCustomDraft,
    activate,
    setFocusIdx,
    shaderPreset,
    aspectPreset,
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

  if (view === "load-hardcore-warn") {
    return [
      <button
        key="hardcore-yes"
        type="button"
        className={`system-power-item console-focusable${
          focusIdx === 0 ? " is-focused" : ""
        }`}
        data-console-focus="overlay-hardcore-yes"
        tabIndex={0}
        onClick={() => void activate(0)}
        onFocus={() => setFocusIdx(0)}
      >
        <span className="system-power-item-label">Load anyway</span>
        <span className="system-power-item-meta">
          Leave Hardcore for this session
        </span>
      </button>,
      <button
        key="hardcore-no"
        type="button"
        className={`system-power-item console-focusable${
          focusIdx === 1 ? " is-focused" : ""
        }`}
        data-console-focus="overlay-hardcore-no"
        tabIndex={0}
        onClick={() => void activate(1)}
        onFocus={() => setFocusIdx(1)}
      >
        <span className="system-power-item-label">Cancel</span>
        <span className="system-power-item-meta">Keep Hardcore · stay here</span>
      </button>,
    ];
  }

  if (view === "display") {
    const items: ReactNode[] = [];
    DISPLAY_SHADER_PRESETS.forEach((pack, i) => {
      const active = shaderPreset === pack.id;
      items.push(
        <button
          key={`shader-${pack.id}`}
          type="button"
          className={`system-power-item console-focusable${
            i === focusIdx ? " is-focused" : ""
          }${active ? " is-active" : ""}`}
          data-console-focus={`overlay-display-shader-${pack.id}`}
          tabIndex={0}
          onClick={() => void activate(i)}
          onFocus={() => setFocusIdx(i)}
        >
          <span className="system-power-item-label">{pack.label}</span>
          <span className="system-power-item-meta">
            {active ? "Selected · next Play" : pack.description}
          </span>
        </button>,
      );
    });
    const base = DISPLAY_SHADER_PRESETS.length;
    DISPLAY_ASPECT_PRESETS.forEach((pack, i) => {
      const idx = base + i;
      const active = aspectPreset === pack.id;
      items.push(
        <button
          key={`aspect-${pack.id}`}
          type="button"
          className={`system-power-item console-focusable${
            idx === focusIdx ? " is-focused" : ""
          }${active ? " is-active" : ""}`}
          data-console-focus={`overlay-display-aspect-${pack.id}`}
          tabIndex={0}
          onClick={() => void activate(idx)}
          onFocus={() => setFocusIdx(idx)}
        >
          <span className="system-power-item-label">{pack.label}</span>
          <span className="system-power-item-meta">
            {active ? "Selected · next Play" : pack.description}
          </span>
        </button>,
      );
    });
    return items;
  }

  if (view === "save" || view === "load") {
    const items = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const slot = slots.find((s) => s.slot === i);
      items.push(
        <button
          key={`slot-${i}`}
          type="button"
          className={`system-power-item console-focusable game-overlay-slot-row${
            i === focusIdx ? " is-focused" : ""
          }`}
          data-console-focus={`overlay-${view}-slot-${i}`}
          tabIndex={0}
          disabled={savingSlot != null}
          onClick={() => void activate(i)}
          onFocus={() => setFocusIdx(i)}
        >
          <span className="game-overlay-slot-thumb" aria-hidden>
            {slot?.exists && slot.thumbDataUrl ? (
              <img src={slot.thumbDataUrl} alt="" />
            ) : (
              <span className="game-overlay-slot-thumb-empty">
                {slot?.exists ? "Save" : "Empty"}
              </span>
            )}
          </span>
          <span className="game-overlay-slot-copy">
            <span className="system-power-item-label">Slot {i + 1}</span>
            <span className="system-power-item-meta">
              {formatSlotMeta(slot, view, savingSlot)}
            </span>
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
                    {friendStatusLabel(f)}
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
          No friends yet — add friends from the shell Friends tab.
        </div>,
      );
    }
    return items;
  }

  if (view === "friend-dm") {
    const items: ReactNode[] = [
      <button
        key="quick-chat"
        type="button"
        className={`system-power-item console-focusable${
          OVERLAY_DM_QUICK_CHAT === focusIdx ? " is-focused" : ""
        }`}
        data-console-focus="overlay-dm-quick-chat"
        tabIndex={0}
        onClick={() => void activate(OVERLAY_DM_QUICK_CHAT)}
        onFocus={() => setFocusIdx(OVERLAY_DM_QUICK_CHAT)}
      >
        <span className="system-power-item-label">Quick Chat</span>
        <span className="system-power-item-meta">Y · Radial replies</span>
      </button>,
      <button
        key="type-custom"
        type="button"
        className={`system-power-item console-focusable${
          OVERLAY_DM_TYPE_CUSTOM === focusIdx ? " is-focused" : ""
        }`}
        data-console-focus="overlay-dm-type"
        tabIndex={0}
        onClick={() => void activate(OVERLAY_DM_TYPE_CUSTOM)}
        onFocus={() => setFocusIdx(OVERLAY_DM_TYPE_CUSTOM)}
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
      const inviteIdx = OVERLAY_DM_TYPE_CUSTOM + 1;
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
              {friendStatusLabel(f)}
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
    id: "display",
    label: "Display",
    meta: "Shader + aspect · applies next Play",
  });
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
