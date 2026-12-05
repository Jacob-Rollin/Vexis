# Cutting GitHub Release `v0.2.68`

Desktop version is `0.2.68` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.68:** #265 — web Profile medal game badges (own + friends) plus desktop FriendProfile Convex gates (viewer unlock queries only when Compare arms) and dead `seedCatalog`-on-open cleanup.

## What’s in 0.2.68

1. **Web medal game badges** — own + friend Profile Medals show cover/logo chip + game title (desktop #262 chrome; trophy↔shelf RA join + Worker soft-fill).
2. **FriendProfile Convex gates** — viewer `medals.listMine` + `listMyTrophies` stay skipped until Compare opens (sticky for the visit).
3. **Catalog seed cleanup** — drop dead auto-`seedCatalog` on Profile/Account/FriendProfile open (`listCatalog` already unions system seed; keep explicit seed on RA link).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.68`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.68-win-x64.exe` | NSIS installer |
| `*-0.2.68-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.68 \
  apps/desktop/release/Vexis-0.2.68-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.68-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.68-portable.exe \  # pragma: allowlist secret
  --title "v0.2.68" \
  --notes-file docs/release-v0.2.68.md
```

Tag **`v0.2.68`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.68` win-x64 exe, or update from 0.2.67 via System → About / launch modal.
2. Desktop friend Profile: unlock viewer medals queries only after Compare; Compare head-to-head still fills.
3. Web Profile Medals (own + friend): game-scoped rows show cover chip + game title.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.68/Vexis-0.2.68-win-x64.exe  # pragma: allowlist secret
