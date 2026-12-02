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

function collectionChannel(
  databaseId: string,
  collectionId: string,
): string {
  return `databases.${databaseId}.collections.${collectionId}.documents`;
}

/**
 * Subscribe to one or more Appwrite collection document channels.
 * Always returns an unsubscribe that is safe to call multiple times.
 * Falls back to a no-op unsubscribe when Realtime is unavailable.
 */
export function subscribeCollections(
  clients: AppwriteClients,
  collectionIds: string[],
  onEvent: (event: CollectionEvent) => void,
): RealtimeUnsubscribe {
  const unique = [...new Set(collectionIds.filter(Boolean))];
  if (unique.length === 0) return () => undefined;

  const channels = unique.map((id) =>
    collectionChannel(clients.databaseId, id),
  );

  let closed = false;
  let unsub: RealtimeUnsubscribe | null = null;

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
    return () => undefined;
  }

  return () => {
    if (closed) return;
    closed = true;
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
): RealtimeUnsubscribe {
  return subscribeCollections(
    clients,
    [APPWRITE_COLLECTIONS.messages],
    onEvent,
  );
}

/** Friend requests + party invites + inbox messages. */
export function subscribeSocialInbox(
  clients: AppwriteClients,
  onEvent: (event: CollectionEvent) => void,
): RealtimeUnsubscribe {
  return subscribeCollections(
    clients,
    [
      APPWRITE_COLLECTIONS.friendships,
      APPWRITE_COLLECTIONS.session_invites,
      APPWRITE_COLLECTIONS.messages,
    ],
    onEvent,
  );
}

/** Friend presence / profile chrome updates. */
export function subscribeProfiles(
  clients: AppwriteClients,
  onEvent: (event: CollectionEvent) => void,
): RealtimeUnsubscribe {
  return subscribeCollections(
    clients,
    [APPWRITE_COLLECTIONS.profiles],
    onEvent,
  );
}
