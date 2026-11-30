# Cutting GitHub Release `v0.2.6`

Desktop version is `0.2.6` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Preferred workflow:** merge combined PR → create a GitHub Release with NSIS assets → **Publish** it (drafts are invisible to `electron-updater`) → companion download URLs already point at `v0.2.6`.

## What’s in 0.2.6 (combined #15–#19)

1. **Brand lock** — `vexis-sheet.png` sharp slice pipeline, CRT boot settle + Sound A, Obsidian / Electric Indigo theme, wrangler preview config
2. **Neon avatar pool** — 37 circular cyberpunk portraits (SVGs retired)
3. **Medals + VX** — Appwrite catalog / user_medals, award Function, toast + showcase, Sync Level chrome
4. **Seamless RetroArch** — fullscreen auto-core launch, Guide overlay (Close game / Invite / Log out / Quit)
5. **Console UI SFX** — move / confirm / back / Guide cues; Display → Mute UI sounds (shared with boot)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.6-win-x64.exe` | NSIS installer |
| `Vexis-0.2.6-portable.exe` | Sideload |

```bash
gh release create v0.2.6 \
  apps/desktop/release/Vexis-0.2.6-win-x64.exe \
  apps/desktop/release/Vexis-0.2.6-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  --title "Vexis v0.2.6" \
  --notes-file docs/release-v0.2.6.md \
  --draft
```

Tag **`v0.2.6`** must match `package.json` version for electron-updater.

### For friends (auto-update)

1. Build: `pnpm dist:desktop`
2. Create the release (draft is OK while uploading): include `Vexis-0.2.6-win-x64.exe`, `.blockmap`, and `latest.yml`.
3. **Publish** the release on GitHub — leave it draft and packaged installs will never see the update.
4. Friends on a prior **NSIS** install get a quiet toast (Update → download → Restart & install, with a second confirm before quit). Portable builds do not auto-update.

## Companion download

Web CTA points at:

`https://github.com/Jacob-Rollin/vexis/releases/download/v0.2.6/Vexis-0.2.6-win-x64.exe`
