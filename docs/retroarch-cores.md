# RetroArch cores + seamless launch (BYO)

Vexis **never** bundles RetroArch, libretro cores, BIOS, or ROMs. You install RetroArch yourself, download cores inside it, and point Vexis at your own game files.

## Core paths

Play resolves cores next to the emulator executable:

| Platform | Directory | Extension |
|----------|-----------|-----------|
| Windows | `<RetroArch>/cores/` | `.dll` |
| Linux | `<RetroArch>/cores/` | `.so` |
| macOS | `<RetroArch>/cores/` | `.dylib` (or `.so`) |

Install cores with **RetroArch → Online Updater → Core Downloader**. BIOS (when required) goes in RetroArch’s `system/` folder — still bring-your-own.

## Auto `-L` map

With default launch args (`"{rom}"`), Vexis picks the first existing core for the ROM extension and launches:

```text
retroarch -f -L <core> <rom> --appendconfig <userData>/retroarch-session/vexis-seamless.cfg
```

| Extension | Preferred cores (first match wins) |
|-----------|--------------------------------------|
| `.nes` `.fds` `.unf` | nestopia, fceumm, mesen |
| `.smc` `.sfc` `.fig` `.swc` | snes9x, bsnes |
| `.n64` `.z64` `.v64` | mupen64plus_next, parallel_n64 |
| `.gb` `.gbc` | gambatte, sameboy, mgba |
| `.gba` | mgba, vba_next, vbam |
| `.nds` `.dsi` | melondsds, melonds, desmume |
| `.3ds` `.cia` | citra, lime3ds |
| `.md` `.gen` `.smd` `.sms` `.gg` | genesis_plus_gx, picodrive |
| `.iso` `.cue` `.chd` `.pbp` `.cso` | pcsx_rearmed / swanstation / ppsspp / flycast (by type) |
| `.zip` `.7z` | ambiguous — set `-L` manually in Settings → Emulator |

Override in **Settings → Emulator → Arguments**, e.g. `-L "{core}" "{rom}"` or a full core path.

Source of truth: `apps/desktop/electron/cores.ts` (`CORE_CANDIDATES`).

## Seamless session cfg

Each Play writes a temporary `--appendconfig` under Electron `userData` (`retroarch-session/vexis-seamless.cfg`):

- `video_fullscreen = true`
- `menu_show_start_screen = false`
- `config_save_on_exit = false` (does not overwrite your main `retroarch.cfg`)
- Keyboard exit: **F12**
- Controller exit: **Hold Select + Start** (RetroArch hotkey + exit)

When the process exits, Vexis restores fullscreen focus.

## Guide (leave game / quit app)

| Input | Action |
|-------|--------|
| Xbox **Guide** / PlayStation button (Gamepad `buttons[16]`) | Open Quick Access when Vexis sees it; with **Vexis owns Guide**, also reclaim if Steam/Game Bar steals focus |
| **Y** / **△** | Same Quick Access (fallback when the OS hides Guide) |
| **Ctrl+Shift+G** | Global: quit emulator if running, then open Quick Access |
| Hold **Select+Start** or **F12** in RetroArch | Quit emulator → return to Vexis |

See `docs/seamless-guide-exit.md` for OS/Steam limits and the ownership stack.

Guide menu actions:

- **Close game** — quit emulator + clear in-game presence + restore Vexis fullscreen
- **Invite friends** — friends list in the Guide panel
- **Switch profile** — Who's Playing (session stays warm; no full re-auth)
- **Quit app** — close Vexis entirely

In-game chords when Guide is swallowed: **Ctrl+Shift+G**, hold **Select+Start**, or **F12**.

**Presence:** Any emulator `exited` event (natural close, Guide quit, Select+Start / F12, Ctrl+Shift+G) ends the `game_sessions` row and clears `profiles.status` / `current_game_title`. Shell mount also heals sticky `in_game` left from a crash. Web profile display treats `in_game` older than 15 minutes (no fresh profile update) as online.

## Legal

Bring-your-own ROMs and BIOS only. Do not commit, ship, download, or link copyrighted game files in this repo or in releases.
