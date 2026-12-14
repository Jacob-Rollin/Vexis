import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { netplayAppendConfigBody } from "./netplay.ts";

describe("netplay appendconfig", () => {
  it("binds Pass controller hotkey and freezes common desync toggles", () => {
    const body = netplayAppendConfigBody({
      role: "host",
      nick: "Host",
      mode: "relay",
    });
    assert.match(body, /input_netplay_game_watch = "f9"/);
    assert.match(body, /rewind_enable = "false"/);
    assert.match(body, /run_ahead_enabled = "false"/);
    assert.match(body, /netplay_use_mitm_server = "true"/);
    // Guide overlay NCI pause under Host Co-Op (RA default is false).
    assert.match(body, /netplay_allow_pausing = "true"/);
  });

  it("puts room password in appendconfig (not CLI)", () => {
    const body = netplayAppendConfigBody({
      role: "host",
      nick: "Host",
      password: "sekret42",
      mode: "relay",
    });
    assert.match(body, /netplay_password = "sekret42"/);
  });
});
