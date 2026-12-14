# Cutting GitHub Release `v0.2.102`

Desktop version is `0.2.102` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.102:** PR #343 — web navbar/Updates/footer polish; Account Back focus; Hardcore + Quick-Resume; CoverArtImage filler everywhere; profile signature wash + 10-ft type; status pip on 45° BR rim; general RA untested/incompatible hash warn (any game via Connect virtual ids). <!-- pragma: allowlist secret -->

## What’s in 0.2.102

1. **Web companion** — centered navbar pill; Updates hero without duplicate logo; collapsed Earlier versions; footer BYO + dynamic version.
2. **Desktop UX** — Account Back restores pad focus; Hardcore Mode + Quick-Resume gates; shared cover melt filler; signature opacity-30 + charcoal L→R; presence pip on avatar rim.
3. **RA hash compatibility** — Persist Connect `raHashCompatibility`; Game Medals amber warn for **any** mapped game whose dump is untested / incompatible / patch-required (not KI-only).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.102`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.102-win-x64.exe` | NSIS installer |
| `*-0.2.102-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.102 \
  apps/desktop/release/*-0.2.102-win-x64.exe \
  apps/desktop/release/*-0.2.102-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.102-portable.exe \
  --title "v0.2.102" \
  --notes-file docs/release-v0.2.102.md
```

Tag **`v0.2.102`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.102** (NSIS or in-app update from ≤0.2.101). Prefs / dogfood floor: clients below **0.2.102** are force-updated.
2. Spot-check: navbar/Updates, Account Back focus, Hardcore Quick-Resume, cover filler, signature wash, presence pip, untested-hash warn on a non-linked dump.
3. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.102` assets (`*-win-x64.exe`).
