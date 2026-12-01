# Cutting GitHub Release `v0.2.15`

Desktop version is `0.2.15` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.15:** Ship client-valid friendship ACL (#83) so NSIS installs on `v0.2.14` get a real newer feed — friend send/Accept no longer fails with Appwrite Client permission errors.

## What’s in 0.2.15

1. **#83 — Client-valid friendship ACL** — `dualPartyPermissions` grants `users`-scoped read/update/delete (roles the caller may set); app logic still scopes by party ids; `formatSocialError` keeps raw Appwrite permission strings out of UI; heal script remains API-key-via-env only
2. Everything already on `main` from #80–#82 / `v0.2.14` (dual-party Accept ACL + app-wide D-pad focus)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.15-win-x64.exe` | NSIS installer |
| `Vexis-0.2.15-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.15 \
  apps/desktop/release/Vexis-0.2.15-win-x64.exe \
  apps/desktop/release/Vexis-0.2.15-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.15-portable.exe \
  --title "Vexis v0.2.15" \
  --notes-file docs/release-v0.2.15.md
```

Tag **`v0.2.15`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.14 (or earlier):** launch → Update toast (or System → About → Check for updates) → install 0.2.15.
2. Prefer NSIS over portable.
3. System → About should show installed `0.2.15` after updating.
4. Smoke: A sends friend request to B (web + desktop) → B Accept/Deny → no raw permission error strings.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.15/Vexis-0.2.15-win-x64.exe`
