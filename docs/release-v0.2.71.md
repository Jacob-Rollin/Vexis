# Cutting GitHub Release `v0.2.71`

Desktop version is `0.2.71` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.71:** #271 — RA Link Enable in-game restored; **Linked** means local RetroArch cheevos hardwire is ready (not cloud username-only). Fixes stale RA.org last-played when dogfood Play had no token.

## What’s in 0.2.71

1. **Enable in-game restored** — cloud username without local token shows password + Enable in the same RA Link popup (no Unlink hybrid).
2. **Linked = ready** — Settings / status copy reserve “Linked” for hardcore-ready; cloud-only is “Not ready” until password once.
3. **Hardwire unchanged** — each Play still injects `cheevos_*` via session `--appendconfig` when the local token exists.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.71`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.71-win-x64.exe` | NSIS installer |
| `*-0.2.71-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.71 \
  apps/desktop/release/Vexis-0.2.71-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.71-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.71-portable.exe \  # pragma: allowlist secret
  --title "v0.2.71" \
  --notes-file docs/release-v0.2.71.md
```

Tag **`v0.2.71`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.71` win-x64 exe, or update from 0.2.70 via System → About / launch modal.
2. Profile → RA Link: if Not ready, enter RA password once → Linked · Ready.
3. Play a RA-supported game → retroachievements.org last played updates to today.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.71/Vexis-0.2.71-win-x64.exe  # pragma: allowlist secret
