# Cutting GitHub Release `v0.2.82`

Desktop version is `0.2.82` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.82:** #305 surgically fixes post-0.2.81 dogfood fail — F11 snap-back from #304 boot settle ticks, Home banner `inset:unset` clearing v0.2.60 geometry, and boot FG thrash. Keeps medals/VX/UI chrome and #303 Play reclaim / Crash cores. No invented AOT settle storms.

## What’s in 0.2.82

1. **F11 / Living Room** — remove #304 boot soft-ensure settle ticks; restore v0.2.69 / #303 ready-to-show (`show` + `applyFullscreenOnLaunch` + `claimShellFocusForPad`). Soft-ensure gated on intentional windowed leave so F11 sticks.
2. **Home banner** — `.home-console-art--photo` keeps v0.2.60 metrics; drop trailing `inset: unset` that cleared `left:22%` / `right:0` (MK64 charcoal gap).
3. **Updater dismiss** — one soft FG reclaim (no settle tick storm). Boot may still need a click after updater/GB steal (accepted at v0.2.69).
4. **Start steal (dual-mon)** — keep `#304` StartMenuExperienceHost / SearchHost dismiss.
5. **Play reclaim / Crash** — unchanged from #303.
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.82`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.82-win-x64.exe` | NSIS installer |
| `*-0.2.82-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.82 \
  apps/desktop/release/*-0.2.82-win-x64.exe \
  apps/desktop/release/*-0.2.82-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.82-portable.exe \
  --title "v0.2.82" \
  --notes-file docs/release-v0.2.82.md
```

Tag **`v0.2.82`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.82` win-x64 exe, or update from 0.2.81 via System → About / launch modal.
2. Cold boot Living Room FS — F11 → windowed and **stays** windowed (no snap-back within ~5s / after updater Later).
3. Home hover banners — featured/MK64 art left fade ~22%, flush right, no charcoal gap.
4. Dual-mon System → Start steal still dismissed.
5. Play Crash + MK64 / Quit→Play reclaim still from #303.

Companion download (NSIS): see GitHub Release `v0.2.82` assets (`*-win-x64.exe`).
