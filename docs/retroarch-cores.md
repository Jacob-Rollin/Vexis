# RetroArch cores + seamless launch (BYO)

Vexis **never** bundles RetroArch, libretro cores, BIOS, or ROMs in the repo or installers. You install RetroArch yourself and bring your own game files. Cores are downloaded at **runtime** from the official Libretro buildbot when missing.

## Drop ROM → play

1. Point Setup / Settings at `retroarch.exe` (detect, browse, or [download RetroArch](https://www.retroarch.com/?page=platforms)).
2. Add your ROM folder or files.
3. Press **Play**. Vexis maps the extension → preferred core, downloads it if needed (thin progress under the status line — not a wizard), then launches:

```text
retroarch -L <core> <rom> --appendconfig <userData>/retroarch-session/vexis-seamless.cfg
```

If the download fails, the game detail screen shows a clear message — press **Play** again to retry. You are not sent into RetroArch’s Core Downloader menus.

## Download source

| Item | Value |
|------|--------|
| Origin | `https://buildbot.libretro.com` |
| Path | `/nightly/{platform}/latest/{core}{ext}.zip` |
| Windows x64 example | `…/nightly/windows/x86_64/latest/nestopia_libretro.dll.zip` |
| macOS / Linux | `apple/osx/arm64`, `apple/osx/x86_64`, `linux/x86_64`, … |

Source of truth: `apps/desktop/electron/core-download.ts`.

## Cache location

| Priority | Directory |
|----------|-----------|
| 1 (preferred) | `<RetroArch>/cores/` next to the emulator executable |
| 2 (fallback) | Electron `userData/libretro-cores/` when RetroArch’s folder isn’t writable (e.g. Program Files) |

Windows cores use `.dll`; Linux `.so`; macOS `.dylib`. Ambiguous archives (`.zip` / `.7z`) are **not** auto-mapped — set `-L` in Settings → Emulator.

## Auto `-L` map

With default launch args (`"{rom}"`), Vexis picks the first existing preferred core (local or freshly downloaded):

| Extension | Preferred cores (first match / download wins) |
|-----------|-----------------------------------------------|
| `.nes` `.fds` `.unf` | nestopia, fceumm, mesen |
| `.smc` `.sfc` `.fig` `.swc` | snes9x, bsnes |
| `.n64` `.z64` `.v64` | mupen64plus_next, parallel_n64 |
| `.gb` `.gbc` | gambatte, sameboy, mgba |
| `.gba` | mgba, vba_next, vbam |
| `.nds` `.dsi` | melondsds, melonds, desmume |
| `.3ds` `.cia` | citra, lime3ds |
| `.md` `.gen` `.smd` `.sms` `.gg` | genesis_plus_gx, picodrive |
| `.iso` `.cue` `.chd` `.pbp` `.cso` | pcsx_rearmed / swanstation / ppsspp / flycast (by type) |
| `.zip` `.7z` | ambiguous — set `-L` manually |

Override in **Settings → Emulator → Arguments**, e.g. `-L "{core}" "{rom}"` or a full core path.

Map source of truth: `apps/desktop/electron/cores.ts` (`CORE_CANDIDATES`).

### Curated prefetch

When Setup marks `setupComplete`, Vexis quietly prefetches a small curated set (NES, SNES, GB, GBA, Genesis, N64, DS) into the cache. Failures are ignored — Play still downloads on demand.

## One-time RetroArch setup (still required)

Vexis does **not** install RetroArch for you. Before the first Play:

1. Install RetroArch from [retroarch.com](https://www.retroarch.com/?page=platforms) (Windows x64 zip or installer is fine).
2. Point Vexis Setup / **Settings → Emulator** at `retroarch.exe` (detect, Browse, or Download RetroArch).
3. Keep default Arguments `"{rom}"` so Vexis auto-adds `-L` and fetches cores.

**BIOS / firmware (BYO):** some systems still need files RetroArch looks up under its `system/` folder (for example PS1 `.bin` BIOS for many Crash / MGS discs, Nintendo DS firmware for some melonds setups, Sega CD / Dreamcast, etc.). Vexis never downloads BIOS. If Play gets a core and RetroArch still exits immediately, check RetroArch’s log / Online Updater → **Core System Files Downloader** for that system, then press Play again — the error stays on the game detail screen (never System → About).

**Ambiguous archives:** `.zip` / `.7z` ROMs are not auto-mapped — set `-L` manually in Settings → Emulator.

## RetroArch missing

If no emulator path is set or the path is gone, Play opens the Setup wizard (detect common install locations, Browse, or open the official RetroArch download page). Same pattern as before — one clear path, not a core picker.

## Verify (fresh machine / missing core)

1. Install RetroArch (empty or no cores for your system).
2. Install Vexis; finish Setup (emulator + ROM folder).
3. Remove any matching `*_libretro.*` under `<RetroArch>/cores/` and `%APPDATA%`-style Vexis `userData/libretro-cores/` if present.
4. Open a mapped ROM (e.g. `.nes`) → **Play**.
5. Expect a short “Getting nestopia…” status + thin progress bar, then fullscreen launch with `-L`.
6. Quit via Guide overlay → Close game, or F12. Play again should skip download (core cached).
7. Optional: disconnect network, delete the core, Play → soft error message; reconnect and Play retries successfully.

## Seamless session cfg

Each Play writes a temporary `--appendconfig` under Electron `userData` (`retroarch-session/vexis-seamless.cfg`):

- `video_fullscreen = true` + `video_windowed_fullscreen = true` — **borderless** (not exclusive) so the Vexis Guide overlay can sit always-on-top and HDMI audio devices stay available (CLI `-f` / `--fullscreen` are stripped when appendconfig is present)
- Covers full monitor **bounds** (not workArea) → **taskbar stays hidden** during play; main Vexis shell stays normal windowed/fullscreen as configured
- `auto_overrides_enable = false` — core/content/game overrides load **after** `--appendconfig` on CLI content load and would otherwise wipe session unmute (libretro#9007)
- `audio_enable = true` + `audio_mute_enable = false` + volume `0.0` + empty `audio_device` + `audio_wasapi_exclusive_mode = false`
- Windows sessions also set `audio_driver = xaudio` (shared mixer; avoids silent WASAPI exclusive / stale HDMI device opens)
- `config_save_on_exit = false` (does not overwrite your main `retroarch.cfg`)
- Keyboard exit: **F12**
- Guide overlay: **Guide** primary (XInputGetStateEx) · **Start+Select** fallback (Vexis main process; pauses RA) · emergency exit **F12**

When the process exits, Vexis restores shell focus.

### Steam-style Guide overlay

While RetroArch is running, **Guide** (primary) / **Start+Select** (fallback) / Ctrl+Shift+G opens an always-on-top Electron overlay on the **monitor where RetroArch is running** (does **not** quit RA):

- Resume · Pass controller (netplay) · Invite to party (host) · Close game
- Controller-friendly: A Confirm · B Resume · D-pad move — no mouse required
- Overlay steals OS focus (burst) on that display only so Chromium Gamepad API can read the pad — without focus, A/D-pad do nothing even though the menu is visible
- Closing returns focus to the RetroArch HWND on the correct display (never the shell or other-monitor apps)
- If overlay creation fails → retry overlay; never restoreShell while emulating (that leaked LB/RB tabs)

### Netplay session extras

**Play** is always solo — no `--host` / `--nick` / `--port` argv. Use **Host party** on an allowlisted game (or Accept an invite) when you want RetroArch netplay. Room password is session appendconfig only (`netplay_password`) — RetroArch has no `--password` CLI flag.

Host party / join appends RetroArch netplay keys (relay/MITM by default), including `input_netplay_game_watch = f9` for party turn-taking. For **N64** netplay host/guest only, Vexis also writes a temporary locked mupen64plus-next core-options file (`vexis-n64-netplay-core-options.cfg`) and sets `core_options_path` so host and guest share the same plugins and freeze common desync toggles. Solo N64 **Play** does **not** use that preset or netplay argv.

### Pass controller (party turn-taking)

1. Guide → overlay (or System fallback) → **Pass controller**
2. Focus RetroArch → inject **F9** (play ↔ spectate) → leave RA in the foreground
3. Friend Pass controller / F9 to take over

Windows injects the hotkey via Win32; other platforms show a fallback hint to press F9.

## Guide (leave game / quit app)

| Input | Action |
|-------|--------|
| Xbox **Guide** / PlayStation button (primary) | In-game: toggle always-on-top overlay on game's monitor; idle: System menu |
| **Start+Select** (fallback) | Same exclusive overlay / System path when Guide is OS-swallowed |
| **Y** / **△** | Shell System menu fallback when OS hides Guide |
| **Ctrl+Shift+G** | In-game: toggle overlay (does not quit); idle: System menu |
| **F12** in RetroArch | Emergency quit → return to Vexis |
| Overlay / System → **Pass controller** (netplay) | Toggle play ↔ spectate (F9) |

See `docs/seamless-guide-exit.md` for OS/Steam limits and the ownership stack.

## Legal

Bring-your-own ROMs and BIOS only. Do not commit, ship, download, or link copyrighted game files in this repo or in releases. Libretro **cores** (emulator plugins) from buildbot.libretro.com are fetched at runtime only.
