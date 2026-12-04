# Cutting GitHub Release `v0.2.63`

Desktop version is `0.2.63` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.63:** Polish merge (#254) — Compare modal center, About pad focus, game medals SWR, N64 per-game folders, profile status pad, PS1/PS2 labels, local Home/Library banners.

## What’s in 0.2.63

1. **Friend Profile Compare** — Head-to-head portaled/centered; no console-main auto-scroll.
2. **About / Check for updates pad** — stable preferred-focus so A/B work on Check for updates.
3. **Game medals progress** — durable last-good SWR; soft-fail keeps progress (not Progress unavailable); pad harvest on async badges.
4. **N64 per-game folders** — per-game folder scan, launch, local snaps.
5. **Profile status pad** — snap pad back to status row after presence select.
6. **PS1/PS2 console labels** — PS2 shelf dumps labeled PS2, not PS1.
7. **Local Home/Library banners** — hover ambient from local disk cache only (`*-art://`); no remote banner paint.
8. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.63`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.63-win-x64.exe` | NSIS installer |
| `*-0.2.63-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.63 \
  apps/desktop/release/Vexis-0.2.63-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.63-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.63-portable.exe \  # pragma: allowlist secret
  --title "v0.2.63" \
  --notes-file docs/release-v0.2.63.md
```

Tag **`v0.2.63`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.63` win-x64 exe, or update from 0.2.62 via System → About / launch modal.
2. Friend Profile → Compare centered; System → About pad on Check for updates.
3. RA-linked Game Details: progress + badges; soft-fail keeps last-good.
4. N64 per-game folders launch; PS2 shelf shows PS2.
5. Home/Library: local cached banners paint; missing cache stays wash-only.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.63/Vexis-0.2.63-win-x64.exe  # pragma: allowlist secret
