# Cutting GitHub Release `v0.2.9`

Desktop version is `0.2.9` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.9:** System → About (version + Check for updates), Who's Playing focus glow clip fix, prompt-bar brand mark, and a real newer feed after `v0.2.8` so NSIS installs can update in-app. Stacks post-#53 main (Guide / Settings / Xbox shell).

## What’s in 0.2.9

1. **About** — System Power → About shows `app.getVersion()`, update status, Check for updates
2. **Who's Playing** — extra row padding so the purple focus ring/glow is fully visible
3. **Brand chrome** — remove redundant top-left mark button; non-interactive mark centered in the bottom prompt bar
4. **Auto-update** — feed repo casing `Jacob-Rollin/Vexis`; emit `updater:not-available`; packaged-only check messaging
5. Everything merged on `main` after `v0.2.8` (PR #53 combined Guide/Settings/Xbox shell)

## Diagnosis (Jacob “auto-update still broken”)

| Check | Result |
|-------|--------|
| Latest published before this cut | `v0.2.8` with valid `latest.yml` + NSIS + blockmap |
| Desktop `package.json` on main | Was already `0.2.8` — **no newer feed to fetch** after installing 0.2.8 |
| Quiet `update-not-available` | No UI — felt “broken” when already current |
| Portable | Does not follow the NSIS update path |

**Fix:** ship `0.2.9` + surface About / not-available status.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.9-win-x64.exe` | NSIS installer |
| `Vexis-0.2.9-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.9 \
  apps/desktop/release/Vexis-0.2.9-win-x64.exe \
  apps/desktop/release/Vexis-0.2.9-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.9-portable.exe \
  --title "Vexis v0.2.9" \
  --notes-file docs/release-v0.2.9.md
```

Tag **`v0.2.9`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.8:** launch → Update toast (or System → About → Check for updates) → install 0.2.9.
2. Prefer NSIS over portable.
3. System → About should show installed `0.2.9` and “latest release” after updating.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.9/Vexis-0.2.9-win-x64.exe`
