# Cutting GitHub Release `v0.2.122`

Desktop version is `0.2.122` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.122:** Batch #390 — library scroll / multi-file polish (pad-safe cover window, cue+bin/Track collapse, multi-disc one-tile + disc picker, scrape keepers-only). Follow-up to 0.2.121 Phase A NR polish.

## What’s in 0.2.122

1. **Pad-safe cover window** — `libraryGridWindow` + `coversEnabled` so only nearby tiles decode covers (Library / Home / Console shells).
2. **Multi-file collapse** — cue+bin and Track packs soft-hide to one tile; cue-less tracks collapse; scrape keepers-only.
3. **Multi-disc one-tile + picker** — Disc1 tile in Library; `DiscSelectModal` on Play.
4. **Play confidence** — honest residuals for cue / Track→cue / cue-less / m3u / CHD paths.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.122`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.122-win-x64.exe` | NSIS installer |
| `*-0.2.122-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.122 \
  apps/desktop/release/*-0.2.122-win-x64.exe \
  apps/desktop/release/*-0.2.122-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.122-portable.exe \
  --title "v0.2.122" \
  --notes-file docs/release-v0.2.122.md
```

Tag **`v0.2.122`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.122** (NSIS or in-app update from ≤0.2.121). Prefs / dogfood floor: clients below **0.2.122** are force-updated.
2. Library with multi-bin / cue+Track / multi-disc sets: one tile each; Play opens disc picker when needed.
3. Scroll dense Library: covers decode in the pad-safe window without Not Responding.
4. Scrape after Refresh: only keeper ids enqueue.

Companion download (NSIS): see GitHub Release `v0.2.122` assets (`*-win-x64.exe`).
