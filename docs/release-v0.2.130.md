# Cutting GitHub Release `v0.2.130`

Desktop version is `0.2.130` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.130:** Batch #406 — first Guide open after Play must show the blade **and** accept pad input without a click; stop multi-flash on open.

## What’s in 0.2.130

1. **First-open visibility** — one strong FG (`moveTop` / BringWindowToTop) so Guide is not stuck behind RetroArch.
2. **Pad focus** — quiet FG still calls `win.focus()` + `webContents.focus()` + focus-capture; renderer `window.focus()` so Chromium Gamepad works without clicking the overlay.
3. **Flash** — no repeated strong FG on every burst tick; post-show stealer dismiss without SetForeground; blade enter CSS animation removed.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.130`. Soft-reject Named_Titles stays.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.130-win-x64.exe` | NSIS installer |
| `*-0.2.130-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.130 \
  apps/desktop/release/*-0.2.130-win-x64.exe \
  apps/desktop/release/*-0.2.130-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.130-portable.exe \
  --title "v0.2.130" \
  --notes-file docs/release-v0.2.130.md
```

## Dogfood

1. Update to **0.2.130** (in-app or NSIS). Floor force-updates clients below 0.2.130.
2. Play → first Guide: pause + visible blade + D-pad works (no click).
3. Close → Guide again: solid, no multi-flash.
