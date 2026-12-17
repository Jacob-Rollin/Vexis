# Cutting GitHub Release `v0.2.128`

Desktop version is `0.2.128` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.128:** Batch #402 — overlay dual-mon Win11 Start leak + chat composer cleanup + Guide blade blink while navigating.

## What’s in 0.2.128

1. **Start leak** — skip Electron `show()` on an already-visible Guide overlay; quiet FG reassert + Start dismiss after Save/Load/Close game.
2. **Chat composer** — remove large Quick Chat button (keep Y radial); Type Custom → always-on text input (X/A OSK path unchanged).
3. **Overlay blink** — same show/bounds flap fix + blade enter animation never starts at opacity 0.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.128`. Soft-reject Named_Titles stays.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.128-win-x64.exe` | NSIS installer |
| `*-0.2.128-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.128 \
  apps/desktop/release/*-0.2.128-win-x64.exe \
  apps/desktop/release/*-0.2.128-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.128-portable.exe \
  --title "v0.2.128" \
  --notes-file docs/release-v0.2.128.md
```

## Dogfood

1. Update to **0.2.128** (in-app or NSIS). Floor force-updates clients below 0.2.128.
2. Dual-mon: Play → Guide → Friends D-pad (no blink); Save / Friends / Close game must not open Start on mon2.
3. Friends → Chat: no Quick Chat button; text field; Y radial still works.
