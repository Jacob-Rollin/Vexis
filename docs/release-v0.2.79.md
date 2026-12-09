# Cutting GitHub Release `v0.2.79`

Desktop version is `0.2.79` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.79:** Exact restore from known-good dogfood for living-room FS / Guide taskbar, Home banner crop, and launch cfg without Display-preset integer-scale black boots (#298).

## What’s in 0.2.79

1. **Guide / living-room FS** — restore #291 sticky `setFullScreen` poke via `claimShellFocusForPad` reassert (pre-#293 soft-ensure) so Y Guide → Settings does not reveal the Windows taskbar.
2. **Home banner** — exact #291 `.home-console-art--photo` crop (`left: 22%`, `width: auto`, `height: min(78%, 38rem)`, `center 22%`).
3. **Launch** — session appendconfig stays free of Display preset `video_scale_integer` / shader injection (pre-0.2.72; #295 strip kept) so mupen/beetle are not integer-scaled black while snes9x still works.
4. **BYO BIOS** — Settings → Emulator clarifies RetroArch `system` folder next to Core Linked `retroarch.exe` (no BIOS files/links).
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.79`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.79-win-x64.exe` | NSIS installer |
| `*-0.2.79-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.79 \
  apps/desktop/release/*-0.2.79-win-x64.exe \
  apps/desktop/release/*-0.2.79-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.79-portable.exe \
  --title "v0.2.79" \
  --notes-file docs/release-v0.2.79.md
```

Tag **`v0.2.79`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.79` win-x64 exe, or update from 0.2.78 via System → About / launch modal.
2. Y Guide → Settings/Account: no Windows taskbar under shell.
3. Home MK64 hero matches #291 crop (no invented flush CSS).
4. Play Mario Kart 64 / Crash (with BIOS): game paints; Power Rangers still OK.
5. Crash without BIOS: yellow notice expected until dump is in `<RetroArch>/system`.

Companion download (NSIS): see GitHub Release `v0.2.79` assets (`*-win-x64.exe`).
