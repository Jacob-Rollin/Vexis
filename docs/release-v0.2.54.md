# Cutting GitHub Release `v0.2.54`

Desktop version is `0.2.54` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.54:** Dogfood polish + Library Refresh empty-wipe guard after v0.2.53 (merge of #236).

## What’s in 0.2.54

1. **Update dialog / pad polish (#236)** — centered modal pad-locked to Update / Install / Later / Dismiss; Edit Profile pad scroll; OSK caret/layout; ambient gain 1.2; Home Play hover; Link RA compact status; Settings pad trap; Store Guide cart; Medals Unlocked default + LT/RT.
2. **Library Refresh wipe guard (#236)** — empty/failed scan never wipes shelf (last-good + bak, skip empty merge, heal folders, renderer keeps prior games, re-persist).
3. **Play self-heal (#236)** — `resolveLibraryGameOrHeal` (re-add by path / rescan); basename + loose title + `\\?\` path match.
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.54`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.54-win-x64.exe` | NSIS installer |
| `*-0.2.54-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.54 \
  apps/desktop/release/Vexis-0.2.54-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.54-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.54-portable.exe \  # pragma: allowlist secret
  --title "v0.2.54" \
  --notes-file docs/release-v0.2.54.md
```

Tag **`v0.2.54`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood (polish + Refresh guard)

1. Prefer NSIS: install the `0.2.54` win-x64 exe, or launch existing NSIS install and take the Update toast to 0.2.54.
2. Update toast: A/Select does not dismiss; Update / Later only.
3. Library Refresh with offline/empty scan does **not** wipe Home/Library; Play still launches after Refresh.
4. Profile medals default Unlocked; RA linked shows compact status + Manage/Unlink.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.54/Vexis-0.2.54-win-x64.exe  # pragma: allowlist secret
