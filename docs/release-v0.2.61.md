# Cutting GitHub Release `v0.2.61`

Desktop version is `0.2.61` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.61:** Dogfood polish merge (#250) — avatar picker / Convex profile, medals, shell-wide black freeze, nested ROM folders, Task Manager titles, OSK polish.

## What’s in 0.2.61

1. **Avatar picker + Friend Profile** — pool Save via Convex `profiles.updateMine`; friend avatars/medals from Convex; favorite console in Edit Profile.
2. **Medals / VX Sync** — UNLOCKED/LOCKED filters, game medals progress heal, pinned 3/3 focus + game cycle, stop ambient unlocks stomping VX/Sync.
3. **Shell-wide black freeze** — Store/Home/Library/Details/Profile cheap washes; no dual-decode hero thrash; harvest quiet window.
4. **Nested console ROM folders** — Add Games / Refresh scans parent + nested shelves (`Roms/N64`).
5. **Windows Task Manager titles** — GPU / Renderer / Utility helper names (Windows-only).
6. **OSK / Home hero title** — balanced OSK rails; full Home hero title on one line.
7. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.61`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.61-win-x64.exe` | NSIS installer |
| `*-0.2.61-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.61 \
  apps/desktop/release/Vexis-0.2.61-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.61-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.61-portable.exe \  # pragma: allowlist secret
  --title "v0.2.61" \
  --notes-file docs/release-v0.2.61.md
```

Tag **`v0.2.61`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.61` win-x64 exe, or update from 0.2.60 via System → About / launch modal.
2. Profile → Change Avatar: pick tile + A · Save; Friend Profile shows selected avatar.
3. Home pad across Jump Back In — no black freeze; Store/Library Details cycle stays painted.
4. Library Refresh with `Roms/{NES,SNES,N64}` — N64 titles appear.
5. Windows Task Manager: main product name; helpers GPU / Renderer / Utility.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.61/Vexis-0.2.61-win-x64.exe  # pragma: allowlist secret
