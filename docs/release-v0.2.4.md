# Cutting GitHub Release `v0.2.4`

Desktop version is `0.2.4` in `apps/desktop/package.json`. Auto-update reads **GitHub Releases** (`latest.yml` + NSIS).

**Preferred workflow:** merge PR → build on Windows → `gh release create` **after merge**.

## What’s in 0.2.4

### Controller on-screen keyboard (OSK)

- With focus on a text field, **A / Cross** opens a controller-navigable OSK
- D-pad / stick moves keys; **A** inserts; **Done** confirms; **B / Circle** closes
- Wired to Friends search, Add friend, Library filter (no top-bar search in current chrome)

### Controllers settings polish

- Warframe-style mapping UI: central generic line-art pad, dotted callout labels for LB/RB (and LT/RT)
- Readable bottom columns: Left stick · D-pad · Right stick · face buttons
- Auto / Xbox / PlayStation label preference (local); live press highlight
- Includes Xbox Home top-center menu + LB/RB cycling from 0.2.3 (PR #11) when stacked

### Windows install path

See [`windows-install-path.md`](./windows-install-path.md).

- Default **per-user**: `%LOCALAPPDATA%\Programs\Vexis`
- Optional **per-machine**: `%ProgramFiles%\Vexis`
- Assisted NSIS; directory changeable; not forced to `C:\`

## Build artifacts (Windows preferred)

```bash
pnpm install
pnpm dist:desktop
```

| File | Role |
|------|------|
| `Vexis-0.2.4-win-x64.exe` | NSIS installer |
| `Vexis-0.2.4-portable.exe` | Sideload |

```bash
gh release create v0.2.4 \
  apps/desktop/release/Vexis-0.2.4-win-x64.exe \
  apps/desktop/release/Vexis-0.2.4-win-x64.exe.blockmap \
  apps/desktop/release/latest.yml \
  --title "Vexis v0.2.4" \
  --notes-file docs/release-v0.2.4.md
```

Tag **`v0.2.4`** must match `package.json` version for electron-updater.
