# Cutting GitHub Release `v0.2.109`

Desktop version is `0.2.109` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.109:** PR #358 — Host Co-Op no longer passes invalid RetroArch `--password=` argv (password stays in appendconfig only). PR #359 — Library Refresh sync-heals soft-rejected KI (and similar) Named_Titles banner disks so SGDB heroes can land.

## What’s in 0.2.109

1. **Host Co-Op RA password (#358)** — Drop `--password=` from netplay argv; RA has no CLI password flag and exited 1 with it present.
2. **KI Refresh disk heal (#359)** — Wipe unworthy banner disks on scan; Refresh awaits enrich for banner-needy rows when SGDB remote exists but local `*-art://` is still tiny Named_Titles.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.109`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.109-win-x64.exe` | NSIS installer |
| `*-0.2.109-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.109 \
  apps/desktop/release/*-0.2.109-win-x64.exe \
  apps/desktop/release/*-0.2.109-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.109-portable.exe \
  --title "v0.2.109" \
  --notes-file docs/release-v0.2.109.md
```

Tag **`v0.2.109`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.109** (NSIS or in-app update from ≤0.2.108). Prefs / dogfood floor: clients below **0.2.109** are force-updated.
2. Host Co-Op: two friends, allowlisted ROM → Host → Invite → Accept → RA stays up (no immediate exit 1) → relay → Close clears lobby.
3. KI: Library → Refresh → Home SGDB hero when prior local was soft-rejected Named_Titles; Details banner present.
4. Website companion — hard-refresh after Workers deploy.

Companion download (NSIS): see GitHub Release `v0.2.109` assets (`*-win-x64.exe`).
