# Cutting GitHub Release `v0.2.105`

Desktop version is `0.2.105` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.105:** PR #349 — Home soft-rejects tiny Libretro Named_Titles (e.g. Killer Instinct 256×224) as ambient heroes; charcoal wash instead of pixelated object-cover stretch. Worker/scrape banners are SGDB heroes only; Named_Titles stay on titleScreenUrl. CoverArtImage tiles unchanged.

## What’s in 0.2.105

1. **Home / Library hero** — Soft-reject banners below 640px wide or aspect 1.55 → CSS wash (no pixelation).
2. **Game Details** — No cover / title-screen fallback for full-bleed hero.
3. **Metadata** — Banner slot = SteamGridDB heroes only; Named_Titles → titleScreenUrl.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.105`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.105-win-x64.exe` | NSIS installer |
| `*-0.2.105-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.105 \
  apps/desktop/release/*-0.2.105-win-x64.exe \
  apps/desktop/release/*-0.2.105-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.105-portable.exe \
  --title "v0.2.105" \
  --notes-file docs/release-v0.2.105.md
```

Tag **`v0.2.105`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.105** (NSIS or in-app update from ≤0.2.104). Prefs / dogfood floor: clients below **0.2.105** are force-updated.
2. Spot-check: focus Killer Instinct on Home → charcoal wash (not pixelated title screen); titles with real SGDB heroes still paint the photo layer; Jump Back In covers unchanged.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.105` assets (`*-win-x64.exe`).
