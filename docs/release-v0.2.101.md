# Cutting GitHub Release `v0.2.101`

Desktop version is `0.2.101` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

<!-- pragma: allowlist secret -->
**Why 0.2.101:** PR #341 — Edit Profile Sync frame color + Medal frame effect now persist after refresh (packed chrome + Convex deploy). Client-side Convex Free-tier dedupe for `getMyProfile` / medals catalog+mine (web layout + desktop shell) without changing live DM/bell/Away feel.

## What’s in 0.2.101

1. **Avatar chrome persist** — packed `indigo(+fx)` survives Save → refresh on desktop + web; web no longer overlays local frame over a null server write.
2. **Convex subscription share** — one layout/shell `getMyProfile` + medals catalog/mine/trophies; web chrome ignores heartbeat-only bumps.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.101`.
4. **Convex** — packed `avatarFrames` already deployed to `uncommon-fly-691` before/with #341.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.101-win-x64.exe` | NSIS installer |
| `*-0.2.101-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.101 \
  apps/desktop/release/*-0.2.101-win-x64.exe \
  apps/desktop/release/*-0.2.101-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.101-portable.exe \
  --title "v0.2.101" \
  --notes-file docs/release-v0.2.101.md
```

Tag **`v0.2.101`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.101** (NSIS or in-app update from ≤0.2.100). Prefs / dogfood floor: clients below **0.2.101** are force-updated.
2. Edit Profile → pick frame color + effect → Save → refresh / reopen Profile — chrome stays equipped.
3. Website companion — hard-refresh after Workers deploy; same frame persist + hub profile share.

Companion download (NSIS): see GitHub Release `v0.2.101` assets (`*-win-x64.exe`).
