# Cutting GitHub Release `v0.2.35`

Desktop version is `0.2.35` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Why 0.2.35:** Ship Jacob’s post-0.2.34 spatial-nav fixes from PR **#157** (row-biased D-pad L/R, account chip ↔ notification bell, Library → account reachability).

## What’s in 0.2.35

1. **Row-biased D-pad L/R** — horizontal spatial picks gate on nearest row (`crossAxisGap` + row band) so Left/Right stay on the same visual row instead of diving to nearer-X lower controls
2. **Account chip ↔ notification bell** — Right from the top-left account chip lands on the top-right bell; Left from the bell returns (primary tabs stay LB/RB only)
3. **Library reachability** — from Library content, Up reaches topbar chrome; Left from the bell reaches the account chip

## Build artifacts

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.35-win-x64.exe` | NSIS installer |
| `Vexis-0.2.35-portable.exe` | Sideload |
| `latest.yml` | electron-updater feed |

```bash
gh release create v0.2.35 \
  apps/desktop/release/Vexis-0.2.35-win-x64.exe \
  apps/desktop/release/Vexis-0.2.35-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  apps/desktop/release/Vexis-0.2.35-portable.exe \
  --title "Vexis v0.2.35" \
  --notes-file docs/release-v0.2.35.md
```

Tag **`v0.2.35`** must match `package.json` version for electron-updater. **Publish** the release (do not leave draft).

## Dogfood

1. **From installed NSIS v0.2.34:** launch → Update toast (or System → About → Check for updates) → install 0.2.35.
2. Prefer NSIS over portable.
3. Home / Library — from account chip, **Right** → notification bell; from bell, **Left** → account.
4. Library — from a first-row card, **Up** through chrome to topbar, then reach account (via bell Left if needed).
5. Home tile rows still snap **L/R** before jumping to a lower CTA.
6. Library Refresh / Friends Invite still reachable via **Up/Down**.

Companion download:

`https://github.com/Jacob-Rollin/Vexis/releases/download/v0.2.35/Vexis-0.2.35-win-x64.exe`
