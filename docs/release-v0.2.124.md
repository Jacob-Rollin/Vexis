# Cutting GitHub Release `v0.2.124`

Desktop version is `0.2.124` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.124:** Batch #394 — keep-alive primary panes for all-menu Not Responding / lag on mid-decent PCs (lazy mount Home/Store/Library/Friends/Account; harvest active pane only). Follow-up to 0.2.123 hung-renderer recover.

## What’s in 0.2.124

1. **Lazy keep-alive panes** — Home / Store / Library / Friends / Account mount once; inactive `display:none` + `hidden` + `inert` (no remount cover/Convex storm on LB/RB).
2. **Harvest scopes to active pane** — `[data-console-pane].is-active` only; candidates reject inactive / `inert`.
3. **Ambient pad** — start one rAF after shell paint.
4. **Safe glass** — opaque System / Friends overlay dim; notifications + library add menu drop residual blur.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.124`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.124-win-x64.exe` | NSIS installer |
| `*-0.2.124-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.124 \
  apps/desktop/release/*-0.2.124-win-x64.exe \
  apps/desktop/release/*-0.2.124-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.124-portable.exe \
  --title "v0.2.124" \
  --notes-file docs/release-v0.2.124.md
```

Tag **`v0.2.124`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.124** (NSIS or in-app update from ≤0.2.123). Prefs / dogfood floor: clients below **0.2.124** are force-updated.
2. LB/RB Home ↔ Library ↔ Store ↔ Friends ↔ Profile: no remount stutter / Not Responding.
3. Guide / Account / Settings / Compare Close / Play still work; Details B leave-off OK.
4. F11 windowed leave still sticks.

Companion download (NSIS): see GitHub Release `v0.2.124` assets (`*-win-x64.exe`).
