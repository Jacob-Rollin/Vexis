# Cutting GitHub Release `v0.2.95`

Desktop version is `0.2.95` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.95:** #330 Home/Library/Details ambient wash — focused Jump Back In hero backdrop is charcoal color/shape ambiance only (opacity **0.16**, charcoal scrim floor **~0.64**, static scale **1.12** + edge mask). Freeze-safe: no `filter:blur`, `backdrop-filter`, or dual blurred decode. Keeps #328/#309 Attract/Store/letterbox + dual-mon / F11 / blur / zero-Z focused Menu.

## What’s in 0.2.95

1. **Home ambient** — photo banner opacity 0.16 + stronger black/charcoal scrim + soft scale/mask so faces/logos are wash, not sharp cover art.
2. **Library / Details** — same ambient opacity/scrim pattern for shared photographic heroes.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.95`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.95-win-x64.exe` | NSIS installer |
| `*-0.2.95-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.95 \
  apps/desktop/release/*-0.2.95-win-x64.exe \
  apps/desktop/release/*-0.2.95-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.95-portable.exe \
  --title "v0.2.95" \
  --notes-file docs/release-v0.2.95.md
```

Tag **`v0.2.95`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.95** (NSIS or in-app update from ≤0.2.94).
2. Home — focus Jump Back In with local banner: ambiance wash only; title + Resume stay legible.
3. Library / Details ambient match (not sharp cover plate).
4. No freeze on pad focus / Back cycles.
5. Guide/FS / dual-mon — no regression vs 0.2.94 / #309.

Companion download (NSIS): see GitHub Release `v0.2.95` assets (`*-win-x64.exe`).
