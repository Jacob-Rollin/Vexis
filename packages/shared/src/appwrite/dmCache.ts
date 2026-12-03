import type { Message } from "../types";

/** Thread TTL — Realtime appends keep UI fresh; avoid 2×50 re-lists. */
export const DM_THREAD_TTL_MS = 120_000;
export const INBOX_TTL_MS = 120_000;

export const dmThreadMem = new Map<
  string,
  { at: number; data: Message[]; inflight?: Promise<Message[]> }
>();
export const inboxMem = new Map<
  string,
  { at: number; limit: number; data: Message[]; inflight?: Promise<Message[]> }
>();

export function dmThreadKey(userId: string, peerUserId: string): string {
  return `${userId}:${peerUserId}`;
}

/** Map a Realtime messages.create payload into a Message (0 Appwrite reads). */
export function messageFromRealtimePayload(
  payload: unknown,
): Message | null {
  if (!payload || typeof payload !== "object") return null;
  const d = payload as {
    $id?: string;
    sender_id?: string | null;
    receiver_id?: string | null;
    session_id?: string | null;
    session_invite_id?: string | null;
    body?: string | null;
    $createdAt?: string;
  };
  const id = String(d.$id ?? "").trim();
  const sender = String(d.sender_id ?? "").trim();
  if (!id || !sender) return null;
  return {
    id,
    sender_id: sender,
    receiver_id:
      typeof d.receiver_id === "string" && d.receiver_id.trim()
        ? d.receiver_id.trim()
        : null,
    session_id:
      typeof d.session_id === "string" && d.session_id.trim()
        ? d.session_id.trim()
        : null,
    session_invite_id:
      typeof d.session_invite_id === "string" && d.session_invite_id.trim()
        ? d.session_invite_id.trim()
        : null,
    body: String(d.body ?? ""),
    created_at: d.$createdAt,
  };
}

/** Append (or no-op) a message into the thread TTL cache. */
export function appendDirectMessageCache(
  userId: string,
  peerUserId: string,
  msg: Message,
): Message[] | null {
  const key = dmThreadKey(userId, peerUserId);
  const hit = dmThreadMem.get(key);
  if (!hit || hit.inflight) return null;
  if (hit.data.some((m) => m.id === msg.id)) return hit.data;
  const next = [...hit.data, msg].sort((a, b) => {
    const ta = a.created_at ?? "";
    const tb = b.created_at ?? "";
    return ta.localeCompare(tb);
  });
  dmThreadMem.set(key, { at: Date.now(), data: next });
  return next;
}

export function seedDirectMessageCache(
  userId: string,
  peerUserId: string,
  messages: Message[],
): void {
  dmThreadMem.set(dmThreadKey(userId, peerUserId), {
    at: Date.now(),
    data: messages,
  });
}

export function invalidateInboxCacheForUser(userId: string): void {
  for (const key of [...inboxMem.keys()]) {
    if (key.startsWith(`${userId}:`)) inboxMem.delete(key);
  }
}
