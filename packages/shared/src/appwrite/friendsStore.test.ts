import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  invalidateFriendsCache,
  patchFriendsCacheFromProfileDoc,
  setFriendsCache,
  getCachedFriends,
  friendsCacheFresh,
  type FriendRow,
} from "./friendsStore.ts";

function row(peerUserId: string, status: "online" | "offline" | "in_game"): FriendRow {
  return {
    peerUserId,
    friendship: {
      id: `f-${peerUserId}`,
      requester_id: "me",
      addressee_id: peerUserId,
      status: "accepted",
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    },
    peer: {
      id: peerUserId,
      user_id: peerUserId,
      username: "peer",
      display_name: "Peer",
      avatar_url: null,
      bio: null,
      status,
      current_game_title: null,
      current_console: null,
      ra_username: null,
      is_pro: false,
      vx_score: 10,
      sync_level: 1,
      pinned_medals: [],
      banner_theme: "indigo-horizon",
      favorite_system: null,
      is_founder: false,
      avatar_frame: null,
      play_streak_days: 0,
      last_active_date: null,
      signature_game_title: null,
      signature_game_cover: null,
    },
  };
}

describe("friendsStore patch", () => {
  afterEach(() => {
    invalidateFriendsCache();
  });

  it("patches peer presence without dropping the friendship edge", () => {
    setFriendsCache("me", [row("friend-1", "offline")]);
    const next = patchFriendsCacheFromProfileDoc({
      $id: "friend-1",
      user_id: "friend-1",
      username: "peer",
      display_name: "Peer",
      status: "in_game",
      current_game_title: "Super Mario 64",
      current_console: "n64",
      vx_score: 40,
      sync_level: 1,
      $updatedAt: "2026-12-03T12:00:00.000Z",
    } as never);
    assert.ok(next);
    assert.equal(next![0]!.peer?.status, "in_game");
    assert.equal(next![0]!.peer?.current_game_title, "Super Mario 64");
    assert.equal(next![0]!.friendship.id, "f-friend-1");
    assert.equal(getCachedFriends("me")?.[0]?.peer?.status, "in_game");
  });

  it("returns null when cache is empty or peer unknown", () => {
    assert.equal(patchFriendsCacheFromProfileDoc({ $id: "x" } as never), null);
    setFriendsCache("me", [row("friend-1", "online")]);
    assert.equal(
      patchFriendsCacheFromProfileDoc({
        $id: "stranger",
        user_id: "stranger",
        status: "online",
      } as never),
      null,
    );
  });

  it("keeps viewer graph when a peer profile graph is cached", () => {
    setFriendsCache("me", [row("friend-1", "online")]);
    setFriendsCache("peer-user", [row("other", "offline")]);
    assert.equal(getCachedFriends("me")?.[0]?.peerUserId, "friend-1");
    assert.equal(getCachedFriends("peer-user")?.[0]?.peerUserId, "other");
    assert.equal(friendsCacheFresh("me"), true);
    invalidateFriendsCache("peer-user");
    assert.equal(getCachedFriends("me")?.[0]?.peerUserId, "friend-1");
    assert.equal(getCachedFriends("peer-user"), null);
  });
});
