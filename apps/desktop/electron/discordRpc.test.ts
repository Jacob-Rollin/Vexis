import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DISCORD_RPC_LOGO_KEY,
  buildDiscordActivity,
} from "./discordRpc.ts";

describe("buildDiscordActivity", () => {
  it("builds menu presence with boot timestamp and logo asset", () => {
    const activity = buildDiscordActivity({
      kind: "menu",
      tabLabel: "Library",
      bootStartedAt: 1_700_000_000_000,
    });
    assert.ok(activity);
    assert.equal(activity!.details, "In Menu");
    assert.equal(activity!.state, "Browsing Library");
    assert.equal(activity!.largeImageKey, DISCORD_RPC_LOGO_KEY);
    assert.equal(activity!.startTimestamp, 1_700_000_000);
    assert.equal(activity!.smallImageKey, undefined);
  });

  it("uses https cover for in-game large image and logo as small", () => {
    const activity = buildDiscordActivity({
      kind: "game",
      title: "Super Metroid",
      consoleSystem: "SNES",
      coOp: false,
      coverUrl: "https://cdn.example.com/covers/sm.png",
      startedAt: 1_700_000_100_000,
    });
    assert.ok(activity);
    assert.equal(activity!.details, "Super Metroid");
    assert.equal(activity!.state, "SNES • Solo");
    assert.equal(
      activity!.largeImageKey,
      "https://cdn.example.com/covers/sm.png",
    );
    assert.equal(activity!.smallImageKey, DISCORD_RPC_LOGO_KEY);
    assert.equal(activity!.partySize, undefined);
  });

  it("falls back to logo when cover is local or non-https", () => {
    const activity = buildDiscordActivity({
      kind: "game",
      title: "Zelda",
      consoleSystem: "N64",
      coOp: true,
      coverUrl: "local-art://cover/abc",
      partySize: 1,
      partyMax: 2,
      startedAt: 1_700_000_200_000,
    });
    assert.ok(activity);
    assert.equal(activity!.state, "N64 • Co-Op");
    assert.equal(activity!.largeImageKey, DISCORD_RPC_LOGO_KEY);
    assert.equal(activity!.partySize, 1);
    assert.equal(activity!.partyMax, 2);
  });

  it("returns null for clear", () => {
    assert.equal(buildDiscordActivity({ kind: "clear" }), null);
  });
});
