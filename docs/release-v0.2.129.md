# Cutting GitHub Release `v0.2.129`

Desktop version is `0.2.129` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.129:** Batch #404 — quiet overlay FG reclaim so dual-mon Win11 Start/Search no longer opens on Friends / OSK / Guide; OSK one-Back closes chat; rounded focus rings; first-open blade flash.

## What’s in 0.2.129

1. **Quiet FG** — after Guide is painted, reclaim uses SetForeground only (no AOT / moveTop / BringWindowToTop). Skip same-PID / already-focused blur reclaim.
2. **Stealer dismiss** — when Guide already owns FG, close Start/Search without SetForeground every watchdog tick.
3. **OSK Back** — one Back from OSK closes the chat slide-out.
4. **Focus rings** — rounded on Friends rows + compose input.
5. **First Guide open** — blade enter is transform-only (no opacity flash).
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.129`. Soft-reject Named_Titles stays.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.129-win-x64.exe` | NSIS installer |
| `*-0.2.129-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.129 \
  apps/desktop/release/*-0.2.129-win-x64.exe \
  apps/desktop/release/*-0.2.129-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.129-portable.exe \
  --title "v0.2.129" \
  --notes-file docs/release-v0.2.129.md
```

## Dogfood

1. Update to **0.2.129** (in-app or NSIS). Floor force-updates clients below 0.2.129.
2. Dual-mon: Guide → Friends / chat / OSK must not open Start/Search on mon2.
3. First Guide open after Play: no blade flash; OSK one Back closes chat slide.
