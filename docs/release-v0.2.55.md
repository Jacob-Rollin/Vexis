# Cutting GitHub Release `v0.2.55`

Desktop version is `0.2.55` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.55:** App-wide freeze fix + About/update focus + RA Link + Home ring polish after v0.2.54 (merge of #238).

## What’s in 0.2.55

1. **App-wide freeze (#238)** — cover scrape no longer re-harvests every shell focus target on each `library:game-updated` (rAF-batch + `games.length` harvest). Medals sticky-mount + LT/RT-only filter chips.
2. **Update / About** — no corner update toast; About snaps pad focus to **Restart & install** after download.
3. **Profile RA Link** — always-on pill opens Link RA popup (link / manage / unlink).
4. **Home Jump Back In** — drop preferred thin ring on first recent tile.
5. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.55`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.55-win-x64.exe` | NSIS installer |
| `*-0.2.55-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.55 \
  apps/desktop/release/Vexis-0.2.55-win-x64.exe \  # pragma: allowlist secret
  apps/desktop/release/Vexis-0.2.55-win-x64.exe.blockmap \  # pragma: allowlist secret
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.55-portable.exe \  # pragma: allowlist secret
  --title "v0.2.55" \
  --notes-file docs/release-v0.2.55.md
```

Tag **`v0.2.55`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Prefer NSIS: install the `0.2.55` win-x64 exe, or update from 0.2.54 via System → About.
2. Covers filling on Home must not freeze the app after a few minutes.
3. No bottom-right update toast; About focus → Restart & install after download.
4. Profile RA Link pill opens manage popup.

Companion download (NSIS):

https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.55/Vexis-0.2.55-win-x64.exe  # pragma: allowlist secret
