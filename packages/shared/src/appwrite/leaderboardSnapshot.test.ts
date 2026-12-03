import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  leaderboardSnapshotUrl,
  snapshotEntryToProfile,
  fetchVxLeaderboardSnapshot,
} from "./leaderboardSnapshot.ts";

describe("leaderboardSnapshot", () => {
  it("builds snapshot URL with clamped limit", () => {
    const url = leaderboardSnapshotUrl(20);
    assert.match(url, /\/api\/leaderboard\?limit=20$/);
  });

  it("maps snapshot rows to Profile defaults", () => {
    const p = snapshotEntryToProfile({
      user_id: "u1",
      username: "keel",
      display_name: "Keel",
      avatar_url: "/avatars/pool/01.png",
      vx_score: 250,
      sync_level: 2,
    });
    assert.equal(p.user_id, "u1");
    assert.equal(p.vx_score, 250);
    assert.equal(p.sync_level, 2);
    assert.equal(p.status, "offline");
    assert.equal(p.banner_theme, "indigo-horizon");
    assert.equal(p.avatar_url, "/avatars/pool/01.png");
  });

  it("returns null when Worker is cold / empty", async () => {
    const miss = await fetchVxLeaderboardSnapshot(10, async () =>
      new Response(JSON.stringify({ ok: false, entries: [] }), { status: 503 }),
    );
    assert.equal(miss, null);

    const empty = await fetchVxLeaderboardSnapshot(10, async () =>
      new Response(JSON.stringify({ ok: true, entries: [] }), { status: 200 }),
    );
    assert.equal(empty, null);
  });

  it("maps Worker JSON into profiles", async () => {
    const rows = await fetchVxLeaderboardSnapshot(5, async () =>
      new Response(
        JSON.stringify({
          ok: true,
          source: "d1",
          entries: [
            {
              user_id: "a",
              username: "alpha",
              vx_score: 100,
              sync_level: 1,
            },
            {
              user_id: "b",
              username: "beta",
              vx_score: 200,
              sync_level: 1,
            },
          ],
        }),
        { status: 200 },
      ),
    );
    assert.ok(rows);
    assert.equal(rows![0].username, "beta");
    assert.equal(rows![1].vx_score, 100);
  });
});
