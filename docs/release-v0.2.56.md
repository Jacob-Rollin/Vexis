# Cutting GitHub Release `v0.2.56`

Desktop version is `0.2.56` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.56:** Complete the incomplete #238 freeze hang — cover scrape MutationObserver thrash — plus launch UpdatePrompt on Who’s Playing and RA Link popup states (#240).

## What’s in 0.2.56

1. **App-wide freeze (complete)** — ignore cover `<img>` / blur childList in shell focus MO; harvest on `selected?.id`; stable focus targets; rAF-batch catalog `patchMeta`.
2. **Launch UpdatePrompt** — stays mounted across boot → Who’s Playing (no toast).
3. **RA Link popup** — linked vs unlinked states (Unlink+Cancel vs Username/Password form).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.56`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.56-win-x64.exe` | NSIS installer |
| `*-0.2.56-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.56 \
  apps/desktop/release/Vexis-0.2.56-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.56-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.56-portable.exe \  # pragma: allowlist secret
  --title "v0.2.56" \
  --notes-file docs/release-v0.2.56.md
```

Tag **`v0.2.56`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.56` win-x64 exe, or update from 0.2.55 via System → About / launch modal.
2. Covers filling on Home/Library must not freeze the app after prolonged use.
3. Launch update modal stays through Who’s Playing when an update is available.
4. Profile RA Link: linked → Unlink+Cancel only; unlinked → Username/Password form.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.56/Vexis-0.2.56-win-x64.exe  # pragma: allowlist secret
