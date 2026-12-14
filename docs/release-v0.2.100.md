# Cutting GitHub Release `v0.2.100`

Desktop version is `0.2.100` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.100:** Shared `<VexisAvatar />` rendered literal `// pragma: allowlist secret` text inside the circle (profile hero, topbar, Edit Profile frame color/effect swatches). JSX `//` after `>` / `/>` became text nodes. Web companion + desktop 0.2.99 both ship the broken shared component.

## What’s in 0.2.100

1. **Avatar pragma fix** — remove JSX-child `// pragma: allowlist secret` from `VexisAvatar`, `AvatarChromePicker`, and call sites so pool images render again.
2. **`AVATAR_CROP_OVERRIDES` preserved** — default `scale(1.24)`; per-id overrides unchanged.
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.100`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.100-win-x64.exe` | NSIS installer |
| `*-0.2.100-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.100 \
  apps/desktop/release/*-0.2.100-win-x64.exe \
  apps/desktop/release/*-0.2.100-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.100-portable.exe \
  --title "v0.2.100" \
  --notes-file docs/release-v0.2.100.md
```

Tag **`v0.2.100`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.100** (NSIS or in-app update from ≤0.2.99). Prefs / dogfood floor: clients below **0.2.100** are force-updated.
2. Profile / topbar / Edit Profile chrome — portraits show `/avatars/avatar-XX.png`, not pragma text; Frame color “None” + “Equipped” labels are separate.
3. Guide/FS / dual-mon — no regression vs 0.2.99 / #309.

Companion download (NSIS): see GitHub Release `v0.2.100` assets (`*-win-x64.exe`).
