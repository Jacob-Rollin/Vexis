# Cutting GitHub Release `v0.2.117`

Desktop version is `0.2.117` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.117:** Batch #380 — Friend Profile Head-to-Head Compare redesign + Medals/Friends header align after 0.2.116 dogfood.

## What’s in 0.2.117

1. **Head-to-Head Compare** — wider glass modal; You / VS / Friend avatar strip; VX / Sync / Medals / Streak / Playtime with proportional split bars (emerald when you win, Electric Indigo when friend ahead).
2. **Common Ground** — shared medals + games in common footer; **[B] Close** keeps dismissing Compare only.
3. **Medals / Friends align** — Medals header flush with Friends rail box top (Friend + Own Profile).
4. **Dogfood floor** — `DOGFOOD_MIN_VERSION = 0.2.117`.

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `*-0.2.117-win-x64.exe` | NSIS installer |
| `*-0.2.117-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
# pragma: allowlist secret — artifact names use productName
gh release create v0.2.117 \
  apps/desktop/release/*-0.2.117-win-x64.exe \
  apps/desktop/release/*-0.2.117-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/*-0.2.117-portable.exe \
  --title "v0.2.117" \
  --notes-file docs/release-v0.2.117.md
```

Tag **`v0.2.117`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. Install/update to **0.2.117** (NSIS or in-app update from ≤0.2.116). Prefs / dogfood floor: clients below **0.2.117** are force-updated.
2. Friends → Friend Profile → Compare: You/VS strip, split bars, Common Ground; B closes Compare.
3. Friend/Own Profile: Medals header top aligns with Friends box top.

Companion download (NSIS): see GitHub Release `v0.2.117` assets (`*-win-x64.exe`).
