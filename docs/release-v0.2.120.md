# Cutting GitHub Release `v0.2.120`

Desktop version is `0.2.120` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.120:** Batch #386 — Who's Playing / menu switch Windows Not Responding polish for weaker PCs (GPU glass + remount cover work + scoped focus harvest). fail.log from 0.2.119 is **not** the hang cause.

## What’s in 0.2.120

1. **Atmosphere** — drop full-bleed topo `filter:blur(0.5px)` on Who's Playing + shell (Electron GPU hitch class).
2. **Micro-cover idle queue** — uncached letterbox wash encodes deferred + batched (2 per idle) so Library/Home remounts do not sync-spam `toDataURL`.
3. **Softer glass** — denser plates / lower blur on topbar, Account, Guide, Friends rail, Compare, OSK (near-opaque panels drop wasted blur).
4. **Scoped focus harvest** — `querySelectorAll` limited to active trap or `.console-main` + profile/bell chrome (no keep-alive rewrite).
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.120`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.120-win-x64.exe` | NSIS installer |
| `*-0.2.120-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.120 \
  apps/desktop/release/*-0.2.120-win-x64.exe \
  apps/desktop/release/*-0.2.120-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.120-portable.exe \
  --title "v0.2.120" \
  --notes-file docs/release-v0.2.120.md
```

Tag **`v0.2.120`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.120** (NSIS or in-app update from ≤0.2.119). Prefs / dogfood floor: clients below **0.2.120** are force-updated.
2. Cold boot → Who's Playing: confirm no ~1s Windows Not Responding (esp. weaker iGPU).
3. LB/RB Home ↔ Library / open Guide + Account: pad focus still lands; less hitch on remount.

Companion download (NSIS): see GitHub Release `v0.2.120` assets (`*-win-x64.exe`).
