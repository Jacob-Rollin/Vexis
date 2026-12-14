import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useMutation, useQuery } from "convex/react";
import {
  VexisAvatar, // pragma: allowlist secret
  formatSocialError,
  httpsArtUrl,
  isNetplayAllowlistedSystem,
  MedalBadge,
  medalById,
  presenceChromeLabel,
  resolvePresence,
  synthesizeRaMedalEntry,
  trackBountyFriendInvite,
  trackBountySquadChat,
  type AuthSession,
  type FriendRow,
  type Message,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";
import { useConvexFriends } from "../hooks/useConvexFriends";
import {
  formatAbsolute,
  formatBubbleClock,
  formatChatDivider,
  formatRelative,
  formatTimeCluster,
  shouldShowChatDivider,
  shouldShowTimeCluster,
} from "../lib/format";
import { loadQuickChatSlots } from "../lib/quickChat";
import { resolveMedalNotificationImageSrc } from "../lib/medalNotificationArt";
import {
  medalIdFromNotification,
  notifyFriendshipAccepted,
  type ShellNotification,
} from "../lib/notifications";
import CoverArtImage from "./CoverArtImage";
import FriendOptionsMenu, {
  type FriendOptionsAction,
} from "./FriendOptionsMenu";
import QuickChatRadial from "./QuickChatRadial";

/** LT/RT Friends sub-tabs — Favorites / Recent removed (1.2.1). */
export type FriendsPanelTab = "friends" | "parties" | "notifications";

export const FRIENDS_SUB_TABS: { id: FriendsPanelTab; label: string }[] = [
  { id: "friends", label: "Friends" },
  { id: "parties", label: "Parties & Groups" },
  { id: "notifications", label: "Notifications" },
];

type LocalGameLite = {
  id: string;
  title: string;
  consoleSystem?: string | null;
  coverArtUrl?: string | null;
  coverRemoteUrl?: string | null;
  lastPlayedAt?: string | null;
};

function partyHostCoverUrl(game: LocalGameLite): string | null {
  const remote =
    httpsArtUrl(game.coverRemoteUrl) ||
    (game.coverRemoteUrl || "").trim() ||
    null;
  const local = (game.coverArtUrl || "").trim() || null;
  return remote || local;
}

function PartyHostCover({
  cover,
  title,
}: {
  cover: string | null;
  title: string;
}) {
  const [failed, setFailed] = useState(false);
  const showCover = Boolean(cover) && !failed;
  return (
    <span className="friends-start-party-cover" aria-hidden>
      {showCover ? (
        <CoverArtImage
          src={cover!}
          bleedClassName="friends-start-party-cover-blur cover-letterbox-bleed"
          imgClassName="friends-start-party-cover-img"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="friends-start-party-cover-fallback">
          {title.slice(0, 1).toUpperCase()}
        </span>
      )}
    </span>
  );
}

const PARTY_HOST_PICKER_LIMIT = 8;

/** Sort key inside the Online group — in_game, then online/away, then other. */
function presenceRank(
  status: ReturnType<typeof resolvePresence>["status"] | "away" | string,
): number {
  if (status === "in_game") return 0;
  if (status === "online" || status === "away") return 1;
  if (status === "offline") return 3;
  return 2;
}

function isFriendOnline(row: FriendRow): boolean {
  const status = row.peer ? resolvePresence(row.peer).status : "offline";
  return status !== "offline";
}

function friendSortLabel(row: FriendRow): string {
  return (
    row.peer?.display_name ||
    row.peer?.username ||
    row.peerUserId
  ).toLowerCase();
}

function sortFriendsByPresence(rows: FriendRow[]): FriendRow[] {
  return [...rows].sort((a, b) => {
    const sa = a.peer ? resolvePresence(a.peer).status : "offline";
    const sb = b.peer ? resolvePresence(b.peer).status : "offline";
    const ra = presenceRank(sa);
    const rb = presenceRank(sb);
    if (ra !== rb) return ra - rb;
    return friendSortLabel(a).localeCompare(friendSortLabel(b));
  });
}

export type FriendsFocusContext =
  | "list"
  /** Friend list focus while a DM thread is previewed/open on the right. */
  | "dm"
  | "chat"
  | "options"
  | "quickchat"
  | "other";

/** In-session leave-off — shell keeps this while Friends is unmounted. */
export type FriendsLeaveOff = {
  peer: {
    id: string;
    label: string;
    friendshipId: string;
  } | null;
  chatFocused: boolean;
  focusId: string | null;
  /**
   * FriendProfileScreen was open — restore that view when returning to the
   * Friends tab (LB/RB / top-nav), not the default list.
   */
  profileOpen?: boolean;
};

type Props = {
  /** When false, render nothing (page unmounted). */
  open: boolean;
  session: AuthSession;
  tab: FriendsPanelTab;
  onTabChange: (tab: FriendsPanelTab) => void;
  onOpenChat?: (peerUserId: string, label: string) => void;
  onOpenProfile?: (peerUserId: string, label: string) => void;
  onFriendsCount?: (count: number) => void;
  notifications: ShellNotification[];
  /** Unread / not-yet-seen inbox count for Notifications (N) tab. */
  notificationsUnread?: number;
  onNotificationsOpened?: () => void;
  onNotificationsRefresh?: () => void;
  onNotificationsClearAll?: () => void;
  onRespondFriendRequest?: (
    friendshipId: string,
    status: "accepted" | "blocked",
  ) => Promise<void>;
  onRespondSessionInvite?: (
    inviteId: string,
    action: "accepted" | "declined",
    sessionId?: string | null,
  ) => Promise<void>;
  activeSessionId?: string | null;
  activeGameTitle?: string | null;
  onInviteToSession?: (peerUserId: string, label: string) => Promise<void>;
  games?: LocalGameLite[];
  onOpenGame?: (gameId: string) => void;
  /** Host Co-Op launch from Parties → Create Party game pick. */
  onHostCoOp?: (gameId: string) => void;
  onMedalUnlock?: (medalId: string) => void;
  /** Options popup open request from shell Start button. */
  optionsRequestKey?: number;
  /** Y / shell request — toggle Quick Chat radial presets. */
  quickChatRequestKey?: number;
  /** Bump from shell B to dismiss Options / Quick Chat without leaving Friends. */
  overlayDismissKey?: number;
  /** Report focus context for footer prompts. */
  onFocusContextChange?: (ctx: FriendsFocusContext) => void;
  /** Deep-link a peer into the chat pane (e.g. from Message action). */
  initialPeerId?: string | null;
  initialPeerLabel?: string | null;
  /** Restore highlighted friend + focus after leaving Friends (shell-owned). */
  leaveOff?: FriendsLeaveOff | null;
  onLeaveOffChange?: (next: FriendsLeaveOff) => void;
};

/**
 * Steam Big Picture–style Friends & Chat — in-shell split view.
 * Keeps top/bottom chrome visible; LB/RB stay on primary tabs (shell-owned).
 * LT/RT cycle sub-tabs (shell-owned).
 */
export default function FriendsChatPanel({
  open,
  session,
  tab,
  onTabChange,
  onOpenChat,
  onOpenProfile,
  onFriendsCount,
  notifications,
  notificationsUnread = 0,
  onNotificationsOpened,
  onNotificationsRefresh,
  onNotificationsClearAll,
  onRespondFriendRequest,
  onRespondSessionInvite,
  activeSessionId = null,
  activeGameTitle = null,
  onInviteToSession,
  games = [],
  onHostCoOp,
  onMedalUnlock,
  optionsRequestKey = 0,
  quickChatRequestKey = 0,
  overlayDismissKey = 0,
  onFocusContextChange,
  initialPeerId = null,
  initialPeerLabel = null,
  leaveOff = null,
  onLeaveOffChange,
}: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const bubblesRef = useRef<HTMLDivElement>(null);
  /** Pin to latest unless the user scrolls up in the message list. */
  const stickChatToBottomRef = useRef(true);
  const openedRef = useRef(false);
  const lastFocusTabRef = useRef<FriendsPanelTab | null>(null);
  const onNotificationsOpenedRef = useRef(onNotificationsOpened);
  const onFriendsCountRef = useRef(onFriendsCount);
  const onNotificationsRefreshRef = useRef(onNotificationsRefresh);
  const onRespondFriendRequestRef = useRef(onRespondFriendRequest);
  const onLeaveOffChangeRef = useRef(onLeaveOffChange);
  onNotificationsOpenedRef.current = onNotificationsOpened;
  onFriendsCountRef.current = onFriendsCount;
  onNotificationsRefreshRef.current = onNotificationsRefresh;
  onRespondFriendRequestRef.current = onRespondFriendRequest;
  onLeaveOffChangeRef.current = onLeaveOffChange;

  const [username, setUsername] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Parties tab — expand allowlisted Host Co-Op picks after Create Party. */
  const [partyPickerOpen, setPartyPickerOpen] = useState(false);

  const [selectedPeer, setSelectedPeer] = useState<{
    id: string;
    label: string;
    friendshipId: string;
  } | null>(() => leaveOff?.peer ?? null);
  const [draft, setDraft] = useState("");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [quickChatOpen, setQuickChatOpen] = useState(false);
  const [quickSlots, setQuickSlots] = useState(() =>
    loadQuickChatSlots(session.user.$id),
  );
  const [chatFocused, setChatFocused] = useState(
    () => leaveOff?.chatFocused ?? false,
  );
  const focusIdRef = useRef<string | null>(leaveOff?.focusId ?? null);
  const selectedPeerRef = useRef(selectedPeer);
  const chatFocusedRef = useRef(chatFocused);
  selectedPeerRef.current = selectedPeer;
  chatFocusedRef.current = chatFocused;

  const publishLeaveOff = useCallback(() => {
    onLeaveOffChangeRef.current?.({
      peer: selectedPeerRef.current,
      chatFocused: chatFocusedRef.current,
      focusId: focusIdRef.current,
    });
  }, []);

  const userId = session.user.$id;

  // Convex friends graph + presence (reactive; no Appwrite).
  const friendsApi = useConvexFriends({ enabled: open });
  const rows = friendsApi.friends;
  const sendDm = useMutation(api.messages.send);
  const markRead = useMutation(api.messages.markThreadRead);
  const threadMessages = useQuery(
    api.messages.listWithPeer,
    open && selectedPeer
      ? { peerUserId: selectedPeer.id as never, limit: 50 }
      : "skip",
  );

  const messages: Message[] = useMemo(() => {
    if (!selectedPeer || !threadMessages) return [];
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
  }, [threadMessages, selectedPeer]);

  useEffect(() => {
    if (!open) {
      openedRef.current = false;
      lastFocusTabRef.current = null;
      setOptionsOpen(false);
      setQuickChatOpen(false);
      return;
    }
    const firstOpen = !openedRef.current;
    if (firstOpen) {
      openedRef.current = true;
      if (tab === "notifications") onNotificationsOpenedRef.current?.();
    }
    setQuickSlots(loadQuickChatSlots(userId));
    setError(null);
  }, [open, tab, userId]);

  useEffect(() => {
    if (!open) return;
    const accepted = rows.filter((r) => r.friendship.status === "accepted");
    onFriendsCountRef.current?.(accepted.length);
  }, [open, rows]);

  // Clear unread while a DM thread is open.
  useEffect(() => {
    if (!open || !selectedPeer) return;
    void markRead({ peerUserId: selectedPeer.id as never }).catch(
      () => undefined,
    );
  }, [open, selectedPeer, markRead]);

  useEffect(() => {
    if (!open) return;
    if (lastFocusTabRef.current === tab) return;
    // Remount restore: prefer shell leave-off focus (highlighted friend / compose).
    // LT/RT tab change: land on first focusable in the new section.
    const remountRestore =
      lastFocusTabRef.current === null ? focusIdRef.current : null;
    lastFocusTabRef.current = tab;
    const id = window.requestAnimationFrame(() => {
      const preferred = remountRestore
        ? panelRef.current?.querySelector<HTMLElement>(
            `[data-console-focus="${CSS.escape(remountRestore)}"]`,
          )
        : null;
      (preferred ??
        panelRef.current?.querySelector<HTMLElement>("[data-console-focus]"))
        ?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, tab]);

  useEffect(() => {
    if (open && tab === "notifications") onNotificationsOpenedRef.current?.();
  }, [open, tab]);

  useEffect(() => {
    if (tab !== "parties") setPartyPickerOpen(false);
  }, [tab]);

  useEffect(() => {
    if (activeSessionId) setPartyPickerOpen(false);
  }, [activeSessionId]);

  // Keep shell leave-off in sync (survives Friends unmount on page swap).
  useEffect(() => {
    if (!open) return;
    publishLeaveOff();
  }, [open, selectedPeer, chatFocused, publishLeaveOff]);

  useEffect(() => {
    const root = panelRef.current;
    if (!open || !root) return;
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      const id = target
        ?.closest?.("[data-console-focus]")
        ?.getAttribute("data-console-focus");
      if (!id) return;
      focusIdRef.current = id;
      publishLeaveOff();
    };
    root.addEventListener("focusin", onFocusIn);
    return () => root.removeEventListener("focusin", onFocusIn);
  }, [open, publishLeaveOff]);

  // Hydrate friendshipId / label once the friends list catches up (deep-link
  // and leave-off may only know the peer user id).
  useEffect(() => {
    if (!selectedPeer) return;
    const row = rows.find((r) => r.peerUserId === selectedPeer.id);
    if (!row) return;
    const label =
      row.peer?.display_name ||
      row.peer?.username ||
      selectedPeer.label ||
      row.peerUserId.slice(0, 8);
    if (
      selectedPeer.friendshipId === row.friendship.id &&
      selectedPeer.label === label
    ) {
      return;
    }
    setSelectedPeer({
      id: row.peerUserId,
      label,
      friendshipId: row.friendship.id,
    });
  }, [rows, selectedPeer]);

  // Shell Y → toggle Quick Chat radial (Select focuses the message log instead).
  // Seed from the current key so remount after tab-away does not replay Y.
  const lastQuickChatKeyRef = useRef(quickChatRequestKey);
  useEffect(() => {
    if (!open || !quickChatRequestKey) return;
    if (quickChatRequestKey === lastQuickChatKeyRef.current) return;
    lastQuickChatKeyRef.current = quickChatRequestKey;
    if (!selectedPeer) return;
    setQuickSlots(loadQuickChatSlots(userId));
    setQuickChatOpen((was) => !was);
    setChatFocused(true);
  }, [quickChatRequestKey, open, selectedPeer, userId]);

  // Leaving Friends sub-tab must never leave Options hanging / auto-reopen.
  useEffect(() => {
    if (tab !== "friends") setOptionsOpen(false);
  }, [tab]);

  // Shell B while Options / Quick Chat / Create Party picker open → dismiss only.
  useEffect(() => {
    if (!open || !overlayDismissKey) return;
    setOptionsOpen(false);
    setQuickChatOpen(false);
    setPartyPickerOpen(false);
  }, [overlayDismissKey, open]);

  // Deep-link peer from shell (Message / notification) — once per peer id.
  // Skip when leave-off already restored a selection (stale chatPeer must not
  // clobber the friend the user left highlighted).
  const linkedPeerRef = useRef<string | null>(null);
  useEffect(() => {
    if (!open || !initialPeerId) {
      linkedPeerRef.current = null;
      return;
    }
    if (linkedPeerRef.current === initialPeerId) return;
    if (leaveOff?.peer && leaveOff.peer.id !== initialPeerId) {
      linkedPeerRef.current = initialPeerId;
      return;
    }
    if (
      leaveOff?.peer?.id === initialPeerId &&
      selectedPeerRef.current?.id === initialPeerId
    ) {
      linkedPeerRef.current = initialPeerId;
      return;
    }
    linkedPeerRef.current = initialPeerId;
    const row = rows.find((r) => r.peerUserId === initialPeerId);
    setSelectedPeer({
      id: initialPeerId,
      label:
        initialPeerLabel ||
        row?.peer?.display_name ||
        row?.peer?.username ||
        initialPeerId.slice(0, 8),
      friendshipId: row?.friendship.id ?? "",
    });
    setChatFocused(true);
    focusIdRef.current = "friends-chat-compose";
    if (tab !== "friends") onTabChange("friends");
  }, [
    open,
    initialPeerId,
    initialPeerLabel,
    leaveOff?.peer,
    rows,
    tab,
    onTabChange,
  ]);

  // Auto-select first online (then in-game, then any) when Friends opens empty.
  const autoSelectDoneRef = useRef(false);
  useEffect(() => {
    if (!open) {
      autoSelectDoneRef.current = false;
      return;
    }
    if (tab !== "friends") return;
    if (autoSelectDoneRef.current) return;
    if (selectedPeerRef.current || leaveOff?.peer || initialPeerId) {
      autoSelectDoneRef.current = true;
      return;
    }
    const accepted = rows.filter((r) => r.friendship.status === "accepted");
    if (accepted.length === 0) return;
    const ranked = [...accepted].sort((a, b) => {
      const pa = a.peer
        ? presenceRank(resolvePresence(a.peer).status)
        : 3;
      const pb = b.peer
        ? presenceRank(resolvePresence(b.peer).status)
        : 3;
      return pa - pb;
    });
    const pick = ranked[0];
    if (!pick) return;
    autoSelectDoneRef.current = true;
    const label =
      pick.peer?.display_name ||
      pick.peer?.username ||
      pick.peerUserId.slice(0, 8);
    setSelectedPeer({
      id: pick.peerUserId,
      label,
      friendshipId: pick.friendship.id,
    });
  }, [open, tab, rows, leaveOff?.peer, initialPeerId]);

  const scrollChatToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    const el = bubblesRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
  }, []);

  // New peer → always land on latest.
  useEffect(() => {
    stickChatToBottomRef.current = true;
  }, [selectedPeer?.id]);

  // Default to latest when pinned (load / send / inbound while near bottom).
  useEffect(() => {
    if (!selectedPeer || !stickChatToBottomRef.current) return;
    const id = window.requestAnimationFrame(() => {
      scrollChatToBottom("auto");
    });
    return () => window.cancelAnimationFrame(id);
  }, [messages, selectedPeer, scrollChatToBottom]);

  // Highlighted message log → right stick scrolls older/newer (Jacob option 1).
  // No Select-to-enter; D-pad Up/Down also scroll via shell onDirection.
  useEffect(() => {
    if (!open || !selectedPeer || optionsOpen || quickChatOpen) return;
    let raf = 0;
    const tick = () => {
      const log = panelRef.current?.querySelector<HTMLElement>(
        '[data-console-focus="friends-chat-messages"]',
      );
      const focused = Boolean(
        log &&
          (log.classList.contains("is-focused") ||
            document.activeElement === log),
      );
      if (focused && log) {
        const pads = navigator.getGamepads?.() ?? [];
        const pad = Array.from(pads).find((p) => p != null) ?? null;
        const rsY = pad?.axes[3] ?? 0;
        if (Math.abs(rsY) > 0.22) {
          log.scrollTop += rsY * 22;
          stickChatToBottomRef.current =
            log.scrollHeight - log.scrollTop - log.clientHeight < 96;
        }
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [open, selectedPeer, optionsOpen, quickChatOpen]);

  useEffect(() => {
    if (!onFocusContextChange) return;
    if (quickChatOpen) onFocusContextChange("quickchat");
    else if (optionsOpen) onFocusContextChange("options");
    else if (chatFocused && selectedPeer) onFocusContextChange("chat");
    else if (selectedPeer) onFocusContextChange("dm");
    else if (tab === "friends") onFocusContextChange("list");
    else onFocusContextChange("other");
  }, [
    onFocusContextChange,
    quickChatOpen,
    optionsOpen,
    chatFocused,
    selectedPeer,
    tab,
  ]);

  /** Hover / D-pad focus — fill the right chat pane without stealing focus. */
  const previewFriend = useCallback((row: FriendRow) => {
    const label =
      row.peer?.display_name ||
      row.peer?.username ||
      row.peerUserId.slice(0, 8);
    setSelectedPeer((prev) => {
      if (
        prev?.id === row.peerUserId &&
        prev.friendshipId === row.friendship.id
      ) {
        return prev;
      }
      return {
        id: row.peerUserId,
        label,
        friendshipId: row.friendship.id,
      };
    });
    setDraft("");
    setNotice(null);
    // Stay in list context so A/X open Options; Right then reaches compose.
    setChatFocused(false);
  }, []);

  /** Focus compose and raise OSK — used by Send Message / Message. */
  const focusComposeWithOsk = useCallback(() => {
    window.requestAnimationFrame(() => {
      const el = panelRef.current?.querySelector<HTMLInputElement>(
        '[data-console-focus="friends-chat-compose"]',
      );
      el?.focus({ preventScroll: true });
      if (el) {
        window.dispatchEvent(
          new CustomEvent("vexis:open-osk", { detail: el }),
        );
      }
    });
  }, []);

  /** Options → Send Message / Message button — land on compose + OSK. */
  const enterChat = useCallback(
    (row: FriendRow) => {
      const label =
        row.peer?.display_name ||
        row.peer?.username ||
        row.peerUserId.slice(0, 8);
      setSelectedPeer({
        id: row.peerUserId,
        label,
        friendshipId: row.friendship.id,
      });
      setDraft("");
      setNotice(null);
      setChatFocused(true);
      setOptionsOpen(false);
      focusComposeWithOsk();
    },
    [focusComposeWithOsk],
  );

  const openFriendOptions = useCallback(
    (row: FriendRow) => {
      previewFriend(row);
      setOptionsOpen(true);
    },
    [previewFriend],
  );

  // Shell X / Start → open friend options only on a *new* key bump.
  // Works with a DM open on Friends, Parties & Groups, or Notifications.
  // Seed from the current key so remount after tab-away / profile leave-off
  // does not treat a stale bump as a fresh Start (would reopen Options).
  const lastOptionsKeyRef = useRef(optionsRequestKey);
  useEffect(() => {
    if (!open || !optionsRequestKey) return;
    if (optionsRequestKey === lastOptionsKeyRef.current) return;
    lastOptionsKeyRef.current = optionsRequestKey;
    const focused = panelRef.current?.querySelector<HTMLElement>(
      ".friend-row.is-focused[data-console-focus], .friend-row.is-selected[data-console-focus]",
    );
    const focusId = focused?.getAttribute("data-console-focus") ?? "";
    const friendshipId = focusId.startsWith("friends-row-")
      ? focusId.slice("friends-row-".length)
      : "";
    const focusedRow = friendshipId
      ? rows.find((r) => r.friendship.id === friendshipId)
      : null;
    if (focusedRow) {
      openFriendOptions(focusedRow);
      return;
    }
    if (!selectedPeer) return;
    setOptionsOpen(true);
  }, [optionsRequestKey, open, selectedPeer, rows, openFriendOptions]);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    if (!username.trim()) return;
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await friendsApi.sendRequest(username.trim());
      trackBountyFriendInvite(userId);
      setUsername("");
      setNotice("Friend request sent.");
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function onRespond(
    friendshipId: string,
    status: "accepted" | "blocked",
  ) {
    const peerRow = rows.find((r) => r.friendship.id === friendshipId);
    const peerName =
      peerRow?.peer?.display_name ||
      peerRow?.peer?.username ||
      "your friend";
    setActionBusy(true);
    setError(null);
    try {
      if (onRespondFriendRequestRef.current) {
        await onRespondFriendRequestRef.current(friendshipId, status);
      } else {
        await friendsApi.respond(friendshipId, status);
        if (status === "accepted") {
          notifyFriendshipAccepted(
            userId,
            peerName,
            friendshipId,
            peerRow?.peerUserId,
          );
        }
        onNotificationsRefreshRef.current?.();
      }
      setNotice(
        status === "accepted" ? "Friend request accepted." : "Request denied.",
      );
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function onCancel(friendshipId: string) {
    setActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await friendsApi.cancel(friendshipId);
      setNotice("Friend request cancelled.");
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function sendMessage(text: string) {
    if (!selectedPeer) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    setActionBusy(true);
    setError(null);
    try {
      await sendDm({
        peerUserId: selectedPeer.id as never,
        body: trimmed,
      });
      stickChatToBottomRef.current = true;
      setDraft("");
      trackBountySquadChat(userId);
      onMedalUnlock?.("sys_first_dm");
      window.requestAnimationFrame(() => scrollChatToBottom("smooth"));
    } catch (err) {
      setError(formatErr(err));
    } finally {
      setActionBusy(false);
    }
  }

  async function onComposeSubmit(e: FormEvent) {
    e.preventDefault();
    await sendMessage(draft);
  }

  const inviteSelectedToCoOp = useCallback(() => {
    if (!selectedPeer || !onInviteToSession) return;
    if (!activeSessionId) {
      setNotice("Start a Co-Op session first, then invite from chat.");
      return;
    }
    setActionBusy(true);
    setError(null);
    void onInviteToSession(selectedPeer.id, selectedPeer.label)
      .then(() => {
        setNotice(`Invited ${selectedPeer.label} to Co-Op`);
      })
      .catch((err) => setError(formatErr(err)))
      .finally(() => setActionBusy(false));
  }, [selectedPeer, onInviteToSession, activeSessionId]);

  async function onOptionsSelect(action: FriendOptionsAction) {
    if (!selectedPeer) {
      setOptionsOpen(false);
      return;
    }
    if (action === "cancel") {
      setOptionsOpen(false);
      return;
    }
    if (action === "message") {
      setOptionsOpen(false);
      setChatFocused(true);
      onOpenChat?.(selectedPeer.id, selectedPeer.label);
      focusComposeWithOsk();
      return;
    }
    if (action === "profile") {
      setOptionsOpen(false);
      onOpenProfile?.(selectedPeer.id, selectedPeer.label);
      return;
    }
    if (action === "remove") {
      setActionBusy(true);
      setError(null);
      try {
        await friendsApi.remove(selectedPeer.friendshipId);
        setNotice(`Removed ${selectedPeer.label}`);
        setSelectedPeer(null);
        setOptionsOpen(false);
      } catch (err) {
        setError(formatErr(err));
      } finally {
        setActionBusy(false);
      }
    }
  }

  const partyHostGames = useMemo(() => {
    return [...games]
      .filter((g) => isNetplayAllowlistedSystem(g.consoleSystem))
      .sort((a, b) => {
        const ta = a.lastPlayedAt ? Date.parse(a.lastPlayedAt) : 0;
        const tb = b.lastPlayedAt ? Date.parse(b.lastPlayedAt) : 0;
        if (tb !== ta) return tb - ta;
        return a.title.localeCompare(b.title);
      })
      .slice(0, PARTY_HOST_PICKER_LIMIT);
  }, [games]);

  const beginCreateParty = useCallback(() => {
    setError(null);
    if (activeSessionId) {
      setNotice(
        activeGameTitle
          ? `Your party is live on ${activeGameTitle} — invite a friend from chat.`
          : "Your party is live — invite a friend from chat.",
      );
      setPartyPickerOpen(false);
      return;
    }
    if (!onHostCoOp) {
      setNotice("Host Co-Op isn't available right now. Try again from a game.");
      return;
    }
    if (partyHostGames.length === 0) {
      setNotice(
        "Add an NES, SNES, Genesis, N64, or Game Boy title to Host Co-Op.",
      );
      setPartyPickerOpen(false);
      return;
    }
    setNotice(null);
    setPartyPickerOpen(true);
    window.requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>(
          '[data-console-focus="friends-party-host-0"]',
        )
        ?.focus();
    });
  }, [activeSessionId, activeGameTitle, onHostCoOp, partyHostGames.length]);

  const hostPartyGame = useCallback(
    (gameId: string) => {
      if (!onHostCoOp) return;
      setError(null);
      setNotice(null);
      setPartyPickerOpen(false);
      onHostCoOp(gameId);
    },
    [onHostCoOp],
  );

  if (!open) return null;

  const pending = rows.filter(
    (r) =>
      r.friendship.status === "pending" &&
      r.friendship.addressee_id === userId,
  );
  const outgoing = rows.filter(
    (r) =>
      r.friendship.status === "pending" &&
      r.friendship.requester_id === userId,
  );
  const accepted = rows.filter((r) => r.friendship.status === "accepted");
  const onlineFriends = sortFriendsByPresence(accepted.filter(isFriendOnline));
  const offlineFriends = sortFriendsByPresence(
    accepted.filter((r) => !isFriendOnline(r)),
  );

  const activeTabLabel =
    FRIENDS_SUB_TABS.find((t) => t.id === tab)?.label ?? "Friends";

  function renderAcceptedCard(row: FriendRow) {
    const selected = selectedPeer?.id === row.peerUserId;
    const vx = row.peer?.vx_score ?? 0;
    return (
      <FriendCard
        key={row.friendship.id}
        row={row}
        selected={selected}
        onPreview={() => previewFriend(row)}
        onActivate={() => enterChat(row)}
        onOpenOptions={() => openFriendOptions(row)}
        focusId={`friends-row-${row.friendship.id}`}
        trailing={
          <span className="vx-pill friends-row-vx" title="VX">
            <span className="vx-pill-label">VX</span>
            {vx}
          </span>
        }
      />
    );
  }

  const selectedRow = selectedPeer
    ? accepted.find((r) => r.peerUserId === selectedPeer.id) ??
      rows.find((r) => r.peerUserId === selectedPeer.id) ??
      null
    : null;
  const selectedPresence = selectedRow?.peer
    ? resolvePresence(selectedRow.peer)
    : {
        status: "offline" as const,
        current_game_title: null,
        current_console: null,
        stale: false,
      };
  const selectedStatusLabel = selectedRow?.peer
    ? presenceChromeLabel(selectedRow.peer, { density: "compact" })
    : "Offline";
  const selectedVx = selectedRow?.peer?.vx_score ?? 0;

  return (
    <div
      className="friends-bpm screen-pad animate-fade-up"
      ref={panelRef}
      data-friends-chat-panel="true"
      data-friends-page="true"
    >
      <header className="friends-bpm-head">
        <div>
          <p className="friends-chat-kicker">Social</p>
          <h1 className="friends-bpm-title">Friends &amp; Chat</h1>
        </div>
        <p className="friends-bpm-shoulder-hint" aria-hidden>
          LT / RT · {activeTabLabel}
        </p>
      </header>

      <nav className="friends-bpm-tabs" aria-label="Friends sections">
        {FRIENDS_SUB_TABS.map((t) => {
          // Friends (N) = online only; Notifications (N) = unread/unseen only.
          // Parties & Groups stays unlabeled — no misleading all-count.
          const count =
            t.id === "friends"
              ? onlineFriends.length
              : t.id === "notifications"
                ? notificationsUnread
                : 0;
          const showCount =
            t.id === "friends" || (t.id === "notifications" && count > 0);
          return (
            <button
              key={t.id}
              type="button"
              className={`friends-chat-tab console-focusable ${tab === t.id ? "is-active" : ""}`}
              data-console-focus={`friends-tab-${t.id}`}
              tabIndex={0}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => onTabChange(t.id)}
            >
              {t.label}
              {showCount ? (
                <span className="friends-chat-tab-count"> ({count})</span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="friends-bpm-split">
        <div className="friends-bpm-list">
          {tab === "notifications" ? (
            <NotificationsBody
              items={notifications}
              busy={actionBusy}
              onRespond={onRespond}
              onRespondInvite={onRespondSessionInvite}
              onClearAll={onNotificationsClearAll}
              onOpenChat={(peerId, label) => {
                const row = rows.find((r) => r.peerUserId === peerId);
                setSelectedPeer({
                  id: peerId,
                  label:
                    label ||
                    row?.peer?.display_name ||
                    row?.peer?.username ||
                    peerId.slice(0, 8),
                  friendshipId: row?.friendship.id ?? "",
                });
                setChatFocused(true);
                focusIdRef.current = "friends-chat-compose";
                onTabChange("friends");
              }}
            />
          ) : null}

          {tab === "friends" ? (
            <div className="friends-chat-friends">
              <form className="friends-invite-row" onSubmit={onAdd}>
                <label className="friends-invite-field">
                  <span>Invite by username</span>
                  <input
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="player_two"
                    minLength={3}
                    required
                    aria-label="Invite friend by username"
                    className="console-focusable"
                    data-console-focus="friends-panel-add"
                    data-osk="friends-panel-add"
                    tabIndex={0}
                  />
                </label>
                <button
                  type="submit"
                  className="console-cta friends-invite-send console-focusable"
                  disabled={actionBusy}
                  data-console-focus="friends-panel-send"
                  tabIndex={0}
                >
                  Invite friends
                </button>
                <button
                  type="button"
                  className="console-ghost-btn friends-invite-refresh console-focusable"
                  onClick={() => {
                    setError(null);
                    setNotice(
                      friendsApi.loading
                        ? "Loading friends…"
                        : "Friends list is live.",
                    );
                  }}
                  disabled={actionBusy}
                  data-console-focus="friends-panel-refresh"
                  tabIndex={0}
                >
                  Refresh
                </button>
              </form>

              {error ? (
                <p className="friends-chat-msg is-error">{error}</p>
              ) : null}
              {notice ? (
                <p className="friends-chat-msg is-notice">{notice}</p>
              ) : null}

              {pending.length > 0 ? (
                <Section title="Incoming">
                  {pending.map((row) => (
                    <FriendCard
                      key={row.friendship.id}
                      row={row}
                      trailing={
                        <div className="friends-chat-actions">
                          <button
                            type="button"
                            className="console-cta console-focusable"
                            disabled={actionBusy}
                            data-console-focus={`friends-panel-accept-${row.friendship.id}`}
                            tabIndex={0}
                            onClick={() =>
                              onRespond(row.friendship.id, "accepted")
                            }
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            className="console-ghost-btn console-focusable"
                            disabled={actionBusy}
                            data-console-focus={`friends-panel-block-${row.friendship.id}`}
                            tabIndex={0}
                            onClick={() =>
                              onRespond(row.friendship.id, "blocked")
                            }
                          >
                            Deny
                          </button>
                        </div>
                      }
                    />
                  ))}
                </Section>
              ) : null}

              {outgoing.length > 0 ? (
                <Section title="Outgoing">
                  {outgoing.map((row) => (
                    <FriendCard
                      key={row.friendship.id}
                      row={row}
                      trailing={
                        <div className="friends-chat-actions">
                          <span className="friends-chat-pending">Pending</span>
                          <button
                            type="button"
                            className="console-ghost-btn console-focusable"
                            disabled={actionBusy}
                            data-console-focus={`friends-panel-cancel-${row.friendship.id}`}
                            tabIndex={0}
                            onClick={() => void onCancel(row.friendship.id)}
                          >
                            Cancel
                          </button>
                        </div>
                      }
                    />
                  ))}
                </Section>
              ) : null}

              {activeSessionId && onInviteToSession ? (
                <p className="friends-chat-msg is-notice" role="status">
                  Playing{activeGameTitle ? ` ${activeGameTitle}` : ""} — invite
                  a friend to join your netplay lobby.
                </p>
              ) : null}

              {accepted.length === 0 ? (
                <Section title="Friends">
                  <div className="console-empty friends-chat-empty">
                    <p className="font-display text-lg">No friends yet</p>
                    <p className="mt-2 text-sm text-console-muted">
                      Add someone by username once they have signed up.
                    </p>
                  </div>
                </Section>
              ) : (
                <>
                  <Section title={`Online (${onlineFriends.length})`}>
                    {onlineFriends.length === 0 ? (
                      <p className="friends-chat-pending">No one online</p>
                    ) : (
                      onlineFriends.map((row) => renderAcceptedCard(row))
                    )}
                  </Section>
                  <Section title={`Offline (${offlineFriends.length})`}>
                    {offlineFriends.length === 0 ? (
                      <p className="friends-chat-pending">No offline friends</p>
                    ) : (
                      offlineFriends.map((row) => renderAcceptedCard(row))
                    )}
                  </Section>
                </>
              )}
            </div>
          ) : null}

          {tab === "parties" ? (
            <div className="friends-parties-empty">
              {error ? (
                <p className="friends-chat-msg is-error">{error}</p>
              ) : null}
              {notice ? (
                <p className="friends-chat-msg is-notice">{notice}</p>
              ) : null}
              <div className="friends-parties-block">
                <h3 className="friends-chat-section-title">Start a Party</h3>
                <button
                  type="button"
                  className="friends-create-party-btn console-cta console-focusable"
                  data-console-focus="friends-create-party"
                  tabIndex={0}
                  onClick={beginCreateParty}
                >
                  + Create Party
                </button>
                <p className="friends-parties-hint">
                  Pick a Co-Op game, host, then invite friends from chat.
                </p>
                {partyPickerOpen && !activeSessionId ? (
                  <ul className="friends-party-host-list" role="list">
                    {partyHostGames.map((game, index) => (
                      <li key={game.id}>
                        <button
                          type="button"
                          className="friends-start-party-card console-focusable"
                          data-console-focus={`friends-party-host-${index}`}
                          tabIndex={0}
                          disabled={actionBusy || !onHostCoOp}
                          onClick={() => hostPartyGame(game.id)}
                        >
                          <PartyHostCover
                            cover={partyHostCoverUrl(game)}
                            title={game.title}
                          />
                          <span className="friends-start-party-copy">
                            <span className="friends-start-party-kicker">
                              {game.consoleSystem || "Co-Op"}
                            </span>
                            <span className="friends-start-party-title">
                              {game.title}
                            </span>
                            <span className="friends-start-party-meta">
                              Host Co-Op and open a lobby for friends
                            </span>
                            <span
                              className="friends-start-party-prompt"
                              aria-hidden
                            >
                              A Host
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div className="friends-parties-block">
                <h3 className="friends-chat-section-title">Active Parties</h3>
                {activeSessionId ? (
                  <div className="friends-party-active-card" role="status">
                    <p className="friends-party-active-title">
                      {activeGameTitle
                        ? `Hosting ${activeGameTitle}`
                        : "Your party is live"}
                    </p>
                    <p className="friends-parties-hint">
                      Invite friends from chat to join.
                    </p>
                  </div>
                ) : (
                  <p className="friends-chat-pending">No active parties</p>
                )}
              </div>
              <div className="friends-parties-block">
                <h3 className="friends-chat-section-title">Saved Groups</h3>
                <p className="friends-chat-pending">None saved yet</p>
              </div>
            </div>
          ) : null}
        </div>

        <aside
          className="friends-bpm-chat"
          onFocusCapture={() => setChatFocused(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setChatFocused(false);
            }
          }}
        >
          {!selectedPeer ? (
            <div className="friends-bpm-chat-empty">
              <p className="font-display text-lg">
                SELECT A FRIEND OR GROUP TO START.
              </p>
            </div>
          ) : (
            <>
              <header className="friends-bpm-chat-head">
                <div className="friends-bpm-chat-identity">
                  <VexisAvatar // pragma: allowlist secret
                    className="friends-bpm-chat-avatar"
                    src={selectedRow?.peer?.avatar_url}
                    size={52}
                    status={selectedPresence.status}
                    showStatus
                    frameId={selectedRow?.peer?.avatar_frame}
                    alt=""
                  />
                  <div className="friends-bpm-chat-meta min-w-0">
                    <div className="friends-bpm-chat-name-row">
                      <h2 className="friends-bpm-chat-name truncate">
                        {selectedPeer.label}
                      </h2>
                      <span className="vx-pill friends-bpm-chat-vx" title="VX">
                        <span className="vx-pill-label">VX</span>
                        {selectedVx}
                      </span>
                    </div>
                    <p className="friends-bpm-chat-status">
                      <span
                        className={`friend-status-pill status-${selectedPresence.status}`}
                      >
                        {selectedStatusLabel}
                      </span>
                    </p>
                  </div>
                </div>
                <div className="friends-bpm-chat-head-actions">
                  {/* Start Voice hidden until voice is ready (Jacob dogfood). */}
                  <button
                    type="button"
                    className="friends-chat-head-action console-focusable"
                    data-console-focus="friends-chat-invite-header"
                    tabIndex={0}
                    disabled={actionBusy || !onInviteToSession}
                    onClick={() => inviteSelectedToCoOp()}
                    onFocus={() => setChatFocused(true)}
                  >
                    Invite
                  </button>
                  <button
                    type="button"
                    className="friends-chat-head-action console-focusable"
                    data-console-focus="friends-chat-view-profile"
                    tabIndex={0}
                    onClick={() =>
                      onOpenProfile?.(selectedPeer.id, selectedPeer.label)
                    }
                    onFocus={() => setChatFocused(true)}
                  >
                    View Profile
                  </button>
                </div>
              </header>
              <div
                ref={bubblesRef}
                className="friends-bpm-chat-bubbles chat-bubbles console-focusable"
                data-console-focus="friends-chat-messages"
                tabIndex={0}
                role="log"
                aria-label={`Messages with ${selectedPeer.label}`}
                aria-live="polite"
                onFocus={() => setChatFocused(true)}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  stickChatToBottomRef.current =
                    el.scrollHeight - el.scrollTop - el.clientHeight < 96;
                }}
              >
                <div className="friends-bpm-chat-bubbles-inner">
                  {messages.length === 0 ? (
                    <p className="text-sm text-console-muted friends-bpm-chat-empty-thread">
                      No messages yet — say hello.
                    </p>
                  ) : (
                    messages.map((m, i) => {
                      const mine = m.sender_id === userId;
                      const prev = messages[i - 1];
                      const when = m.created_at ?? null;
                      const prevWhen = prev?.created_at ?? null;
                      const showDayDivider = shouldShowChatDivider(
                        when,
                        prevWhen,
                      );
                      const showTimeCluster =
                        !showDayDivider &&
                        shouldShowTimeCluster(when, prevWhen);
                      const clusterStart =
                        showDayDivider ||
                        showTimeCluster ||
                        !prev ||
                        prev.sender_id !== m.sender_id;
                      const showAvatar = !mine && clusterStart;
                      const dayLabel = showDayDivider
                        ? formatChatDivider(when)
                        : "";
                      const clusterLabel = showTimeCluster
                        ? formatTimeCluster(when)
                        : "";
                      const absolute = formatAbsolute(when);
                      const softClock = formatBubbleClock(when);
                      return (
                        <div key={m.id} className="chat-cluster-slot">
                          {showDayDivider && dayLabel ? (
                            <div
                              className="chat-time-divider is-day"
                              role="separator"
                            >
                              <span className="chat-time-divider-pill">
                                {dayLabel}
                              </span>
                            </div>
                          ) : null}
                          {showTimeCluster && clusterLabel ? (
                            <div
                              className="chat-time-divider is-cluster"
                              role="separator"
                            >
                              <span className="chat-time-divider-pill">
                                {clusterLabel}
                              </span>
                            </div>
                          ) : null}
                          <div
                            className={`chat-row ${mine ? "is-mine" : "is-theirs"} ${clusterStart ? "is-cluster-start" : "is-tight"}`}
                          >
                            <div className="chat-row-avatar" aria-hidden>
                              {showAvatar ? (
                                <VexisAvatar // pragma: allowlist secret
                                  src={selectedRow?.peer?.avatar_url}
                                  size={30}
                                  frameId={selectedRow?.peer?.avatar_frame}
                                  alt=""
                                />
                              ) : null}
                            </div>
                            <div className="chat-row-stack">
                              <div
                                className={`chat-bubble ${mine ? "is-mine" : ""} ${clusterStart ? "" : "is-tight"}`}
                                title={absolute || undefined}
                              >
                                <span className="chat-bubble-body">
                                  {m.body}
                                </span>
                              </div>
                              {softClock ? (
                                <time
                                  className="chat-bubble-soft-time"
                                  dateTime={when ?? undefined}
                                >
                                  {softClock}
                                </time>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              <form
                className="chat-compose friends-bpm-compose"
                onSubmit={onComposeSubmit}
                data-friends-compose="true"
              >
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Type a message…"
                  maxLength={4096}
                  disabled={actionBusy}
                  className="console-focusable"
                  data-console-focus="friends-chat-compose"
                  data-osk="friends-chat-compose"
                  data-osk-submit="true"
                  tabIndex={0}
                  onFocus={() => setChatFocused(true)}
                />
                {/*
                  Keep Send in the spatial graph even when the draft is empty.
                  Never `disabled={!draft.trim()}` — that drops it from pad
                  harvest so D-pad Right from compose can never reach it.
                  Empty drafts are rejected in sendMessage / onComposeSubmit.
                */}
                <button
                  type="submit"
                  className="console-cta console-focusable friends-bpm-send"
                  disabled={actionBusy}
                  data-console-focus="friends-chat-send"
                  tabIndex={0}
                >
                  Send
                </button>
              </form>
            </>
          )}
        </aside>
      </div>

      <FriendOptionsMenu
        open={optionsOpen}
        friendName={selectedPeer?.label ?? "Friend"}
        onSelect={(a) => void onOptionsSelect(a)}
        onClose={() => setOptionsOpen(false)}
      />

      <QuickChatRadial
        open={quickChatOpen}
        slots={quickSlots}
        onSend={(text) => {
          setQuickChatOpen(false);
          void sendMessage(text);
        }}
        onClose={() => setQuickChatOpen(false)}
      />
    </div>
  );
}

const KIND_LABEL: Record<ShellNotification["kind"], string> = {
  friend_request: "Friends",
  friendship: "Friends",
  chat: "Chat",
  invite: "Invite",
  medal: "Medal",
};

function NotificationTime({ createdAt }: { createdAt: string }) {
  const absolute = formatAbsolute(createdAt);
  return (
    <time
      className="friends-chat-notify-time"
      dateTime={createdAt}
      title={absolute || undefined}
    >
      {formatRelative(createdAt)}
    </time>
  );
}

type NotifyFilter = "all" | "invites" | "medals" | "system";

const NOTIFY_FILTERS: { id: NotifyFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "invites", label: "Invites" },
  { id: "medals", label: "Medals" },
  { id: "system", label: "System" },
];

function matchesNotifyFilter(
  item: ShellNotification,
  filter: NotifyFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "invites") {
    return item.kind === "invite" || item.kind === "friend_request";
  }
  if (filter === "medals") return item.kind === "medal";
  return item.kind === "friendship" || item.kind === "chat";
}

function NotificationsBody({
  items,
  busy,
  onRespond,
  onRespondInvite,
  onClearAll,
  onOpenChat,
}: {
  items: ShellNotification[];
  busy: boolean;
  onRespond: (
    friendshipId: string,
    status: "accepted" | "blocked",
  ) => void | Promise<void>;
  onRespondInvite?: (
    inviteId: string,
    action: "accepted" | "declined",
    sessionId?: string | null,
  ) => Promise<void>;
  onClearAll?: () => void;
  onOpenChat?: (peerUserId: string, label: string) => void;
}) {
  const [filter, setFilter] = useState<NotifyFilter>("all");
  const visible = items.filter((item) => matchesNotifyFilter(item, filter));

  return (
    <div className="friends-notify-pane">
      <div className="friends-notify-toolbar">
        <div
          className="friends-notify-filters"
          role="tablist"
          aria-label="Notification filters"
        >
          {NOTIFY_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`friends-notify-filter console-focusable${filter === f.id ? " is-active" : ""}`}
              data-console-focus={`friends-notify-filter-${f.id}`}
              tabIndex={0}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>
        {onClearAll && items.length > 0 ? (
          <button
            type="button"
            className="friends-notify-clear console-focusable"
            data-console-focus="friends-notify-clear"
            tabIndex={0}
            disabled={busy}
            onClick={() => onClearAll()}
          >
            Clear All
          </button>
        ) : null}
      </div>

      {visible.length === 0 ? (
        <div className="console-empty friends-chat-empty">
          <p className="font-display text-lg">
            {items.length === 0
              ? "You\u2019re all caught up"
              : "Nothing in this filter"}
          </p>
          <p className="mt-2 text-sm text-console-muted">
            {items.length === 0
              ? "Friend requests, party invites, chats, and Medal unlocks land here."
              : "Try All, or clear filters after new activity."}
          </p>
        </div>
      ) : (
    <ul className="friends-chat-notify-list">
      {visible.map((item) => {
        const friendshipId =
          item.friendshipId ||
          (item.kind === "friend_request" && item.id.startsWith("friend-")
            ? item.id.slice("friend-".length)
            : null);
        const canRespondFriend =
          item.kind === "friend_request" && Boolean(friendshipId);
        const inviteId = item.sessionInviteId;
        const canRespondInvite =
          item.kind === "invite" &&
          Boolean(inviteId) &&
          Boolean(onRespondInvite);
        const showSender =
          Boolean(item.fromName) ||
          item.kind === "chat" ||
          item.kind === "friend_request";
        // Any social row with a peer id opens that friend's chat on click.
        const canOpenChat =
          Boolean(item.fromUserId) &&
          (item.kind === "chat" ||
            item.kind === "friend_request" ||
            item.kind === "friendship" ||
            item.kind === "invite");
        const medalId = medalIdFromNotification(item);
        const medal = medalId
          ? medalById(medalId) ??
            (/^ra-\d+$/i.test(medalId)
              ? synthesizeRaMedalEntry(medalId)
              : undefined)
          : undefined;
        const openPeerChat = () => {
          if (!item.fromUserId) return;
          onOpenChat?.(item.fromUserId, item.fromName || item.title);
        };

        return (
          <li key={item.id} className="friends-chat-notify-item">
            <div
              className={`friends-chat-notify-row${item.kind === "medal" ? " has-medal" : ""}${canOpenChat ? " is-openable console-focusable" : ""}`}
              role={canOpenChat ? "button" : undefined}
              data-console-focus={
                canOpenChat ? `friends-notify-open-${item.id}` : undefined
              }
              tabIndex={canOpenChat ? 0 : undefined}
              onClick={canOpenChat ? openPeerChat : undefined}
              onKeyDown={
                canOpenChat
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openPeerChat();
                      }
                    }
                  : undefined
              }
            >
              {/*
                Passive rows (medals / friendship / chat) stay visible but are
                NOT pad targets — full-width medal cards stole Down from
                Accept/Deny. Only interactive controls enter the spatial graph.
              */}
              <div className="friends-chat-notify-main">
                {item.kind === "medal" ? (
                  <MedalBadge
                    medalId={medal?.id ?? medalId ?? "medal"}
                    iconName={
                      item.iconName ??
                      medal?.icon_name ??
                      (/^ra-\d+$/i.test(medalId ?? "") ? "ra" : "medal")
                    }
                    tier={medal?.tier ?? "standard"}
                    size={22}
                    className="friends-chat-notify-medal"
                    imageSrc={resolveMedalNotificationImageSrc(item)}
                  />
                ) : showSender ? (
                  <VexisAvatar // pragma: allowlist secret
                    className="friends-chat-notify-avatar"
                    src={item.fromAvatarUrl}
                    size={32}
                    alt=""
                  />
                ) : null}
                <div className="friends-chat-notify-copy">
                  <div className="friends-chat-notify-meta">
                    <span className="friends-chat-notify-kind">
                      {KIND_LABEL[item.kind]}
                    </span>
                    {item.createdAt ? (
                      <NotificationTime createdAt={item.createdAt} />
                    ) : null}
                  </div>
                  <span className="friends-chat-notify-title">{item.title}</span>
                  {item.body ? (
                    <span className="friends-chat-notify-body">{item.body}</span>
                  ) : null}
                </div>
              </div>
              {canRespondFriend && friendshipId ? (
                <div className="friends-chat-notify-actions">
                  <button
                    type="button"
                    className="console-cta console-focusable"
                    disabled={busy}
                    data-console-focus={`friends-notify-accept-${friendshipId}`}
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      void onRespond(friendshipId, "accepted");
                    }}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn console-focusable"
                    disabled={busy}
                    data-console-focus={`friends-notify-deny-${friendshipId}`}
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      void onRespond(friendshipId, "blocked");
                    }}
                  >
                    Decline
                  </button>
                </div>
              ) : null}
              {canRespondInvite && inviteId && onRespondInvite ? (
                <div className="friends-chat-notify-actions">
                  <button
                    type="button"
                    className="console-cta console-focusable"
                    disabled={busy}
                    data-console-focus={`friends-notify-invite-join-${inviteId}`}
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      void onRespondInvite(
                        inviteId,
                        "accepted",
                        item.sessionId,
                      );
                    }}
                  >
                    Join
                  </button>
                  <button
                    type="button"
                    className="console-ghost-btn console-focusable"
                    disabled={busy}
                    data-console-focus={`friends-notify-invite-decline-${inviteId}`}
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      void onRespondInvite(
                        inviteId,
                        "declined",
                        item.sessionId,
                      );
                    }}
                  >
                    Decline
                  </button>
                </div>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
      )}
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="friends-chat-section">
      <h3 className="friends-chat-section-title">{title}</h3>
      <div className="friends-chat-section-list">{children}</div>
    </section>
  );
}

function FriendCard({
  row,
  trailing,
  selected,
  onPreview,
  onActivate,
  onOpenOptions,
  focusId,
}: {
  row: FriendRow;
  trailing?: ReactNode;
  selected?: boolean;
  /** Focus / hover — populate chat pane immediately. */
  onPreview?: () => void;
  /** A / click — focus compose + OSK (Message). */
  onActivate?: () => void;
  /** X / shell — open Options popup. */
  onOpenOptions?: () => void;
  focusId?: string;
}) {
  const name =
    row.peer?.display_name || row.peer?.username || row.peerUserId.slice(0, 8);
  const presence = row.peer
    ? resolvePresence(row.peer)
    : {
        status: "offline" as const,
        current_game_title: null,
        current_console: null,
        stale: false,
      };
  const status = presence.status;
  let statusLabel = row.peer
    ? presenceChromeLabel(row.peer, { density: "long" })
    : "Offline";
  if (
    status === "in_game" &&
    presence.current_console &&
    !statusLabel.includes(presence.current_console)
  ) {
    statusLabel = `${statusLabel} • ${presence.current_console}`;
  }
  const activate = onActivate ?? onOpenOptions;
  return (
    <div
      className={`friend-row ${selected ? "is-selected" : ""} ${focusId ? "console-focusable" : ""}`}
      data-console-focus={focusId}
      tabIndex={focusId ? 0 : undefined}
      role={activate ? "button" : undefined}
      onFocus={() => onPreview?.()}
      onMouseEnter={() => onPreview?.()}
      onClick={activate}
      onKeyDown={
        activate
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                activate();
              }
            }
          : undefined
      }
    >
      <VexisAvatar // pragma: allowlist secret
        src={row.peer?.avatar_url}
        size={52}
        status={status}
        showStatus
        frameId={row.peer?.avatar_frame}
        alt=""
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display font-semibold">{name}</p>
        <p className="friend-row-status truncate">{statusLabel}</p>
      </div>
      {trailing}
    </div>
  );
}

function formatErr(err: unknown): string {
  return formatSocialError(err, "Could not reach friends. Check your connection.");
}
