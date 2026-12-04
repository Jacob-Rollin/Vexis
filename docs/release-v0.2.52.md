# Cutting GitHub Release `v0.2.52`

Desktop version is `0.2.52` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.52:** Packaged Electron Sign in showed **Failed to fetch** on v0.2.51 because CSP `connect-src` blocked Convex HTTP/WS. This cut ships the CSP allowlist + connectivity audit so dogfood Sign in reaches Convex.

## What’s in 0.2.52

1. **CSP connect-src (#232)** — allow `https://*.convex.cloud`, `wss://*.convex.cloud`, `https://*.convex.site`, `https://*.workers.dev` in packaged `index.html` / `overlay.html`.
2. **Vite bake** — production `VITE_CONVEX_URL` / `VITE_DATA_BACKEND` defined for release builds.
3. **Auth copy** — remove “Username + password · Convex” jargon; map network errors to console language.
4. **Who's Playing System** — Guide / Y → Quit app.
5. **Web polish (same PR)** — Multiplayer signed-in only; landing Medals contrast/CTAs + Library mock; Medals hub RA badge icons via trophies.
6. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.52`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.52-win-x64.exe` | NSIS installer |
| `*-0.2.52-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.52 \
  apps/desktop/release/Vexis-0.2.52-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.52-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.52-portable.exe \  # pragma: allowlist secret
  --title "v0.2.52" \
  --notes-file docs/release-v0.2.52.md
```

Tag **`v0.2.52`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood (retry Convex sign-in)

1. Prefer NSIS: install the `0.2.52` win-x64 exe, or launch existing NSIS install and take the Update toast to 0.2.52.
2. Who's Playing → **Add New** / Sign in with username/password — Continue should authenticate (no Failed to fetch).
3. Smoke Store / Home / Library / Medals after sign-in.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.52/Vexis-0.2.52-win-x64.exe  # pragma: allowlist secret
