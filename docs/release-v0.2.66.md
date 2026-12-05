# Cutting GitHub Release `v0.2.66`

Desktop version is `0.2.66` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.66:** Dogfood polish merge (#260) — Settings pad enter, Home/Library local banners, medal title badges, Showcase/RA pin icons, friend scroll, Game Details nav pill.

## What’s in 0.2.66

1. **Settings pad** — Right / Select enter content for General/Audio/Emulator/Library/Controllers/Friends&Chat; Account Right into Manage Profile then Switch Profile.
2. **Home/Library banners** — local `*-art://` top-right fade paint (disk re-attach; no dual-decode crash).
3. **Friend/own medals** — game title shown as indigo badge (not muted description look).
4. **Edit Profile Showcase** — RA achievement icons on pins; LT/RT + LB/RB game cycle.
5. **Friend profile** — “Pinned Medals” → “Showcase”; pad Up after medals scroll reveals page top.
6. **Game Details nav** — Home/Library top-nav pill stays highlighted.
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.66`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.66-win-x64.exe` | NSIS installer |
| `*-0.2.66-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.66 \
  apps/desktop/release/Vexis-0.2.66-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.66-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.66-portable.exe \  # pragma: allowlist secret
  --title "v0.2.66" \
  --notes-file docs/release-v0.2.66.md
```

Tag **`v0.2.66`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.66` win-x64 exe, or update from 0.2.65 via System → About / launch modal.
2. Settings: Right/A into Controllers and Account Manage → Switch.
3. Home hover tiles with cached banners → top-right photo fade (no black freeze).
4. Friend + own Medals: game title badge; Friend Showcase label; pad Up from deep medals reveals hub.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.66/Vexis-0.2.66-win-x64.exe  # pragma: allowlist secret
