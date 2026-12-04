# Cutting GitHub Release `v0.2.59`

Desktop version is `0.2.59` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.59:** v0.2.58 pad was dead until a window click after the focus-harvest MO nuke (#244), plus dogfood polish folded into one PR (#246).

## What’s in 0.2.59

1. **Pad on launch / Who’s Playing** — soft Electron `claimFocus` after show+fullscreen; App bridges `shell:focus-restored`; post-paint picker harvest; `wakePad()` on useGamepad mount; `FOCUS_HARVEST_MO_ENABLED` stays false.
2. **Convex bounty claim** — WeeklyBountiesStrip claims via `medals.awardMedal` (no Appwrite “Sign in required”).
3. **RA medals** — `/api/ra-progress?fresh=1` bypass; Connect virtual game id canonicalize; Profile GAMES from Convex; in-game medal toasts.
4. **Pad leave-off** — Home/Store/Highlights/Library Search Back restore; Settings UI volume Left/Right; Edit Profile selected focus ring distinct.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.59`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.59-win-x64.exe` | NSIS installer |
| `*-0.2.59-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.59 \
  apps/desktop/release/Vexis-0.2.59-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.59-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.59-portable.exe \  # pragma: allowlist secret
  --title "v0.2.59" \
  --notes-file docs/release-v0.2.59.md
```

Tag **`v0.2.59`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.59` win-x64 exe, or update from 0.2.58 via System → About / launch modal.
2. Cold open → Who’s Playing: D-pad / A without clicking the window.
3. Claim Polygon Pioneer (no “Sign in required”); Profile GAMES shows RA medals.
4. Sit ≥2 minutes Home/Library — no black-screen thrash.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.59/Vexis-0.2.59-win-x64.exe  # pragma: allowlist secret
