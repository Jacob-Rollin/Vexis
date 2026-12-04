# Cutting GitHub Release `v0.2.62`

Desktop version is `0.2.62` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.62:** Polish merge (#252) — CF Workers `/api/ra-progress` Free-tier storm harden, update-dialog pad, pinned medal cycle, medals focus re-harvest, Library Add Games console-folder scope.

## What’s in 0.2.62

1. **CF Workers ra-progress harden** — stop MedalRuntime scrape re-render storm (`fresh=1` + no neg cache → ~69k 502s/hr). Worker rate limit + 45s negative cache; client neg cache; stable MedalRuntime refs.
2. **Update-dialog pad** — restore pad focus + A/B on Check for updates / System About.
3. **Pinned medal game cycle** — System OS pin chip focusable; Convex unlocks in pin buckets; retain focus after L/R cycle.
4. **Medals focus** — re-harvest Medals grid focus on every filter tab (Unlocked→Locked/Games/System).
5. **Library Add Games** — scope Add Games scan to the selected console folder (not sibling shelves).
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.62`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.62-win-x64.exe` | NSIS installer |
| `*-0.2.62-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.62 \
  apps/desktop/release/Vexis-0.2.62-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.62-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.62-portable.exe \  # pragma: allowlist secret
  --title "v0.2.62" \
  --notes-file docs/release-v0.2.62.md
```

Tag **`v0.2.62`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.62` win-x64 exe, or update from 0.2.61 via System → About / launch modal.
2. RA-linked session: Home/Library scrape must not hammer Worker; mid-play medal toasts still work.
3. System → Check for updates: pad focus + A confirm / B Later.
4. Library Add Games on an N64 folder — only that console’s ROMs land.
5. Medals Unlocked→Locked tabs: pad harvest lands on locked tiles.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.62/Vexis-0.2.62-win-x64.exe  # pragma: allowlist secret
