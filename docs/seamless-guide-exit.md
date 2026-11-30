# Seamless Guide exit (desktop)

## Goal

Leaving a RetroArch session should feel like staying inside Vexis: restore
fullscreen shell focus, open Quick Access when requested, and avoid dropping
the user into Steam Big Picture.

## What works today

| Input | Behavior |
| --- | --- |
| **Ctrl+Shift+G** (global) | Quits the tracked emulator with reason `guide`, restores Vexis fullscreen, opens Quick Access. |
| **Hold Select + Start** | RetroArch exit via session `--appendconfig` (does not rewrite `retroarch.cfg`). |
| **F12** | RetroArch keyboard exit (same appendconfig). |
| **Guide / PS / Y** while Vexis has pad focus | Opens left Quick Access (System \| Friends \| Medals). |
| **Any natural emulator exit** | Restores Vexis (`show` / `focus` / brief always-on-top / fullscreen). |
| **Any tracked `exited` event** | Clears Appwrite presence (`online`, null `current_game_title` / `current_console`) so web `/profile` does not stay “In Game”. |

## Limits (OS / Steam)

- The Xbox Guide button is frequently reserved by **Windows Game Bar** or
  **Steam Big Picture**. Electron and RetroArch cannot reliably capture it while
  another fullscreen process owns the pad.
- When Guide opens Steam BPM instead of Vexis, use **Ctrl+Shift+G** or
  **Select+Start**, then Vexis will reclaim focus on process exit.
- Closing Steam BPM’s Guide overlay does not notify Vexis — exit the emulator
  (or use the chord) so the tracked PID ends and restore runs.

## Implementation notes

- Launch path: RetroArch `-f` + temporary appendconfig (`electron/retroarch-session.ts`).
- Process tracking + `quitActiveEmulator` (`electron/launcher.ts`).
- Restore + global shortcut (`electron/main.ts` → `restoreVexisShell`).
- Quick Access UI (`apps/desktop/src/components/GuideOverlay.tsx`).

BYO ROMs/BIOS/cores only — Vexis never bundles copyrighted game files.
