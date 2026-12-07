import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AWAY_AFTER_MS,
  OFFLINE_AFTER_MS,
  resolvePresence,
  displayPresenceStatus,
  isPresenceActive,
  presenceStatusLabel,
  formatPresenceRelativeAge,
  canShowPresenceLastOnline,
  presenceChromeLabel,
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

describe("presenceChromeLabel / last-online", () => {
  it("formats compact and long ages", () => {
    const now = Date.now();
    assert.equal(
      formatPresenceRelativeAge(new Date(now - 60_000).toISOString(), {
        nowMs: now,
        density: "compact",
      }),
      "1m ago",
    );
    assert.equal(
      formatPresenceRelativeAge(new Date(now - 60_000).toISOString(), {
        nowMs: now,
        density: "long",
      }),
      "1 minute ago",
    );
    assert.equal(
      formatPresenceRelativeAge(new Date(now - 2 * 60 * 60_000).toISOString(), {
        nowMs: now,
        density: "compact",
      }),
      "2h ago",
    );
  });

  it("keeps Online / In Game without ago clutter", () => {
    const now = Date.now();
    assert.equal(
      presenceChromeLabel(
        {
          ...base,
          status: "online",
          updated_at: new Date(now - 30_000).toISOString(),
        },
        { nowMs: now },
      ),
      "Online",
    );
    assert.equal(
      presenceChromeLabel(
        {
          ...base,
          status: "in_game",
          updated_at: new Date(now - 30_000).toISOString(),
        },
        { nowMs: now, density: "compact" },
      ),
      "In Game · Sonic",
    );
  });

  it("shows Away / derived Offline relative last-online", () => {
    const now = Date.now();
    assert.equal(
      presenceChromeLabel(
        {
          ...base,
          status: "online",
          updated_at: new Date(now - AWAY_AFTER_MS - 60_000).toISOString(),
        },
        { nowMs: now, density: "compact" },
      ),
      "Away · 6m ago",
    );
    assert.equal(
      presenceChromeLabel(
        {
          ...base,
          status: "online",
          updated_at: new Date(now - OFFLINE_AFTER_MS - 60_000).toISOString(),
        },
        { nowMs: now, density: "compact" },
      ),
      "Offline · 16m ago",
    );
    assert.equal(
      presenceChromeLabel(
        {
          ...base,
          status: "online",
          updated_at: new Date(now - OFFLINE_AFTER_MS - 60_000).toISOString(),
        },
        { nowMs: now, density: "long" },
      ),
      "Last online 16 minutes ago",
    );
  });

  it("hides last-online for explicit Appear Offline", () => {
    const now = Date.now();
    const peer = {
      ...base,
      status: "offline" as const,
      updated_at: new Date(now - 30_000).toISOString(),
    };
    assert.equal(canShowPresenceLastOnline(peer, "offline"), false);
    assert.equal(presenceChromeLabel(peer, { nowMs: now }), "Offline");
  });
});
