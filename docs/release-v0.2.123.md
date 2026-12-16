# Cutting GitHub Release `v0.2.123`

Desktop version is `0.2.123` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.123:** Batch #392 — Who's Playing hung-renderer recover (windowed unresponsive no longer skipped; crash-then-reload; static picker atmosphere; deferred claimFocus / bootstrap). Follow-up to 0.2.122 dogfood permanent busy cursor.

## What’s in 0.2.123

1. **Hung-renderer recover when windowed** — `unresponsive` / `restore` always recover; FS GPU blink gated so F11 leave sticks.
2. **Crash-then-reload** — `forcefullyCrashRenderer` first (loadFile-alone left permanent busy cursor); 60s hard-reload cap; recover steps in fail.log.
3. **Static Who's Playing / auth atmosphere** — no wash/topo CSS motion on picker.
4. **Deferred claimFocus + idle bootstrap** — double-rAF claim after boot; ConvexSessionBootstrap `onReady` idle-deferred.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.123`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.123-win-x64.exe` | NSIS installer |
| `*-0.2.123-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.123 \
  apps/desktop/release/*-0.2.123-win-x64.exe \
  apps/desktop/release/*-0.2.123-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.123-portable.exe \
  --title "v0.2.123" \
  --notes-file docs/release-v0.2.123.md
```

Tag **`v0.2.123`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.123** (NSIS or in-app update from ≤0.2.122). Prefs / dogfood floor: clients below **0.2.123** are force-updated.
2. Cold boot → Who's Playing (esp. weak iGPU / F11 windowed): busy cursor should recover if a stall still trips.
3. F11 windowed leave still sticks (no FS snap-back from recover blink).
4. After a hang recover, fail.log should show `shell-paint-recover` / `shell-hard-reload` (not only `fail-log ready`).

Companion download (NSIS): see GitHub Release `v0.2.123` assets (`*-win-x64.exe`).
