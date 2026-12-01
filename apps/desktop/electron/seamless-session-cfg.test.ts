import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSeamlessSessionCfgBody } from "./seamless-session-cfg.ts";

describe("seamless session appendconfig", () => {
  it("forces audio on and unmuted for the play session", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.match(body, /audio_enable = "true"/);
    assert.match(body, /audio_mute_enable = "false"/);
    assert.match(body, /audio_mixer_mute_enable = "false"/);
    assert.doesNotMatch(body, /audio_mute_enable = "true"/);
    assert.doesNotMatch(body, /audio_enable = "false"/);
  });

  it("uses windowed (borderless) fullscreen — not exclusive", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.match(body, /video_fullscreen = "true"/);
    assert.match(body, /video_windowed_fullscreen = "true"/);
  });

  it("does not override the user's audio_driver", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.doesNotMatch(body, /audio_driver\s*=/);
  });

  it("appends netplay extras after the audio-safe base", () => {
    const body = buildSeamlessSessionCfgBody({
      extra: '\n# extra\nrewind_enable = "false"\n',
    });
    const audioIdx = body.indexOf('audio_enable = "true"');
    const extraIdx = body.indexOf('rewind_enable = "false"');
    assert.ok(audioIdx >= 0);
    assert.ok(extraIdx > audioIdx);
  });
});
