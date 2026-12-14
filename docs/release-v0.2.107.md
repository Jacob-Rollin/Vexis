# Cutting GitHub Release `v0.2.107`

Desktop version is `0.2.107` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.107:** PR #353 — Library refresh rematch no longer sticks Killer Instinct (and similar) on Named_Titles banners; Worker SGDB heroes can upgrade after a Rev swap. Edit Profile lock plate on every locked frame color/effect chip; Sparkle redesigned as soft rim glints. Soft-reject of tiny Named_Titles as full-bleed heroes stays.

## What’s in 0.2.107

1. **Library rematch** — Path/size change clears hashes + Named_Titles remotes; orphan banner disks wiped; Named_Titles Worker cache skipped; always enqueue missing scrapes.
2. **Home / Library / Details** — Soft-reject forgets static Named_Titles banners; Details scrapes when no wide remote.
3. **Edit Profile** — Centered lock icon + Locked plate on all locked chrome chips; Sync N stays in chip meta; Sparkle soft rim glints (Sync 10).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.107`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.107-win-x64.exe` | NSIS installer |
| `*-0.2.107-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.107 \
  apps/desktop/release/*-0.2.107-win-x64.exe \
  apps/desktop/release/*-0.2.107-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.107-portable.exe \
  --title "v0.2.107" \
  --notes-file docs/release-v0.2.107.md
```

Tag **`v0.2.107`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.107** (NSIS or in-app update from ≤0.2.106). Prefs / dogfood floor: clients below **0.2.107** are force-updated.
2. Spot-check: remove/re-add KI Rev via Library Refresh → Home SGDB hero (or melt then heal), Details not empty; Edit Profile locked chips show plate + Locked with Sync readable; Sparkle glints softly when unlocked.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.107` assets (`*-win-x64.exe`).
