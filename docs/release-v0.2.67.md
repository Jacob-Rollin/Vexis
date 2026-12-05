# Cutting GitHub Release `v0.2.67`

Desktop version is `0.2.67` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.67:** Dogfood polish merge (#262) — Settings pad enter, Home/Library local banners (img paint + heal), friend medal game badges, Guide Steam suppress.

## What’s in 0.2.67

1. **Settings pad** — Select/Right enters content pane (force harvest after category swap; Account Manage → Switch).
2. **Home/Library banners** — local `*-art://` paint via `<img>` probe + heal (no black/blank hover wash).
3. **Friend medals** — secondary game badge (cover logo + title) matching own Profile chrome.
4. **Guide Steam** — re-apply Xbox Guide suppressors + shell BPM dismiss on Guide open edges.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.67`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.67-win-x64.exe` | NSIS installer |
| `*-0.2.67-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.67 \
  apps/desktop/release/Vexis-0.2.67-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.67-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.67-portable.exe \  # pragma: allowlist secret
  --title "v0.2.67" \
  --notes-file docs/release-v0.2.67.md
```

Tag **`v0.2.67`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.67` win-x64 exe, or update from 0.2.66 via System → About / launch modal.
2. Settings: Right/A into Controllers and Account Manage → Switch.
3. Home hover tiles with cached banners → top-right photo fade (no black freeze).
4. Friend Medals: game title badge next to medal; Guide should not flash Steam overlay.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.67/Vexis-0.2.67-win-x64.exe  # pragma: allowlist secret
