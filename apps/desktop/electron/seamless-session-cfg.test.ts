import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildSeamlessSessionCfgBody,
  injectSeamlessFlags,
  stripExclusiveFullscreenFlags,
} from "./seamless-session-cfg.ts";

describe("seamless session appendconfig", () => {
  it("forces audio on and unmuted for the play session", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.match(body, /audio_enable = "true"/);
    assert.match(body, /audio_mute_enable = "false"/);
    assert.match(body, /audio_mixer_mute_enable = "false"/);
    assert.match(body, /audio_volume = "0\.0"/);
    assert.match(body, /audio_device = ""/);
    assert.match(body, /audio_wasapi_exclusive_mode = "false"/);
    assert.doesNotMatch(body, /audio_mute_enable = "true"/);
    assert.doesNotMatch(body, /audio_enable = "false"/);
  });

  it("disables auto overrides so appendconfig survives content load", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.match(body, /auto_overrides_enable = "false"/);
  });

  it("uses windowed (borderless) fullscreen — not exclusive", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.match(body, /video_fullscreen = "true"/);
    assert.match(body, /video_windowed_fullscreen = "true"/);
  });

  it("enables localhost network_cmd and unbinds Select+Start exit", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.match(body, /network_cmd_enable = "true"/);
    assert.match(body, /network_cmd_port = "55355"/);
    assert.match(body, /network_cmd_bind_address = "127\.0\.0\.1"/);
    assert.match(body, /input_enable_hotkey_btn = "nul"/);
    assert.match(body, /input_exit_emulator_btn = "nul"/);
    assert.match(body, /input_exit_emulator = "f12"/);
    assert.doesNotMatch(body, /input_exit_emulator_btn = "7"/);
  });

  it("disables RetroArch Quick Menu so Guide chords only open Vexis", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.match(body, /input_menu_toggle = "nul"/);
    assert.match(body, /input_menu_toggle_btn = "nul"/);
    assert.match(body, /input_menu_toggle_gamepad_combo = "0"/);
    assert.match(body, /input_quit_gamepad_combo = "0"/);
    assert.match(body, /input_pause_toggle = "nul"/);
    assert.match(body, /input_pause_toggle_btn = "nul"/);
    assert.match(body, /menu_driver = "null"/);
    assert.match(body, /menu_enable = "false"/);
    assert.match(body, /desktop_menu_enable = "false"/);
    assert.match(body, /menu_pause_libretro = "false"/);
    assert.match(body, /menu_enable_widgets = "false"/);
    assert.match(body, /pause_nonactive = "false"/);
  });

  it("scopes savefile/savestate dirs per Vexis user when provided", () => {
    const body = buildSeamlessSessionCfgBody({
      savefileDirectory: "C:\\Users\\Jacob\\AppData\\Roaming\\Vexis\\users\\u1\\saves",
      savestateDirectory:
        "C:\\Users\\Jacob\\AppData\\Roaming\\Vexis\\users\\u1\\states",
    });
    assert.match(body, /sort_savefiles_enable = "false"/);
    assert.match(body, /sort_savestates_enable = "false"/);
    assert.match(body, /sort_savestates_by_content_enable = "false"/);
    assert.match(body, /savestates_in_content_dir = "false"/);
    assert.match(
      body,
      /savefile_directory = "C:\/Users\/Jacob\/AppData\/Roaming\/Vexis\/users\/u1\/saves"/,
    );
    assert.match(
      body,
      /savestate_directory = "C:\/Users\/Jacob\/AppData\/Roaming\/Vexis\/users\/u1\/states"/,
    );
  });

  it("omits save dirs when not provided", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.doesNotMatch(body, /savefile_directory/);
    assert.doesNotMatch(body, /savestate_directory/);
  });

  it("forces xaudio on Windows and leaves driver alone elsewhere", () => {
    const win = buildSeamlessSessionCfgBody({ platform: "win32" });
    assert.match(win, /audio_driver = "xaudio"/);

    const linux = buildSeamlessSessionCfgBody({ platform: "linux" });
    assert.doesNotMatch(linux, /audio_driver\s*=/);

    const plain = buildSeamlessSessionCfgBody();
    assert.doesNotMatch(plain, /audio_driver\s*=/);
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

  it("injects cheevos_* when credentials are provided", () => {
    const body = buildSeamlessSessionCfgBody({
      cheevos: {
        username: "Billy",
        token: 'tok"en',
        hardcoreEnabled: true,
      },
    });
    assert.match(body, /cheevos_enable = "true"/);
    assert.match(body, /cheevos_username = "Billy"/);
    assert.match(body, /cheevos_token = "tok\\"en"/);
    assert.match(body, /cheevos_hardcore_mode_enable = "true"/);
    assert.match(body, /cheevos_start_active = "false"/);
    assert.match(body, /cheevos_visibility_summary = "2"/);
    assert.match(body, /cheevos_visibility_unlock = "false"/);
    assert.match(body, /cheevos_visibility_mastery = "false"/);
    assert.match(body, /cheevos_unlock_sound_enable = "false"/);
  });

  it("omits cheevos_* when credentials are absent", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.doesNotMatch(body, /cheevos_enable/);
    assert.doesNotMatch(body, /cheevos_token/);
  });

  it("enables savestate thumbnails when state dirs are scoped", () => {
    const body = buildSeamlessSessionCfgBody({
      savestateDirectory: "C:/states",
    });
    assert.match(body, /savestate_thumbnail_enable = "true"/);
  });

  it("auto-loads a resume slot when provided", () => {
    const body = buildSeamlessSessionCfgBody({
      resumeSlot: 1,
    });
    assert.match(body, /state_slot = "1"/);
    assert.match(body, /savestate_auto_load = "true"/);
  });

  it("defaults autosave_interval 10 and savestate_auto_load false", () => {
    const body = buildSeamlessSessionCfgBody();
    assert.match(body, /autosave_interval = "10"/);
    assert.match(body, /savestate_auto_load = "false"/);
  });

  it("resume slot overrides savestate_auto_load to true after the false default", () => {
    const body = buildSeamlessSessionCfgBody({ resumeSlot: 0 });
    const falseIdx = body.indexOf('savestate_auto_load = "false"');
    const trueIdx = body.indexOf('savestate_auto_load = "true"');
    assert.ok(falseIdx >= 0);
    assert.ok(trueIdx > falseIdx);
  });

  it("writes softcore when hardcoreEnabled is false", () => {
    const body = buildSeamlessSessionCfgBody({
      cheevos: {
        username: "Billy",
        token: "tok",
        hardcoreEnabled: false,
      },
    });
    assert.match(body, /cheevos_hardcore_mode_enable = "false"/);
  });

});

