# Cutting GitHub Release `v0.2.51`

Desktop version is `0.2.51` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.51:** Convex Sign in hang fix after 0.2.50 dogfood — username/password no longer sticks on **Working…**; Who's Playing **Add New** opens Sign in + pad OSK.

## What’s in 0.2.51

1. **Sign in hang (#230)** — credential mutation over HTTP, wait for auth ready, then bootstrap (fixes paused-websocket Working… stall).
2. **Add New → Sign in** — Who's Playing tile opens Sign in tab by default; copy **Add New** / **Sign in**.
3. **Pad OSK** — A on auth text fields opens the shared on-screen keyboard.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.51`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.51-win-x64.exe` | NSIS installer |
| `*-0.2.51-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.51 \
  apps/desktop/release/Vexis-0.2.51-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.51-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.51-portable.exe \  # pragma: allowlist secret
  --title "v0.2.51" \
  --notes-file docs/release-v0.2.51.md
```

Tag **`v0.2.51`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood (retry Convex sign-in)

1. Prefer NSIS: install the `0.2.51` win-x64 exe, or launch existing NSIS install and take the Update toast to 0.2.51.
2. Who's Playing → **Add New** → Sign in with username/password — should leave Working… and enter console (or show a clear error).
3. Smoke Store / Home / Library.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.51/Vexis-0.2.51-win-x64.exe  # pragma: allowlist secret
