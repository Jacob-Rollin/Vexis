"use client";

import { useMutation, useQuery } from "convex/react";
import {
  mapConvexProfile,
  type FriendRow,
  type Friendship,
  type Profile,
} from "@retro-gaming/shared";
import { api } from "../../../../convex/_generated/api";

type ConvexFriendRow = {
  friendship: {
    id: string;
    requester_id: string;
    addressee_id: string;
    status: Friendship["status"];
  };
  peerUserId: string;
  peer: Parameters<typeof mapConvexProfile>[0] | null;
};

function mapRow(row: ConvexFriendRow): FriendRow {
  const peer: Profile | null = row.peer
    ? mapConvexProfile(row.peer)
    : null;
  return {
    friendship: {
      id: String(row.friendship.id),
      requester_id: String(row.friendship.requester_id),
      addressee_id: String(row.friendship.addressee_id),
      status: row.friendship.status,
    },
    peerUserId: String(row.peerUserId),
    peer,
  };
}

/** Reactive friends + presence for Convex backend. */
export function useConvexFriends() {
  const rows = useQuery(api.friendships.listMine, {});
  const sendRequest = useMutation(api.friendships.sendRequest);
  const respond = useMutation(api.friendships.respond);
  const cancel = useMutation(api.friendships.cancel);
  const remove = useMutation(api.friendships.remove);
  const setStatus = useMutation(api.profiles.setStatus);

  return {
    loading: rows === undefined,
    friends: (rows ?? []).map((r) => mapRow(r as ConvexFriendRow)),
    sendRequest: async (addresseeUsername: string) => {
      await sendRequest({ addresseeUsername });
    },
    respond: async (
      friendshipId: string,
      status: "accepted" | "blocked",
    ) => {
      await respond({
        friendshipId: friendshipId as never,
        status,
      });
    },
    cancel: async (friendshipId: string) => {
      await cancel({ friendshipId: friendshipId as never });
    },
    remove: async (friendshipId: string) => {
      await remove({ friendshipId: friendshipId as never });
    },
    setOnline: async () => {
      await setStatus({ status: "online" });
    },
    setOffline: async () => {
      await setStatus({ status: "offline" });
    },
  };
}
