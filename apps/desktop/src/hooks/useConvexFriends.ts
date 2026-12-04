import { useMemo } from "react";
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

/**
 * Reactive friends + presence — subscribe only while a social screen is mounted
 * (FriendsChatPanel / FriendsScreen / ChatScreen / in-game Guide overlay friends).
 * Pass `enabled: false` to skip. Shell chrome must NOT call this with enabled —
 * use `friendships.listPendingIncoming` + `messages.listInbox` instead.
 * Mirrors apps/web useConvexFriends (desktop has no "use client" directive).
 */
export function useConvexFriends(opts?: { enabled?: boolean }) {
  const enabled = opts?.enabled !== false;
  const rows = useQuery(api.friendships.listMine, enabled ? {} : "skip");
  const sendRequest = useMutation(api.friendships.sendRequest);
  const respond = useMutation(api.friendships.respond);
  const cancel = useMutation(api.friendships.cancel);
  const remove = useMutation(api.friendships.remove);
  const setStatus = useMutation(api.profiles.setStatus);

  // Stabilize identity — remapping every parent render made
  // useNotifications([friendsApi.friends]) refresh-loop the shell.
  const friends: FriendRow[] = useMemo(
    () => ((rows ?? []) as ConvexFriendRow[]).map((r) => mapRow(r)),
    [rows],
  );

  return {
    loading: enabled && rows === undefined,
    friends,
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
