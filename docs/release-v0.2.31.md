# Cutting GitHub Release `v0.2.31`

Desktop version is `0.2.31` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.31:** Ship the combined desktop polish batch (#140–#144) so installs on `v0.2.30` pick up Guide/Friends/Details console UX fixes.

## What’s in 0.2.31

1. **#140 — Update dialog pad focus** — Who’s Playing / Auth / Friend Options stop moving under the update toast; focus restores after Later / dismiss
2. **#141 — Friends chrome + RA link** — LB/RB rings unclipped; chat scrolls to latest with sparse stamps; Profile RA link survives medal award
3. **#142 — Guide Menu, not System** — Guide reclaim opens left Menu only; Y → Menu again; Host Co-Op footer removed; in-game Guide keeps Steam/BPM + RA Quick Menu out of Resume
4. **#143 — Console UI cleanup** — Friends underline/chat bubbles; Profile 2-col hub; Home/Library contain-over-blur covers; seamless Continue hero; hero meta uses game RA progress (never OS `12/25`)
5. **#144 — Game Details hub** — no empty Overview; `{System} • Ready to Launch`; screenshot lightbox; Medals progress / Link RA CTA

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.31-win-x64.exe` | NSIS installer |
| `Vexis-0.2.31-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.31 \
  apps/desktop/release/Vexis-0.2.31-win-x64.exe \
  apps/desktop/release/Vexis-0.2.31-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.31-portable.exe \
  --title "Vexis v0.2.31" \
  --notes-file docs/release-v0.2.31.md
```

Tag **`v0.2.31`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.30 (or earlier):** launch → Update toast (or System → About → Check for updates) → install 0.2.31.
2. Prefer NSIS over portable.
3. Who’s Playing + update toast: pad only moves Update / Later.
4. Guide → left Menu only (no System modal); in-game Guide → Resume returns to game.
5. Friends chat stamps sparse; Profile RA stays Linked; Game Details hub layout.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.31/Vexis-0.2.31-win-x64.exe`
