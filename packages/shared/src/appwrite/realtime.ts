import type { Models } from "appwrite";
import type { AppwriteClients } from "./client";
import { APPWRITE_COLLECTIONS } from "./constants";

export type RealtimeUnsubscribe = () => void;

export type CollectionEvent<T = Models.Document> = {
  events: string[];
  channels: string[];
  timestamp: number;
  payload: T;
};

export type SubscribeCollectionsOptions = {
  /**
   * When Appwrite Realtime subscribe throws, poll `onEvent` on this interval
   * so chat/invites still refresh. `0` disables. Default 120s (Free-tier cut).
   */
  pollFallbackMs?: number;
};

function collectionChannel(
  databaseId: string,
  collectionId: string,
): string {
  return `databases.${databaseId}.collections.${collectionId}.documents`;
}

const EMPTY_DOC = {} as Models.Document;

/**
 * Subscribe to one or more Appwrite collection document channels.
 * Always returns an unsubscribe that is safe to call multiple times.
 * Falls back to a slow poll when Realtime subscribe throws (free-tier / offline).
 */
export function subscribeCollections(
  clients: AppwriteClients,
  collectionIds: string[],
  onEvent: (event: CollectionEvent) => void,
  opts?: SubscribeCollectionsOptions,
): RealtimeUnsubscribe {
  const unique = [...new Set(collectionIds.filter(Boolean))];
  if (unique.length === 0) return () => undefined;

  const channels = unique.map((id) =>
    collectionChannel(clients.databaseId, id),
  );

  let closed = false;
  let unsub: RealtimeUnsubscribe | null = null;
  let pollTimer: ReturnType<typeof setInterval> | null = null;

  const clearPoll = () => {
    if (pollTimer != null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  };

  const startPoll = () => {
    const ms = opts?.pollFallbackMs ?? 120_000;
    if (ms <= 0) return;
    clearPoll();
    pollTimer = setInterval(() => {
      if (closed) return;
      onEvent({
        events: ["vexis.poll"],
        channels,
        timestamp: Date.now(),
        payload: EMPTY_DOC,
      });
    }, ms);
  };

  try {
    unsub = clients.client.subscribe<Models.Document>(channels, (message) => {
      if (closed) return;
      onEvent({
        events: message.events ?? [],
        channels: message.channels ?? [],
        timestamp: Number(message.timestamp ?? Date.now()),
        payload: message.payload,
      });
    });
  } catch {
    startPoll();
    return () => {
      if (closed) return;
      closed = true;
      clearPoll();
    };
  }

  return () => {
    if (closed) return;
    closed = true;
    clearPoll();
    try {
      unsub?.();
    } catch {
      // ignore double-close / teardown races
    }
  };
}

/** Chat / DMs — messages collection. */
export function subscribeMessages(
  clients: AppwriteClients,
  onEvent: (event: CollectionEvent) => void,
  opts?: SubscribeCollectionsOptions,
): RealtimeUnsubscribe {
  return subscribeCollections(
    clients,
    [APPWRITE_COLLECTIONS.messages],
    onEvent,
    opts,
  );
}

/** Friend requests + party invites + inbox messages. */
export function subscribeSocialInbox(
  clients: AppwriteClients,
  onEvent: (event: CollectionEvent) => void,
  opts?: SubscribeCollectionsOptions,
): RealtimeUnsubscribe {
  return subscribeCollections(
    clients,
    [
      APPWRITE_COLLECTIONS.friendships,
      APPWRITE_COLLECTIONS.session_invites,
      APPWRITE_COLLECTIONS.messages,
    ],
    onEvent,
    opts,
  );
}

/**
 * Party invites (+ optional friendships) only — Multiplayer hub must not
 * re-list lobbies on every DM Realtime event.
 */
export function subscribeSessionInvites(
  clients: AppwriteClients,
  onEvent: (event: CollectionEvent) => void,
  opts?: SubscribeCollectionsOptions,
): RealtimeUnsubscribe {
  return subscribeCollections(
    clients,
    [APPWRITE_COLLECTIONS.session_invites, APPWRITE_COLLECTIONS.friendships],
    onEvent,
    opts,
  );
}

/** Friend presence / profile chrome updates. */
export function subscribeProfiles(
  clients: AppwriteClients,
  onEvent: (event: CollectionEvent) => void,
  opts?: SubscribeCollectionsOptions,
): RealtimeUnsubscribe {
  return subscribeCollections(
    clients,
    [APPWRITE_COLLECTIONS.profiles],
    onEvent,
    opts,
  );
}

/** True when subscribeCollections fired its slow poll fallback (empty payload). */
export function isRealtimePollFallback(event: CollectionEvent): boolean {
  return (event.events ?? []).includes("vexis.poll");
}
