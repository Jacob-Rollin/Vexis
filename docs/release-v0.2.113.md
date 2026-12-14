# Cutting GitHub Release `v0.2.113`

Desktop version is `0.2.113` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.113:** Batch #372 — Profile Showcase / hero polish followup after 0.2.112 dogfood.

## What’s in 0.2.113

1. **Showcase 3-up** — vertical medal tiles (icon → title), no +VX; shared rail `400px`.
2. **Wide profile shell** — Account/Friend content `max-width: 96rem` so 3-up + height match stay clean.
3. **Height-matched rail** — Showcase + Favorite/Recent stretch to match hero card height.
4. **Signature full-bleed** — cover art behind the entire hero card (not identity-only wash).
5. **Cleaner Sync bar** — thin track, no heavy indigo slab chrome.
6. **Friend Favorite/Recent** — title-only covers (no `time · system` badge); matches own profile.
7. **5-hub untouched** — Friends still shares Showcase track.
8. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.113`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.113-win-x64.exe` | NSIS installer |
| `*-0.2.113-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.113 \
  apps/desktop/release/*-0.2.113-win-x64.exe \
  apps/desktop/release/*-0.2.113-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.113-portable.exe \
  --title "v0.2.113" \
  --notes-file docs/release-v0.2.113.md
```

Tag **`v0.2.113`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.113** (NSIS or in-app update from ≤0.2.112). Prefs / dogfood floor: clients below **0.2.113** are force-updated.
2. Account/Friend Profile: 3 Showcase medals one row; signature fills hero; Sync bar clean; right column height matches hero; Friend covers title-only.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.113` assets (`*-win-x64.exe`).
