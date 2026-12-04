# Cutting GitHub Release `v0.2.60`

Desktop version is `0.2.60` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.60:** Convex Free-tier usage harden (#248) plus first-run Setup Finish/Skip stuck-busy fix folded into the same PR.

## What’s in 0.2.60

1. **Convex usage harden** — shell bell uses `listPendingIncoming` + `listInbox` (no shell-wide `friendships.listMine`); friends/presence stay mount-scoped; denormalized inbox peer chrome; `acceptedCount` on friend accept.
2. **First-run Finish/Skip** — SetupWizard step 3 Finish setup / Skip & Finish stay activatable (busy stuck fix).
3. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.60`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.60-win-x64.exe` | NSIS installer |
| `*-0.2.60-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.60 \
  apps/desktop/release/Vexis-0.2.60-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.60-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.60-portable.exe \  # pragma: allowlist secret
  --title "v0.2.60" \
  --notes-file docs/release-v0.2.60.md
```

Tag **`v0.2.60`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.60` win-x64 exe, or update from 0.2.59 via System → About / launch modal.
2. First-run Setup step 3: Finish setup / Skip & Finish focus + click (mouse and pad).
3. Idle signed-in: Convex should not keep `friendships:listMine` hot until Friends opens; bell/toasts still live.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.60/Vexis-0.2.60-win-x64.exe  # pragma: allowlist secret
