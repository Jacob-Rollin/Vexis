# Cutting GitHub Release `v0.2.14`

Desktop version is `0.2.14` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.14:** Ship friend-request Accept ACL (#80) and app-wide controller focus (#81) so NSIS installs on `v0.2.13` get a real newer feed.

## What’s in 0.2.14

1. **#80 — Friend Accept ACL** — dual-party Appwrite document permissions on friendships (and related social docs) so recipients can read/update pending requests; heal path for legacy creator-only ACLs; desktop Incoming **Deny** label
2. **#81 — App-wide D-pad focus** — nearest-band spatial snap + global `tabIndex` harvest; Library **Refresh games** / **Invite friends** reachable; Chat / Auth / Home / System / Guide / overlays registered
3. Everything already on `main` from #79 / `v0.2.13` (Guide overlay, OSK, Library Refresh)

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.14-win-x64.exe` | NSIS installer |
| `Vexis-0.2.14-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.14 \
  apps/desktop/release/Vexis-0.2.14-win-x64.exe \
  apps/desktop/release/Vexis-0.2.14-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.14-portable.exe \
  --title "Vexis v0.2.14" \
  --notes-file docs/release-v0.2.14.md
```

Tag **`v0.2.14`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.13 (or earlier):** launch → Update toast (or System → About → Check for updates) → install 0.2.14.
2. Prefer NSIS over portable.
3. System → About should show installed `0.2.14` after updating.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.14/Vexis-0.2.14-win-x64.exe`
