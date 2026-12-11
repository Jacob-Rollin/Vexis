# Cutting GitHub Release `v0.2.88`

Desktop version is `0.2.88` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.88:** #317 Guide overlay-only in-game (no shell Menu leak after Quit) + launch Start/Explorer stealer dismiss with RA HWND fallback + Steam Store demote on Guide edge (`bUseXboxGuideButton=0` re-apply) + Controllers tip: Steam → Settings → Controller → Show Advanced Settings → OFF “Guide Button Focuses Steam”. Keeps #309 dual-mon / F11 / blur rules / zero-Z focused shell Menu. **No** `setKiosk` / sticky AOT. Never kill Steam.

## What’s in 0.2.88

1. **In-game / launch Guide** — overlay path only; never opens shell left Menu; Quit returns to game detail without drawer.
2. **Play handoff gate** — Guide during launch fights Start stealers; RA HWND fallback so FG does not land on Explorer (mon 2).
3. **Steam Guide** — re-write `bUseXboxGuideButton=0` every Guide edge; denser minimize/dismiss when Steam running; focused shell Guide quietly demotes Steam Store.
4. **Controllers tip** — exact path via Show Advanced Settings.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.88`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.88-win-x64.exe` | NSIS installer |
| `*-0.2.88-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.88 \
  apps/desktop/release/*-0.2.88-win-x64.exe \
  apps/desktop/release/*-0.2.88-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.88-portable.exe \
  --title "v0.2.88" \
  --notes-file docs/release-v0.2.88.md
```

Tag **`v0.2.88`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.88** (NSIS or in-app update from ≤0.2.87).
2. Details → Play → mash Guide as soon as RA paints — overlay or no-op; no Start/Explorer on mon 2; no left Menu.
3. In-game Guide → overlay only; Close game → detail without left drawer/blur.
4. Steam running → Guide does not leave Steam Store FG; Controllers tip shows Advanced Settings path.
5. Shell focused → Guide/Y Menu with zero-Z (#309).
6. Dual-mon alt-tab Cursor on mon 2 — no sticky AOT (#309).

Companion download (NSIS): see GitHub Release `v0.2.88` assets (`*-win-x64.exe`).
