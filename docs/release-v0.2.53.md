# Cutting GitHub Release `v0.2.53`

Desktop version is `0.2.53` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.53:** First-run setup polish + Library Play / covers / Refresh dogfood fixes after v0.2.52 (merge of #234).

## What’s in 0.2.53

1. **First-run setup (#234)** — drop On This Day; avatar focus ring + auto-advance; RetroArch autodetection; ControllerTester; clear sticky library notices.
2. **Library Play / covers / Refresh (#234)** — resolve games by id → path → hashes; hash-free Refresh; auto-scan on ROM folders / setup complete / boot; keep tiles visible while refreshing.
3. **Friends / OSK** — Convex Friends cutover + OSK layering polish from the same PR.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.53`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.53-win-x64.exe` | NSIS installer |
| `*-0.2.53-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.53 \
  apps/desktop/release/Vexis-0.2.53-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.53-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.53-portable.exe \  # pragma: allowlist secret
  --title "v0.2.53" \
  --notes-file docs/release-v0.2.53.md
```

Tag **`v0.2.53`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood (first-run + Library)

1. Prefer NSIS: install the `0.2.53` win-x64 exe, or launch existing NSIS install and take the Update toast to 0.2.53.
2. Fresh/first-run: no On This Day; avatar ring + auto-advance; RetroArch detect; pad ControllerTester.
3. Add ROM folder → tiles appear without manual Refresh; Play launches; covers/DETAILS fill via Worker scrape.
4. Library Refresh returns quickly with tiles still visible.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.53/Vexis-0.2.53-win-x64.exe  # pragma: allowlist secret
