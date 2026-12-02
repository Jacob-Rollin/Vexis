# Seamless Guide exit (desktop)

## Goal

Leaving a RetroArch session should feel like staying inside Vexis: restore
fullscreen shell focus, clear in-game presence, open the System menu when
requested, and avoid dropping the user into Steam Big Picture or other-monitor
apps.

## Exit to Vexis (do this)

| Input | Behavior |
| --- | --- |
| **Guide → Close game** | Quits the tracked emulator (if running), clears `in_game` presence, restores Vexis fullscreen. |
| **Xbox Guide / PS** (primary) | While playing: toggles Guide overlay on the **game's monitor** (does not quit). Shell: opens System. |
| **Start+Select** (fallback) | Same overlay / System path when Guide is OS-swallowed. Leak-free — never focuses shell tabs or other apps. |
| **Ctrl+Shift+G** (global) | While playing: toggles Guide overlay. Shell: opens System. |
| **F12** | RetroArch keyboard emergency exit (appendconfig). |
| **Any natural emulator exit** | Restores Vexis (`show` / `focus` / brief always-on-top / fullscreen) + clears presence. |

On Play, Vexis shows a short on-screen tip with these chords when a tip has not
been dismissed for the session launch.

## System menu + shell Menu (Guide / Y / △)

Centered BPM-style Power menu (not a side panel). Options: **Close game** (when
playing), **Mute/Unmute UI**, **Switch profile**, **About** (version + Check for
updates), **Quit app**, **Cancel**. Invite friends lives under **Friends & Chat**
only. Opening System preserves the current game detail so a failed Play still
shows its error after you Cancel — Play never routes into About.

| Input | Behavior |
| --- | --- |
| **Xbox Guide / PS** (best-effort) | Shell: System. In-game: overlay. With **Vexis owns Guide** on: XInputGetStateEx + Game Bar nexus suppress + minimize reclaim. |
| **Y / △** | Shell **Menu** flyout over the **current** page (Friends / Library / Profile stay put). Library Y is Sort when that screen owns Y. |
| **Menu → System** | Same centered Power menu. |

## Vexis owns Guide (Settings → Controllers)

Default **on**. While Vexis is open:

1. **Gamepad `buttons[16]`** — when Chromium sees Guide/PS, open System/Menu and notify main.
2. **XInputGetStateEx Guide bit (Windows)** — PowerShell helper polls `xinput1_4` ordinal **#100** for `0x0400` (stock `XInputGetState` often strips Guide). Primary open/close.
3. **Start+Select (Back+Start)** — reliable fallback chord when Guide is swallowed; same exclusive overlay path.
4. **Game Bar + Steam Guide suppress + BPM dismiss** — while ownership is on, sets `HKCU\Software\Microsoft\GameBar\UseNexusForGameBarEnabled=0` and best-effort `HKCU\Software\Valve\Steam\bUseXboxGuideButton=0`, restoring both on quit / toggle off. After a Guide edge, dismisses Game Bar / XboxGamingOverlay, **minimizes Steam Big Picture**, and **re-focuses the Vexis overlay HWND** so minimize does not hand the pad to RetroArch.
5. **Minimize reclaim** — Steam BPM often minimizes the previous app when Guide opens Big Picture; Vexis restores focus + System. **Suppressed during Play** (core download + RetroArch spawn/handoff) so a fullscreen launch is not mistaken for Guide theft.
6. **Blur-after-Guide** — only if a Guide edge was seen in the last ~900ms (never plain Alt-Tab). While emulating, **reassert** overlay (do not toggle it closed when Game Bar steals focus).
7. **Exit restore** — on any tracked emulator exit: `restore` if minimized, `show` /
   `focus` / brief always-on-top, re-assert fullscreen, renderer `clearPresence`.

Living-room tips (also in Settings → Controllers):

- Disable Steam **“Xbox button opens Big Picture”**
- Disable **Steam overlay** for Vexis (game properties)
- Prefer **Guide**; use **Start+Select** / **Ctrl+Shift+G** when Guide is OS-swallowed; **F12** emergency quit

Turn the setting **off** to restore normal minimize / ignore Guide reclaim and restore the prior Game Bar controller shortcut (chords still work).

## Multi-monitor

| Behavior | Detail |
| --- | --- |
| Overlay placement | Resolves RetroArch HWND bounds → picks the Electron display with max overlap (DPI-aware) → covers that monitor |
| Focus open | Foreground only the overlay window on the game's display — never the shell or apps on the other monitor |
| Focus close | Unpause RA + `SetForegroundWindow` on the game's HWND (largest visible window for the tracked PID) |
| Pad | Chromium Gamepad needs the focused overlay document; focus burst + RA pause keep D-pad / A / B alive |

