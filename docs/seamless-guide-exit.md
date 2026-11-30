# Seamless Guide exit (desktop)

## Goal

Leaving a RetroArch session should feel like staying inside Vexis: restore
fullscreen shell focus, clear in-game presence, open Quick Access when
requested, and avoid dropping the user into Steam Big Picture.

## Exit to Vexis (do this)

| Input | Behavior |
| --- | --- |
| **Guide → Close game** | Quits the tracked emulator (if running), clears `in_game` presence, restores Vexis fullscreen. |
| **Ctrl+Shift+G** (global) | Quits the tracked emulator with reason `guide`, restores Vexis fullscreen, opens Quick Access. |
| **Hold Select + Start** | RetroArch exit via session `--appendconfig` (does not rewrite `retroarch.cfg`). |
| **F12** | RetroArch keyboard exit (same appendconfig). |
| **Any natural emulator exit** | Restores Vexis (`show` / `focus` / brief always-on-top / fullscreen) + clears presence. |

On Play, Vexis shows a short on-screen tip with these chords when a tip has not
been dismissed for the session launch.

## Quick Access (Guide / Y / △)

| Input | Behavior |
| --- | --- |
| **Xbox Guide / PS** (best-effort) | Opens left Quick Access. With **Vexis owns Guide** on: XInput poll + minimize reclaim fight Steam/Game Bar focus steals. |
| **Y / △** | Same Quick Access (fallback when the OS hides Guide). |

## Vexis owns Guide (Settings → Controllers)

Default **on**. While Vexis is open:

1. **Gamepad `buttons[16]`** — when Chromium sees Guide/PS, open Quick Access and notify main.
2. **XInput Guide bit (Windows)** — PowerShell helper polls `xinput1_4` for `0x0400`; on edge, restore shell + open Quick Access.
3. **Minimize reclaim** — Steam BPM often minimizes the previous app when Guide opens Big Picture; Vexis restores focus + Quick Access.
4. **Blur-after-Guide** — only if a Guide edge was seen in the last ~700ms (never plain Alt-Tab).

Turn the setting **off** to restore normal minimize / ignore Guide reclaim (chords still work).

## Switch profile

**Switch profile** (Guide, Account menu, Settings → Account) returns to
**Who's Playing** without signing out of Appwrite. The warm session tile can
re-enter the shell without re-auth; other tiles go through sign-in.

## Limits (OS / Steam)

There is **no** supported exclusive Guide capture API for ordinary Win32 / Electron apps. Residual cases:

| Situation | What happens | Workaround |
| --- | --- | --- |
| Steam **“Use the Xbox button to open Big Picture”** | Steam may still launch BPM in the background even after Vexis reclaims | Disable that Steam setting; keep **Vexis owns Guide** on |
| Windows **Game Bar** (Win+G / Xbox Game Bar) | Overlay can still appear | Settings → Gaming → Xbox Game Bar → Off |
| Guide while **RetroArch** is focused | OS/Steam often swallow Guide before RetroArch or Vexis | **Ctrl+Shift+G** or **Select+Start** / **F12**; Vexis restores on process exit |
| Closing Steam BPM overlay alone | Does not notify Vexis | Exit the emulator (or use the chord) so the tracked PID ends |

Prefer the real reclaim stack above over relying only on the chord — the chord remains the reliable fallback.

## Implementation notes

- Guide ownership: `electron/guide-ownership.ts` (minimize / XInput / IPC).
- Setting: `vexisOwnsGuide` in `electron/settings.ts` (Controllers toggle).
- Launch path: RetroArch `-f` + temporary appendconfig (`electron/retroarch-session.ts`).
- Process tracking + `quitActiveEmulator` (`electron/launcher.ts`).
- Restore + global shortcut (`electron/main.ts` → `restoreVexisShell`).
- Quick Access UI (`apps/desktop/src/components/GuideOverlay.tsx`).
- Presence clear on any emulator exit (`ConsoleShell` → `clearPresence`).

BYO ROMs/BIOS only — Vexis never bundles copyrighted game files.
