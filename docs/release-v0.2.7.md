# Cutting GitHub Release `v0.2.7`

Desktop version is `0.2.7` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.7:** `v0.2.6` remained a **draft** while landing, profile/updates, controller fix, day-one, and console-feel landed on `main`. This tag rebuilds NSIS from current `main` so `/releases/latest` resolves to a public installer.

## What’s in 0.2.7

1. Everything from the 0.2.6 combined set (brand lock, neon avatars, Medals/VX, seamless RetroArch, console UI SFX)
2. Day-one wins — auto-update prompts, ROM title cleanup, slim setup wizard
3. Console-feel polish — button prompts, ambient pad, D-pad vs shoulder SFX
4. Companion: console-brand landing, gamer profile + System Software updates, Controllers pad SVG
5. Download CTAs → `https://github.com/Jacob-Rollin/Vexis/releases/latest`

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.7-win-x64.exe` | NSIS installer |
| `Vexis-0.2.7-portable.exe` | Sideload |

```bash
gh release create v0.2.7 \
  apps/desktop/release/Vexis-0.2.7-win-x64.exe \
  apps/desktop/release/Vexis-0.2.7-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.7-portable.exe \
  --title "Vexis v0.2.7" \
  --notes-file docs/release-v0.2.7.md
```

Tag **`v0.2.7`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft) so `/releases/latest` and electron-updater see it.

## Companion download

Web CTA points at:

`https://github.com/Jacob-Rollin/Vexis/releases/latest`

Direct NSIS (after publish):

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.7/Vexis-0.2.7-win-x64.exe`
