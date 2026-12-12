# Cutting GitHub Release `v0.2.97`

Desktop version is `0.2.97` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.97:** #334 Home/Library/Details ambient — tiny (~56px) local cover bitmap stretched as soft wash + charcoal scrim (option 2). Faces unreadable; soft color visible vs 0.2.96 flat charcoal. Freeze-safe: no `filter:blur`, `backdrop-filter`, or dual full-res blur decode. Keeps v0.2.60 Home box geometry + left fade + #309 dual-mon / F11 / blur / zero-Z focused Menu.

## What’s in 0.2.97

1. **Home ambient** — cached micro-cover wash under charcoal scrim (photo **0.85**).
2. **Library / Details** — matching micro-cover wash heroes.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.97`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.97-win-x64.exe` | NSIS installer |
| `*-0.2.97-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.97 \
  apps/desktop/release/*-0.2.97-win-x64.exe \
  apps/desktop/release/*-0.2.97-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.97-portable.exe \
  --title "v0.2.97" \
  --notes-file docs/release-v0.2.97.md
```

Tag **`v0.2.97`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.97** (NSIS or in-app update from ≤0.2.96).
2. Home — focus Jump Back In with local cover: soft color wash (not sharp plate, not flat charcoal); title + Resume legible; faces unreadable.
3. Library / Details ambient match.
4. No freeze on pad focus / Back cycles.
5. Guide/FS / dual-mon — no regression vs 0.2.96 / #309.

Companion download (NSIS): see GitHub Release `v0.2.97` assets (`*-win-x64.exe`).
