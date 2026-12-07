# Cutting GitHub Release `v0.2.72`

Desktop version is `0.2.72` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.72:** Local console chrome (#273), medals sync free-tier (#272), Convex second-pass + catalogCache TTL (#274).

## What’s in 0.2.72

1. **Local console chrome (#273)** — display presets, play stats, save thumbs, overlay polish.
2. **Medals free-tier (#272)** — event-driven RA idle harvest (no 15m library poll; keep mid-play ~45s), Convex `importRaHardcoreBatch` noop when nothing new, Worker static catalog Cache-Control 24h.
3. **Convex second-pass (#274)** — skip heartbeat after online `setStatus`, skip Game Details import when unlocks already local, defer alreadyHad skips catalog reads.
4. **S1 catalogCache** — client medals catalog TTL aligned to durable ~365d.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.72`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.72-win-x64.exe` | NSIS installer |  # pragma: allowlist secret
| `*-0.2.72-portable.exe` | Sideload |  # pragma: allowlist secret
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.72 \
  apps/desktop/release/Vexis-0.2.72-win-x64.exe  # pragma: allowlist secret \
  apps/desktop/release/Vexis-0.2.72-win-x64.exe.blockmap  # pragma: allowlist secret \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.72-portable.exe  # pragma: allowlist secret \
  --title "v0.2.72" \
  --notes-file docs/release-v0.2.72.md
```

Tag **`v0.2.72`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.72` win-x64 exe, or update from 0.2.71 via System → About / launch modal.  # pragma: allowlist secret
2. Mid-play medals still toast ~45s; idle library no longer polls every 15m.
3. Display presets / play stats from #273 still work.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.72/Vexis-0.2.72-win-x64.exe  # pragma: allowlist secret
