import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  appendDirectMessageCache,
  messageFromRealtimePayload,
  seedDirectMessageCache,
} from "./dmCache.ts";

describe("messageFromRealtimePayload", () => {
  it("maps create payloads and rejects junk", () => {
    assert.equal(messageFromRealtimePayload(null), null);
    assert.equal(messageFromRealtimePayload({}), null);
    const msg = messageFromRealtimePayload({
      $id: "m1",
      sender_id: "a",
      receiver_id: "b",
      body: "hi",
      $createdAt: "2026-01-01T00:00:00.000Z",
    });
    assert.deepEqual(msg, {
      id: "m1",
      sender_id: "a",
      receiver_id: "b",
      session_id: null,
      session_invite_id: null,
      body: "hi",
      created_at: "2026-01-01T00:00:00.000Z",
    });
  });
});

describe("appendDirectMessageCache", () => {
  it("appends into a seeded thread without duplicates", () => {
    seedDirectMessageCache("a", "b", [
      {
        id: "m0",
        sender_id: "a",
        receiver_id: "b",
        session_id: null,
        session_invite_id: null,
        body: "yo",
        created_at: "2026-01-01T00:00:00.000Z",
      },
    ]);
    const next = appendDirectMessageCache("a", "b", {
      id: "m1",
      sender_id: "b",
      receiver_id: "a",
      session_id: null,
      session_invite_id: null,
      body: "hey",
      created_at: "2026-01-01T00:00:01.000Z",
    });
    assert.equal(next?.length, 2);
    assert.equal(next?.[1]?.id, "m1");
    const again = appendDirectMessageCache("a", "b", {
      id: "m1",
      sender_id: "b",
      receiver_id: "a",
      session_id: null,
      session_invite_id: null,
      body: "hey",
      created_at: "2026-01-01T00:00:01.000Z",
    });
    assert.equal(again?.length, 2);
  });
});
