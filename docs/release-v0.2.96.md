# Cutting GitHub Release `v0.2.96`

Desktop version is `0.2.96` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.96:** #332 Home/Library/Details ambient — strong black/charcoal opacity overlay (scrim floor **~0.90**) so focus heroes are a faint wash only. Dropped scale/mask soft-crop tricks; kept v0.2.60 box geometry + left fade. Freeze-safe: no `filter:blur`, `backdrop-filter`, or dual blurred decode. Keeps #330/#331 wash floor + #309 dual-mon / F11 / blur / zero-Z focused Menu.

## What’s in 0.2.96

1. **Home ambient** — photo under high-opacity charcoal scrim (floor ~0.90); no scale wash tricks.
2. **Library / Details** — matching strong overlay on photographic heroes.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.96`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.96-win-x64.exe` | NSIS installer |
| `*-0.2.96-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.96 \
  apps/desktop/release/*-0.2.96-win-x64.exe \
  apps/desktop/release/*-0.2.96-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.96-portable.exe \
  --title "v0.2.96" \
  --notes-file docs/release-v0.2.96.md
```

Tag **`v0.2.96`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.96** (NSIS or in-app update from ≤0.2.95).
2. Home — focus Jump Back In with local banner: dark wash only (obvious vs 0.2.95); title + Resume stay legible.
3. Library / Details ambient match (not sharp cover plate).
4. No freeze on pad focus / Back cycles.
5. Guide/FS / dual-mon — no regression vs 0.2.95 / #309.

Companion download (NSIS): see GitHub Release `v0.2.96` assets (`*-win-x64.exe`).
