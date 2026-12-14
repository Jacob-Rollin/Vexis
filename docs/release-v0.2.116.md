# Cutting GitHub Release `v0.2.116`

Desktop version is `0.2.116` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.116:** Batch #378 — Friend Profile B/Back navigation stack + Own/Friend Sync bar / action pill polish after 0.2.115 dogfood.

## What’s in 0.2.116

1. **Friend Profile back stack** — Friends → Profile → their friend (and Own Profile → friend → friend) pushes; B/Back pops to the previous profile instead of exiting the flow.
2. **Selectors first** — Compare (and other selectors) still dismiss on B before a stack pop.
3. **Thicker Sync bar** — ~`h-2.5` track with subtle Electric Indigo fill glow (Own + Friend).
4. **Mid-centered action pills** — slightly larger pills sit between Sync and card bottom; header height kept (no card shrink).
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.116`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.116-win-x64.exe` | NSIS installer |
| `*-0.2.116-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.116 \
  apps/desktop/release/*-0.2.116-win-x64.exe \
  apps/desktop/release/*-0.2.116-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.116-portable.exe \
  --title "v0.2.116" \
  --notes-file docs/release-v0.2.116.md
```

Tag **`v0.2.116`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.116** (NSIS or in-app update from ≤0.2.115). Prefs / dogfood floor: clients below **0.2.116** are force-updated.
2. Friends → Friend Profile → their friend → B returns to previous profile (same for Own Profile drills).
3. Own/Friend header: thicker Sync + indigo glow; action pills mid-centered under Sync.

Companion download (NSIS): see GitHub Release `v0.2.116` assets (`*-win-x64.exe`).
