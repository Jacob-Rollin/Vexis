# Cutting GitHub Release `v0.2.47`

Desktop version is `0.2.47` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.47:** Ship #209 dogfood client fixes (Home/profile crash, Compare, medals scope, ambient, Apotris, A-hold).

## What’s in 0.2.47

1. **Home first** — shell remounts per user; empty Home CTA prioritizes Add games (not Store).
2. **Profile badge crash** — `AccountMenu` bounty-refresh hook moved above early return (Rules of Hooks).
3. **Ambient louder** — `AMBIENT_MASTER_GAIN = 1.0` + louder cartridge-wave beds.
4. **Compare** — Close auto-focus; Close/B only dismiss; no full-modal highlight.
5. **Medals scoped** — All/Games/Locked use viewed-user catalog (own + friend Profile).
6. **Home A** — confirm rising-edge only (no hold-repeat auto-launch into Play).
7. **Apotris cover** — bundled `/store-covers/apotris.png` (COEP-safe).
8. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.47`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.47-win-x64.exe` | NSIS installer |
| `Vexis-0.2.47-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.47 \
  apps/desktop/release/Vexis-0.2.47-win-x64.exe \
  apps/desktop/release/Vexis-0.2.47-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.47-portable.exe \
  --title "Vexis v0.2.47" \
  --notes-file docs/release-v0.2.47.md
```

Tag **`v0.2.47`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.46 (or older):** launch → Update toast (required if below 0.2.47) → install 0.2.47.
2. Prefer NSIS over portable; quit portable if NSIS is installed.
3. Smoke: Home after sign-in; profile badge; Compare Close/B; medals filters; ambient; Apotris art; Home A opens details only.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.47/Vexis-0.2.47-win-x64.exe`
