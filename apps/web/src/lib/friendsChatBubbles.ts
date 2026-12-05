import type { Message } from "@retro-gaming/shared";

export const FRIENDS_CHAT_GROUP_MS = 5 * 60 * 1000;

export type FriendsChatBubbleGroup = {
  key: string;
  senderId: string;
  mine: boolean;
  messages: Message[];
  showDivider: boolean;
  dividerLabel: string | null;
};

export function groupFriendsChatMessages(
  messages: Message[],
  userId: string | null,
): FriendsChatBubbleGroup[] {
  const groups: FriendsChatBubbleGroup[] = [];
  for (const msg of messages) {
    const mine = msg.sender_id === userId;
    const ts = messageTime(msg);
    const prev = groups[groups.length - 1];
    const prevLast = prev?.messages[prev.messages.length - 1];
    const prevTs = prevLast ? messageTime(prevLast) : null;
    const gap =
      prevTs != null && ts != null
        ? Math.abs(ts - prevTs)
        : Number.POSITIVE_INFINITY;
    const sameSender =
      prev && prev.senderId === msg.sender_id && gap < FRIENDS_CHAT_GROUP_MS;

    if (sameSender && prev) {
      prev.messages.push(msg);
      continue;
    }

    groups.push({
      key: msg.id,
      senderId: msg.sender_id,
      mine,
      messages: [msg],
      showDivider: !prev || gap >= FRIENDS_CHAT_GROUP_MS,
      dividerLabel: formatFriendsChatDividerLabel(ts),
    });
  }
  return groups;
}

export function messageTime(m: Message): number | null {
  if (!m.created_at) return null;
  const t = Date.parse(m.created_at);
  return Number.isFinite(t) ? t : null;
}

export function formatFriendsChatDividerLabel(ts: number | null): string | null {
  if (ts == null) return null;
  const d = new Date(ts);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    d.getFullYear() === yesterday.getFullYear() &&
    d.getMonth() === yesterday.getMonth() &&
    d.getDate() === yesterday.getDate();
  const time = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  if (sameDay) return `Today · ${time}`;
  if (isYesterday) return `Yesterday · ${time}`;
  const day = d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
  return `${day} · ${time}`;
}

/** Compact time under the last bubble in a group (web/mobile messages). */
export function formatFriendsChatBubbleTime(ts: number | null): string | null {
  if (ts == null) return null;
  return new Date(ts).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function friendsChatBubblePosition(
  index: number,
  total: number,
): "solo" | "first" | "middle" | "last" {
  if (total <= 1) return "solo";
  if (index === 0) return "first";
  if (index === total - 1) return "last";
  return "middle";
}
