import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AWAY_AFTER_MS,
  OFFLINE_AFTER_MS,
  resolvePresence,
  displayPresenceStatus,
  isPresenceActive,
  presenceStatusLabel,
} from "./presence.ts";

const base = {
  current_game_title: "Sonic" as string | null,
  current_console: "Genesis" as string | null,
};

describe("resolvePresence", () => {
  it("keeps explicit offline", () => {
    const r = resolvePresence(
      { ...base, status: "offline", updated_at: new Date().toISOString() },
      Date.now(),
    );
    assert.equal(r.status, "offline");
  });

  it("shows Online while heartbeat is fresh", () => {
    const now = Date.now();
    const r = resolvePresence(
      {
        ...base,
        status: "online",
        updated_at: new Date(now - 60_000).toISOString(),
      },
      now,
    );
    assert.equal(r.status, "online");
  });

  it("shows Away after ~5 min idle/hidden (not Offline)", () => {
    const now = Date.now();
    const r = resolvePresence(
      {
        ...base,
        status: "online",
        updated_at: new Date(now - AWAY_AFTER_MS - 1_000).toISOString(),
      },
      now,
    );
    assert.equal(r.status, "away");
    assert.equal(presenceStatusLabel(r.status), "Away");
  });

  it("shows Offline after long-dead heartbeat", () => {
    const now = Date.now();
    const r = resolvePresence(
      {
        ...base,
        status: "online",
        updated_at: new Date(now - OFFLINE_AFTER_MS - 1_000).toISOString(),
      },
      now,
    );
    assert.equal(r.status, "offline");
  });

  it("keeps fresh in_game", () => {
    const now = Date.now();
    const r = resolvePresence(
      {
        ...base,
        status: "in_game",
        updated_at: new Date(now - 60_000).toISOString(),
      },
      now,
    );
    assert.equal(r.status, "in_game");
    assert.equal(r.current_game_title, "Sonic");
    assert.equal(r.stale, false);
  });

  it("downgrades sticky in_game past stale window to Offline", () => {
    const now = Date.now();
    // in_game stays sticky for IN_GAME_STALE (= OFFLINE_AFTER); past that → Offline.
    const dead = resolvePresence(
      {
        ...base,
        status: "in_game",
        updated_at: new Date(now - OFFLINE_AFTER_MS - 1_000).toISOString(),
      },
      now,
    );
    assert.equal(dead.status, "offline");
    assert.equal(dead.stale, true);
    assert.equal(dead.current_game_title, null);
  });

  it("treats missing updated_at as Online for non-offline status", () => {
    const r = resolvePresence(
      { ...base, status: "online", updated_at: undefined },
      Date.now(),
    );
    assert.equal(r.status, "online");
  });

  it("displayPresenceStatus never trusts raw online after long-dead heartbeat", () => {
    const now = Date.now();
    const peer = {
      ...base,
      status: "online" as const,
      updated_at: new Date(now - OFFLINE_AFTER_MS - 1_000).toISOString(),
    };
    // Squad / rail bugs: green dot from peer.status while profile used resolvePresence.
    assert.equal(peer.status, "online");
    assert.equal(displayPresenceStatus(peer, now), "offline");
    assert.equal(isPresenceActive(peer, now), false);
    assert.equal(displayPresenceStatus(null, now), "offline");
  });
});
