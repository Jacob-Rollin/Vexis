# Cutting GitHub Release `v0.2.3`

Desktop version is `0.2.3` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Preferred workflow:** merge PR → build on Windows → `gh release create` **after merge**.

## What’s in 0.2.3

### Xbox Home top-center menu

- Primary tabs moved from the bottom dock into the **top center**: Home · Library · Scan · Friends · Settings
- Brand mark stays left (locked `vexis-1-purple.png`); profile / status chrome on the right
- **Scan** opens the BYO library folder picker (Vexis stand-in for Store)
- Controllers remain under Settings → Controllers

### Shoulder navigation (LB/RB · L1/R1)

- Gamepad API **buttons 4/5** cycle the primary menu
- Hint row switches labels by detected pad family (Xbox `LB/RB` / `A`·`B`·`Y` vs PlayStation `L1/R1` / `×`·`○`·`△`)
- Thick purple `#B84DFF` focus rings unchanged

## Build artifacts (Windows preferred)

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.3-win-x64.exe` | NSIS installer |
| `Vexis-0.2.3-portable.exe` | Sideload |

```bash
gh release create v0.2.3 \
  apps/desktop/release/Vexis-0.2.3-win-x64.exe \
  apps/desktop/release/Vexis-0.2.3-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  --title "Vexis v0.2.3" \
  --notes-file docs/release-v0.2.3.md
```

Tag **`v0.2.3`** must match `package.json` version for electron-updater.
