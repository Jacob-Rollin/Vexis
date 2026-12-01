# Seamless Guide exit (desktop)

## Goal

Leaving a RetroArch session should feel like staying inside Vexis: restore
fullscreen shell focus, clear in-game presence, open the System menu when
requested, and avoid dropping the user into Steam Big Picture.

## Exit to Vexis (do this)

| Input | Behavior |
| --- | --- |
| **Guide → System → Close game** | Quits the tracked emulator (if running), clears `in_game` presence, restores Vexis fullscreen. |
| **Ctrl+Shift+G** (global) | While playing: toggles Guide overlay over RetroArch (does not quit). Shell: opens System. |
| **Start+Select** | Main-process chord → Guide overlay only (does **not** exit RA or focus the shell). |
| **F12** | RetroArch keyboard emergency exit (appendconfig). |
| **Any natural emulator exit** | Restores Vexis (`show` / `focus` / brief always-on-top / fullscreen) + clears presence. |

On Play, Vexis shows a short on-screen tip with these chords when a tip has not
been dismissed for the session launch.

## System menu (Guide / Y / △)

Centered BPM-style Power menu (not a side panel). Options: **Close game** (when
playing), **Mute/Unmute UI**, **Switch profile**, **About** (version + Check for
updates), **Quit app**, **Cancel**. Invite friends lives under **Friends & Chat**
only. Opening System preserves the current game detail so a failed Play still
shows its error after you Cancel — Play never routes into About.

| Input | Behavior |
| --- | --- |
| **Xbox Guide / PS** (best-effort) | Opens System. With **Vexis owns Guide** on: XInput poll + minimize reclaim fight Steam/Game Bar focus steals. |
| **Y / △** | Same System menu (fallback when the OS hides Guide; Library Y is Sort when that screen owns Y). |
| **Left rail → System** | Same centered menu. |

## Vexis owns Guide (Settings → Controllers)

Default **on**. While Vexis is open:

1. **Gamepad `buttons[16]`** — when Chromium sees Guide/PS, open System and notify main.
2. **XInput Guide bit (Windows)** — PowerShell helper polls `xinput1_4` for `0x0400`; on edge, restore shell + open System.
3. **Minimize reclaim** — Steam BPM often minimizes the previous app when Guide opens Big Picture; Vexis restores focus + System. **Suppressed during Play** (core download + RetroArch spawn/handoff) so a fullscreen launch is not mistaken for Guide theft.
4. **Blur-after-Guide** — only if a Guide edge was seen in the last ~900ms (never plain Alt-Tab).
5. **Exit restore** — on any tracked emulator exit: `restore` if minimized, `show` /
   `focus` / brief always-on-top, re-assert fullscreen, renderer `clearPresence`.

Living-room tips (also in Settings → Controllers):

- Disable Steam **“Xbox button opens Big Picture”**
- Disable **Steam overlay** for Vexis (game properties)
- Turn off **Xbox Game Bar** (Windows Settings → Gaming)
- Prefer **Start+Select** / **Ctrl+Shift+G** when Guide is OS-swallowed; **F12** emergency quit

Turn the setting **off** to restore normal minimize / ignore Guide reclaim (chords still work).

## Switch profile

**Switch profile** (System menu, Account menu, Settings → Account) returns to
**Who's Playing** without signing out of Appwrite. The warm session tile can
re-enter the shell without re-auth; other tiles go through sign-in.

## Limits (OS / Steam)

There is **no** supported exclusive Guide capture API for ordinary Win32 / Electron apps. Residual cases:

| Situation | What happens | Workaround |
| --- | --- | --- |
| Steam **“Use the Xbox button to open Big Picture”** | Steam may still launch BPM in the background even after Vexis reclaims | Disable that Steam setting; keep **Vexis owns Guide** on |
| **Steam overlay** for Vexis | Overlay / shift-tab can steal focus after exit | Disable overlay for Vexis in Steam game properties |
| Windows **Game Bar** (Win+G / Xbox Game Bar) | Overlay can still appear | Settings → Gaming → Xbox Game Bar → Off |
| Guide while **RetroArch** is focused | OS/Steam often swallow Guide before RetroArch or Vexis | **Start+Select** or **Ctrl+Shift+G** opens overlay; **F12** emergency quit |
| Closing Steam BPM overlay alone | Does not notify Vexis | Exit the emulator (or use the chord) so the tracked PID ends |
| Exclusive Guide capture | Not available to ordinary Electron / Win32 apps | Best-effort reclaim only; chords remain the reliable fallback |

Prefer the real reclaim stack above over relying only on the chord — the chord remains the reliable fallback.

## Implementation notes

- Guide ownership: `electron/guide-ownership.ts` (minimize / XInput Guide + Start+Select / IPC).
- In-game overlay: `electron/game-overlay.ts` + `overlay-focus.ts` (Win32 foreground) + `retroarch-network-cmd.ts` (pause/unpause).
- Setting: `vexisOwnsGuide` in `electron/settings.ts` (Controllers toggle).
- Launch path: RetroArch `-L` + temporary `--appendconfig` (`electron/retroarch-session.ts` / `seamless-session-cfg.ts`); no CLI `-f` when appendconfig is present; localhost `network_cmd`.
- Process tracking + `quitActiveEmulator` (`electron/launcher.ts`).
- Restore + global shortcut (`electron/main.ts` → `restoreVexisShell` — shell only when not emulating).
- System / Power UI (`apps/desktop/src/components/SystemPowerMenu.tsx`).
- Presence clear on any emulator exit (`ConsoleShell` → `clearPresence`); shell pad disabled while emulator running.

BYO ROMs/BIOS only — Vexis never bundles copyrighted game files.