## Guide overlay Save / Load / Friends

While RetroArch is paused under the Vexis Guide overlay (UI-only — never the
RA Quick Menu):

| Action | Behavior |
| --- | --- |
| **Save / Load** | Slots 1–3 via NCI `SAVE_STATE_SLOT` / `LOAD_STATE_SLOT`. Files land under `userData/users/<vexisUserId>/states` (SRAM under `…/saves`). Guest / signed-out → `users/local/…`. |
| **Friends** | Slim sheet: online friends, recent DM peeks, quick-reply presets, party invite when hosting. Not the full Friends page. |
| **B / Back** | One level up (Save/Load/Friends → menu → Resume). Guide / Start+Select still Resume + unpause. |

No Appwrite Storage/schema is required for Save/Load isolation — local paths
only. Friends/DMs reuse existing `messages` / `friendships` collections.

## Acceptance (regressions that must not return)

1. **No shell / other-app leaks** — Guide and Start+Select must not change shell LB/RB tabs or steal focus to browsers on another monitor.
2. **Pad-navigable overlay every time** — D-pad Up/Down, A select, B close work without a mouse (focus capture + RA pause).
3. **Vexis overlay only** — Guide / Close-game must not open RetroArch Quick Menu; pad must not drive both UIs. Resume unpauses RA.
4. **Save isolation** — switching Vexis accounts must not share savestate folders.

## Limits (OS / Steam)

There is **no** supported exclusive Guide capture API for ordinary Win32 / Electron apps. True exclusivity needs driver / Steam Input / in-process XInput hooks. Residual cases:

| Situation | What happens | Workaround |
| --- | --- | --- |
| Steam **“Use the Xbox button to open Big Picture”** | Steam may still launch BPM; Vexis sets `bUseXboxGuideButton=0` while ownership is on and minimizes + re-focuses overlay after Guide | Disable that Steam setting for cleanest path; keep **Vexis owns Guide** on; **re-launch** the ROM after updating so session `menu_driver=null` applies |
| **Steam overlay** for Vexis | Overlay / shift-tab can steal focus after exit | Disable overlay for Vexis in Steam game properties |
| Windows **Game Bar** (Win+G / Xbox Game Bar) | Win+G still works; controller nexus is suppressed while ownership is on | Keep **Vexis owns Guide** on; Start+Select if needed |
| Guide while **RetroArch** is focused | OS/Steam often swallow Guide before RetroArch or Vexis | **Start+Select** or **Ctrl+Shift+G** opens overlay; **F12** emergency quit |
| Exclusive Guide capture | Not available to ordinary Electron / Win32 apps | XInputGetStateEx + Game Bar nexus suppress + overlay focus + RA pause; chords remain reliable |
| Dual monitors + DPI mismatch | Wrong-monitor overlay if HWND lookup fails | Cursor-nearest display fallback; Start+Select still leak-free |

Prefer the reclaim + overlay stack above over relying only on the chord — the chord remains the reliable fallback.

## Implementation notes

- Guide ownership: `electron/guide-ownership.ts` (XInputGetStateEx Guide + Start+Select / IPC).
- Game Bar / Steam stealers: `electron/game-bar-suppress.ts` (Game Bar nexus + Steam Guide DWORD + dismiss burst with overlay HWND refocus).
- Multi-monitor: `electron/display-match.ts` + `getProcessWindowBounds` in `overlay-focus.ts`.
- In-game overlay: `electron/game-overlay.ts` + `overlay-focus.ts` (Win32 foreground) + `retroarch-network-cmd.ts` (pause early; Resume = MENU close + ensure PLAYING + delayed HWND focus).
- Setting: `vexisOwnsGuide` in `electron/settings.ts` (Controllers toggle).
- Launch path: RetroArch `-L` + temporary `--appendconfig` (`electron/retroarch-session.ts` / `seamless-session-cfg.ts`); no CLI `-f` when appendconfig is present; localhost `network_cmd`; session cfg nulls menu/pause toggles and sets `menu_driver=null` / `menu_enable=false` so Guide / Start+Select open **only** the Vexis overlay (Resume = game, not RA Quick Menu).
- Process tracking + `quitActiveEmulator` (`electron/launcher.ts`).
- Restore + global shortcut (`electron/main.ts` → `restoreVexisShell` — shell only when not emulating).
- System / Power UI (`apps/desktop/src/components/SystemPowerMenu.tsx`).
- Presence clear on any emulator exit (`ConsoleShell` → `clearPresence`); shell pad disabled while emulator running.

BYO ROMs/BIOS only — Vexis never bundles copyrighted game files.
