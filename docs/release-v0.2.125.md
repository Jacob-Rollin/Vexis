# Cutting GitHub Release `v0.2.125`

Desktop version is `0.2.125` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.125:** Batch #396 — Friends chat full height + large-library Not Responding / scale polish (card windowing, coalesced library disk, pause micro-cover off-tab, Home paneActive + adaptive boot scrape, plus prior cache/scrape/IPC harden).

## What’s in 0.2.125

1. **Friends chat full height** — keep-alive pane flex/grid fill so chat stretches on Notifications / Parties.
2. **Library card windowing** — mount visible+overscan only with spacers; pad leave-off expand.
3. **Coalesced library disk** — compact JSON + debounce `saveLibrary` / `patchGameMeta`; flush on quit.
4. **Micro-cover pause** — idle JPEG drain stops when Home/Library off-tab.
5. **Home paneActive + adaptive boot scrape** — wash/heal gated; huge shelves enqueue less.
6. **Earlier large-library harden** — no render-path cover writes; prefer local art; O(1) art probe; peekLibrary; async ROM hash; worker-metadata coalesce; https-only → cold.
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.125`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.125-win-x64.exe` | NSIS installer |
| `*-0.2.125-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.125 \
  apps/desktop/release/*-0.2.125-win-x64.exe \
  apps/desktop/release/*-0.2.125-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.125-portable.exe \
  --title "v0.2.125" \
  --notes-file docs/release-v0.2.125.md
```

Tag **`v0.2.125`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.125** (NSIS or in-app update from ≤0.2.124). Prefs / dogfood floor: clients below **0.2.125** are force-updated.
2. Partner large library: cold boot → shell without NR; LB/RB; Library scroll; leave Library.
3. Jacob ~8 titles: pad / leave-off / covers unchanged.
4. Friends Notifications / Parties: chat fills to footer.

Companion download (NSIS): see GitHub Release `v0.2.125` assets (`*-win-x64.exe`).
