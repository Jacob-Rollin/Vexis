# Cutting GitHub Release `v0.2.41`

Desktop version is `0.2.41` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.41:** Ship Jacob’s #186 dogfood batch — Store Game Details, glass, RA Enable, OSK, Close RA kill, Home titles, Friends hub, Guide side-blade.

## What’s in 0.2.41

1. **Store Game Details** — Dedicated Store detail screen with install path + catalog metadata.
2. **Glass UI polish** — Smoked-glass panels / overlays consistent with the BPM shell.
3. **Store scroll** — Store scrollport keeps the header reachable (Library-style).
4. **Guide fullscreen flash** — Soft shell reclaim without AOT thrash / FS flash.
5. **OSK physical + Symbols** — Physical keyboard types into the OSK field; Symbols pages.
6. **RA Enable** — In-game Enable stores the token and clears Needs password.
7. **Close hard-kills RetroArch** — Close Game force-kills the RA tree; clears Now Playing + tip.
8. **Home titles** — One-line titles, Jump Back In meta, row headers.
9. **Friends hub** — Friends / Parties / Notifications tabs, chat bubbles, quick replies, Start Party.
10. **Guide Overlay side-blade** — Left smoked-glass blade over a dimmed game; Pause thumb + title + console; tall rows + Friends online pill; Friends avatars/status; indigo/slate DM bubbles; 2×2 quick replies; Type Custom Message [X]→OSK; consistent footer prompts.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.41-win-x64.exe` | NSIS installer |
| `Vexis-0.2.41-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.41 \
  apps/desktop/release/Vexis-0.2.41-win-x64.exe \
  apps/desktop/release/Vexis-0.2.41-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.41-portable.exe \
  --title "Vexis v0.2.41" \
  --notes-file docs/release-v0.2.41.md
```

Tag **`v0.2.41`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.40:** launch → Update toast (or System → About → Check for updates) → install 0.2.41.
2. Prefer NSIS over portable.
3. Store → open a title → Game Details; Home titles / Jump Back In; Friends hub tabs.
4. In-game Guide → left blade; Friends → chat; Type Custom Message → OSK.
5. Close Game should hard-kill RetroArch and clear Now Playing.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.41/Vexis-0.2.41-win-x64.exe`
