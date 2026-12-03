# Cutting GitHub Release `v0.2.46`

Desktop version is `0.2.46` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.46:** Ship #207 dogfood polish consolidation + bounty Claim instant VX refresh + award_key user scope.

## What’s in 0.2.46

1. **Dogfood polish (#207)** — Friends profile restore, ambient 2× gain, Friends A/OSK + RS scroll, friend medals + signature, TITLE badge accuracy, Store cover / Library Uninstall / persist Remove.
2. **Bounty Claim VX** — invalidate own-profile cache and apply Function `vx_score`/`sync_level` immediately (no restart).
3. **awardMedal** — `award_key` scoped per user (global unique index hardening).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.46`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.46-win-x64.exe` | NSIS installer |
| `Vexis-0.2.46-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.46 \
  apps/desktop/release/Vexis-0.2.46-win-x64.exe \
  apps/desktop/release/Vexis-0.2.46-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.46-portable.exe \
  --title "Vexis v0.2.46" \
  --notes-file docs/release-v0.2.46.md
```

Tag **`v0.2.46`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.45 (or older):** launch → Update toast (required if below 0.2.46) → install 0.2.46.
2. Prefer NSIS over portable; quit portable if NSIS is installed.
3. Claim a weekly bounty → VX should bump in the account menu without restart.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.46/Vexis-0.2.46-win-x64.exe`
