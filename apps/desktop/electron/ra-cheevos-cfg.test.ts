import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCheevosAppendFragment,
  parseCheevosFromCfg,
  raAwardKeyForAchievement,
  raMedalIdForAchievement,
} from "./ra-cheevos-cfg.ts";

describe("parseCheevosFromCfg", () => {
  it("reads username, token, and hardcore flag", () => {
    const parsed = parseCheevosFromCfg(`
cheevos_enable = "true"
cheevos_username = "gauauu"
cheevos_token = "abc123"
cheevos_hardcore_mode_enable = "true"
`);
    assert.equal(parsed.username, "gauauu");
    assert.equal(parsed.token, "abc123");
    assert.equal(parsed.hardcoreEnabled, true);
  });

  it("treats hardcore false", () => {
    const parsed = parseCheevosFromCfg(
      `cheevos_username = "x"\ncheevos_token = "y"\ncheevos_hardcore_mode_enable = "false"\n`,
    );
    assert.equal(parsed.hardcoreEnabled, false);
  });
});

describe("buildCheevosAppendFragment", () => {
  it("emits session cheevos keys without encore / launch summary", () => {
    const frag = buildCheevosAppendFragment({
      username: "Billy",
      token: "t1",
      hardcoreEnabled: true,
    });
    assert.match(frag, /cheevos_enable = "true"/);
    assert.match(frag, /cheevos_username = "Billy"/);
    assert.match(frag, /cheevos_token = "t1"/);
    assert.match(frag, /cheevos_hardcore_mode_enable = "true"/);
    // Encore would flash "all achievements activated" and stall launch.
    assert.match(frag, /cheevos_start_active = "false"/);
    // RCHEEVOS_SUMMARY_OFF — no startup placard.
    assert.match(frag, /cheevos_visibility_summary = "2"/);
    // Unlock/mastery placards off — Vexis toast owns the celebration.
    assert.match(frag, /cheevos_visibility_unlock = "false"/);
    assert.match(frag, /cheevos_visibility_mastery = "false"/);
    assert.match(frag, /cheevos_unlock_sound_enable = "false"/);
  });
});

describe("ra medal ids", () => {
  it("builds stable medal id + awardKey", () => {
    assert.equal(raMedalIdForAchievement(12345), "ra-12345");
    assert.equal(raAwardKeyForAchievement(12345, true), "ra:12345:hc");
    assert.equal(raAwardKeyForAchievement(12345, false), "ra:12345:sc");
  });
});
