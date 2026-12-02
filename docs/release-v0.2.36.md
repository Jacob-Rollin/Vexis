# Cutting GitHub Release `v0.2.36`

Desktop version is `0.2.36` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.36:** Ship Jacob’s post-0.2.35 Guide overlay reliability fixes from PR **#159** (atomic fail-closed open; N64 PowerShell / focus storm hardening).

## What’s in 0.2.36

1. **Atomic Guide open** — show overlay first (cached bounds), then NCI pause; if show fails or overlay isn’t visible after pause → fail closed (unpause + focus RA)
2. **No pause-without-UI / bounce** — stronger Guide debounce; steal/`ensure` while visible is a light reassert only
3. **N64 Guide lag/freeze** — coalesce stealer bursts; 1400ms single-pass watchdog; throttle focus PowerShell; shorter focus burst; debounced blur reclaim; bounds refine skips unchanged rects

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.36-win-x64.exe` | NSIS installer |
| `Vexis-0.2.36-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.36 \
  apps/desktop/release/Vexis-0.2.36-win-x64.exe \
  apps/desktop/release/Vexis-0.2.36-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.36-portable.exe \
  --title "Vexis v0.2.36" \
  --notes-file docs/release-v0.2.36.md
```

Tag **`v0.2.36`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.35:** launch → Update toast (or System → About → Check for updates) → install 0.2.36.
2. Prefer NSIS over portable.
3. Guide open/close ×10 — overlay always appears with pause; never stuck paused with no UI.
4. Start+Select ×10 — no bounce-reopen.
5. Mario Kart 64 — Guide several times; no multi-second lag / freeze.
6. Steam running — overlay still wins; Resume / B → PLAYING + RA focus.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.36/Vexis-0.2.36-win-x64.exe`
