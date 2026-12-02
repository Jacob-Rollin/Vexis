# Cutting GitHub Release `v0.2.34`

Desktop version is `0.2.34` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.34:** Ship Jacob’s post-0.2.33 retest fixes from PR **#155** (Library focus rings, Friends Quick Chat toggle, Steam Guide flash, Guide Save slots).

## What’s in 0.2.34

1. **Library focus rings** — card-cell padding + outline so first/last row and column rings stay fully visible
2. **Friends Quick Chat** — press/toggle open (Y or Select); Select again or B closes; A sends (no hold-release flash-close)
3. **Steam Guide flash** — suppress before pause/show; denser dismiss burst; no-activate minimize; hide BPM; overlay stealer watchdog
4. **Guide Save** — longer `SAVE_STATE_SLOT` wait; disk poll + late retry; slot-homing `SAVE_STATE` fallback; one-level subdir probe; flat session sort; slots 0–2. Load unchanged

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.34-win-x64.exe` | NSIS installer |
| `Vexis-0.2.34-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.34 \
  apps/desktop/release/Vexis-0.2.34-win-x64.exe \
  apps/desktop/release/Vexis-0.2.34-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.34-portable.exe \
  --title "Vexis v0.2.34" \
  --notes-file docs/release-v0.2.34.md
```

Tag **`v0.2.34`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.33:** launch → Update toast (or System → About → Check for updates) → install 0.2.34.
2. Prefer NSIS over portable.
3. Library — first/last row **and** column focus rings fully visible.
4. Friends chat — Y/Select opens Quick Chat; release does **not** close; Select/B closes; A sends.
5. Guide in-game with Steam running — no (or minimal) Steam flash; overlay stays.
6. Guide Save slots 1–3 — save sticks + timestamp; Load still works (**re-launch ROM** once so session cfg applies).

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.34/Vexis-0.2.34-win-x64.exe`
