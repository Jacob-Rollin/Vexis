# Cutting GitHub Release `v0.2.33`

Desktop version is `0.2.33` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.33:** Ship Guide overlay race hardening + Save/Load, Library focus-ring insets, Friends/Home/Settings polish, Profile / Friend Profile, and gamepad reconnect LB/RB from PR **#153** so installs on `v0.2.32` pick up the living-room fixes Jacob retested.

## What’s in 0.2.33

1. **Guide overlay races** — Steam flash, pad lag, taskbar flash, sticky pause (live HWND provider, prewarm, serialized pause/resume)
2. **Guide Save/Load** — poll savestate files until size stable so slots fill instead of staying Empty
3. **Library focus rings** — scrollport inset top/bottom **and equal left/right** so first/last column rings stay unclipped
4. **Friends chat** — hold Select/Y Quick Chat; equal Invite / View Profile targets
5. **Home Continue** — near full-bleed RA banner wash
6. **Settings** — left-nav preview on focus; A/X/Right enter pane
7. **Profile + Friend Profile** — equal pills, VX band label, contain-over-blur covers, Friend 2-col hub + “You also own”
8. **Gamepad reconnect** — remount poll + clear stale indices so LB/RB tabs work after idle unplug
9. **Friends Notifications/Groups** — no sticky outline on the top-left profile chip

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.33-win-x64.exe` | NSIS installer |
| `Vexis-0.2.33-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.33 \
  apps/desktop/release/Vexis-0.2.33-win-x64.exe \
  apps/desktop/release/Vexis-0.2.33-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.33-portable.exe \
  --title "Vexis v0.2.33" \
  --notes-file docs/release-v0.2.33.md
```

Tag **`v0.2.33`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.32:** launch → Update toast (or System → About → Check for updates) → install 0.2.33.
2. Prefer NSIS over portable.
3. Guide open → pad immediate; Resume/B unpauses; Save fills timestamps.
4. Library first/last column focus rings fully visible.
5. Idle → unplug/replug pad → LB/RB still cycles primary tabs.
6. Friends → Notifications/Groups → profile chip not outlined.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.33/Vexis-0.2.33-win-x64.exe`
