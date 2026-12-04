# Cutting GitHub Release `v0.2.50`

Desktop version is `0.2.50` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.50:** Blank-boot / Convex auth fix after 0.2.49 dogfood — Who's Playing → Add new / Sign in no longer paints a blank shell; Options delete for local profiles; brand `%APPDATA%` folder for userData.

## What’s in 0.2.50

1. **Blank Convex auth (#228)** — `ConvexAuthScreen` restyled to AuthScreen panel (fixes blank dark atmosphere on Add new / Sign in).
2. **Appwrite chip prune** — drop legacy Who's Playing tiles; tag Convex `backend`.
3. **Options (X)** — Friends-style delete for local profiles; warm delete signs out Convex.
4. **userData** — force brand `%APPDATA%` folder (leave old `@retro-gaming` behind; wipe OK).
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.50`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.50-win-x64.exe` | NSIS installer |
| `*-0.2.50-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.50 \
  apps/desktop/release/Vexis-0.2.50-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.50-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.50-portable.exe \  # pragma: allowlist secret
  --title "v0.2.50" \
  --notes-file docs/release-v0.2.50.md
```

Tag **`v0.2.50`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood (retry Convex sign-in)

1. Prefer NSIS: install the `0.2.50` win-x64 exe, or launch existing NSIS install and take the Update toast to 0.2.50.
2. Optional clean start: delete `%APPDATA%\@retro-gaming` (and/or the brand `%APPDATA%` folder if present), then sign in / create a **fresh Convex** username.
3. Confirm Who's Playing → **Add new** shows the create form (not blank).
4. Smoke Store / Home / Library.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.50/Vexis-0.2.50-win-x64.exe  # pragma: allowlist secret
