# Cutting GitHub Release `v0.2.94`

Desktop version is `0.2.94` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.94:** #328 dogfood polish — Idle Attract floats use `displayCoverUrl` (scrape/local library art, not only Change Cover); Store A/Select → Details and X → Install/Play with footer prompts; Store catalog CSP allowlist for author art hosts + µCity wrong Unity of Command SGDB fix; freeze-safe scaled letterbox cover fill (no `filter:blur`). Keeps #327/#309 dual-mon / F11 / blur / zero-Z focused Menu.

## What’s in 0.2.94

1. **Attract Mode** — floating covers from Jump Back In / Library via `displayCoverUrl`.
2. **Store pad** — A/Select opens Details; X quick Install/Play; footer matches.
3. **Store covers** — Shiru / Pin Eight / Adjustris author hosts paint; µCity official screenshot (not Unity of Command).
4. **Letterbox fill** — scaled same-URL cover fill + soft scrim under contain art (Home/Library/Details/Store/Profile); no blur dual-decode.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.94`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.94-win-x64.exe` | NSIS installer |
| `*-0.2.94-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.94 \
  apps/desktop/release/*-0.2.94-win-x64.exe \
  apps/desktop/release/*-0.2.94-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.94-portable.exe \
  --title "v0.2.94" \
  --notes-file docs/release-v0.2.94.md
```

Tag **`v0.2.94`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.94** (NSIS or in-app update from ≤0.2.93).
2. Idle Attract — many library floats (not only custom covers).
3. Store — A Details; X Install/Play; missing cards paint; µCity is city art.
4. Home/Library wide covers — faded zoomed fill (not solid tint bars); no freeze.
5. Guide/FS / dual-mon — no regression vs 0.2.93 / #309.

Companion download (NSIS): see GitHub Release `v0.2.94` assets (`*-win-x64.exe`).