describe("stripExclusiveFullscreenFlags", () => {
  it("removes -f and --fullscreen tokens", () => {
    assert.deepEqual(
      stripExclusiveFullscreenFlags([
        "-f",
        "-L",
        "core.dll",
        "rom.z64",
        "--fullscreen",
      ]),
      ["-L", "core.dll", "rom.z64"],
    );
  });
});

describe("injectSeamlessFlags", () => {
  const emu = "C:\\RetroArch\\retroarch.exe";
  const append =
    "C:\\Users\\Jacob\\AppData\\Roaming\\Vexis\\retroarch-session\\vexis-seamless.cfg";

  it("adds appendconfig and strips -f when session cfg is present", () => {
    const args = injectSeamlessFlags(
      ["-f", "-L", "core.dll", "D:\\Roms\\game.z64"],
      emu,
      append,
    );
    assert.equal(args.includes("-f"), false);
    assert.equal(args.includes("--fullscreen"), false);
    assert.deepEqual(args.slice(-2), ["--appendconfig", append]);
    assert.ok(args.includes("-L"));
  });

  it("adds -f only when there is no session appendconfig", () => {
    const args = injectSeamlessFlags(["-L", "core.dll", "rom.z64"], emu, null);
    assert.equal(args[0], "-f");
    assert.equal(args.includes("--appendconfig"), false);
  });
});
