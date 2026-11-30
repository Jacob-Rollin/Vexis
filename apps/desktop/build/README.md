# Desktop icon assets

Generated **only** from `scripts/raw/vexis-sheet.png` via:

```bash
pnpm build:brand
```

| File | Source |
| --- | --- |
| `icon-512.png` | Dark mark → 512 (transparent) |
| `icon.png` / `vexis-1-purple.png` | Dark mark → 1024 on `#09090B` |
| `icon.ico` | Multi-size ICO resized from that mark |

`electron-builder.yml` points `icon` / `win.icon` / NSIS installer icons at these files.
Packaged Windows builds also run `scripts/after-pack.cjs` (resedit) so the
**installed** `Vexis.exe` carries the mark for Start Menu, desktop shortcut, and taskbar
even when `signAndEditExecutable: false` (no Wine rcedit on Linux CI).

Do not redraw or revector. See `docs/vexis-brand-asset-lock.md`.
