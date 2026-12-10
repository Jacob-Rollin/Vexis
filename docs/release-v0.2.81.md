# Cutting GitHub Release `v0.2.81`

Desktop version is `0.2.81` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.81:** #303 restores v0.2.69-class living-room FS/F11 (no sticky leave-fs poke), v0.2.60 Home banner geometry, Crash/PS1 core+cue preference, and robust Play/boot RA/shell FG reclaim that survives external taskbar steals (Grok Build / toasts).

## What’s in 0.2.81

1. **F11 / Living Room** — bare toggle + leave-fs notify-only (v0.2.69-class); Guide Menu AOT soft-hold without poke bursts.
2. **Boot taskbar / FG race** — after show: soft-hold + dismiss stealers + delayed FG/ensure (ticks through ~4.5s, covering quiet updater check) + soft-ensure again on updater toast dismiss. Jacob v0.2.69: taskbar until updater cancel→click shell, or GB→shell — any FG steal, not GB-only.
2b. **Guide → Win11 Start (dual-monitor)** — stealer dismiss also closes `StartMenuExperienceHost` / `SearchHost` / `ShellExperienceHost` (Xbox Guide with Game Bar nexus off often opens Start on the other screen; pad then drives Start instead of System).
3. **Home banner** — `.home-console-art--photo` geometry matched to v0.2.60 (`height: min(78%, 38rem)`, `object-position: center 22%`, mask 28%) with calc width for img stretch.
4. **Crash / PS1 Play** — prefer SwanStation/Beetle over pcsx_rearmed; PS1-labeled `.bin` skips Genesis; sibling `.cue` preferred when present.
5. **Quit→Play reclaim** — minimize shell, AttachThreadInput FG, FG-probe retries ~4.5s while RA starts.
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.81`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.81-win-x64.exe` | NSIS installer |
| `*-0.2.81-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.81 \
  apps/desktop/release/*-0.2.81-win-x64.exe \
  apps/desktop/release/*-0.2.81-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.81-portable.exe \
  --title "v0.2.81" \
  --notes-file docs/release-v0.2.81.md
```

Tag **`v0.2.81`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.81` win-x64 exe, or update from 0.2.80 via System → About / launch modal.
2. Cold boot Living Room FS — taskbar should clear without GB→shell or updater-cancel→shell click (retry if another FG steals mid-boot).
3. F11 → windowed and **stays** windowed; F11 again re-enters FS.
4. Home hover banners — featured art position (v0.2.60-class).
5. Play Crash Bandicoot (PS1) + Mario Kart 64 — RA paints (not black / toast-only).
6. Guide overlay Quit → Play again — RA foreground without taskbar click.

Companion download (NSIS): see GitHub Release `v0.2.81` assets (`*-win-x64.exe`).
