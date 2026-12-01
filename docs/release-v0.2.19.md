# Cutting GitHub Release `v0.2.19`

Desktop version is `0.2.19` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.19:** Ship the desktop sounds restore (#99) so NSIS installs on `v0.2.18` get boot / UI SFX / ambient working again.

## What’s in 0.2.19

1. **#99 — Desktop sounds restored** — single shared `audio-*.js` chunk so mute/volume/`AudioContext` stay one bus; boot Sound A on the shared graph; `autoplayPolicy: no-user-gesture-required`; unlock + resume-before-play; ambient buffer deferred one microtask; CSP `media-src`
2. Everything already on `main` from #95–#98 / `v0.2.18` (covers, `/messages`, silent NSIS update)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.19-win-x64.exe` | NSIS installer |
| `Vexis-0.2.19-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.19 \
  apps/desktop/release/Vexis-0.2.19-win-x64.exe \
  apps/desktop/release/Vexis-0.2.19-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.19-portable.exe \
  --title "Vexis v0.2.19" \
  --notes-file docs/release-v0.2.19.md
```

Tag **`v0.2.19`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.18 (or earlier):** launch → Update toast (or System → About → Check for updates) → install 0.2.19.
2. Prefer NSIS over portable.
3. Cold launch → hear boot hum/chime; D-pad → navigation cues; idle → ambient pad.
4. Display → Mute UI sounds → silence; unmute restores.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.19/Vexis-0.2.19-win-x64.exe`
