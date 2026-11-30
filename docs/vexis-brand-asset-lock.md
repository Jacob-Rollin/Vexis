# VEXIS Brand Asset Lock-In

Source sheet: `scripts/raw/vexis-sheet.png` (from Project store `media/logos/vexis-official/vexis-sheet.png`).

## CRITICAL

Do **NOT** write SVG polygons/paths, CSS shapes, or canvas drawings for the logo. Every instance MUST use raster PNGs sliced from `vexis-sheet.png`.

## Pipeline

1. Save sheet to repo `scripts/raw/vexis-sheet.png`.
2. `pnpm build:brand` → `scripts/build-brand-assets.mjs` (sharp): split 3 vertical panels (dark / light / mono); trim; bg→alpha (keep AA edges + indigo floor glow on dark); output lockups + marks; favicon/icon sizes into `packages/shared/public/brand/` and copy to web/desktop `public/brand/`.
3. `VexisLogo` in `@retro-gaming/shared`: `<img>` only to `/brand/*.png`; variants `dark` \| `light` \| `mono`; layouts `full` \| `mark`; sizes `sm` \| `md` \| `lg` \| `hero`; LOCKED comment.
4. Boot splash uses `variant="dark" layout="full" size="hero"` — opacity/scale only; no color filters.
5. Favicons + electron-builder `icon-512.png` / `icon.ico` from the same slice.

## Themes

| Key | Use | Sheet panel |
| --- | --- | --- |
| `dark` | Console Boot | white/indigo 3D V + indigo X (+ glow) on `#09090B` |
| `light` | Light Web | slate/indigo V + indigo X on `#F8FAFC` |
| `mono` | Stamp | white line-art V+X |

## Locked UI palette

| Token | Hex | Role |
| --- | --- | --- |
| Obsidian | `#09090B` | Console deep / body bg |
| Elevated | `#121216` | Elevated surfaces |
| Electric Indigo | `#6366F1` | Brand fills, CTAs, soft chrome |
| Deep Indigo | `#4338CA` | Brand hover / deep |
| Wordmark / text | `#FFFFFF` / `#94A3B8` / `#0F172A` | Dark wordmark / muted / light ink |
| Focus ring | `#B84DFF` | Console focus rings only (not purple slabs) |

Cold desktop open always plays CRT boot settle (+ Sound A) before Who's Playing / shell. Mute silences sound only; reduced-motion shortens settle.

## Outputs

`packages/shared/public/brand/` (mirrored to `apps/web/public/brand/` + `apps/desktop/public/brand/`):

- `vexis-{dark,light,mono}-{full,mark}.png`
- `favicon-{16,32,48}.png`, `icon-{192,512}.png`
- `apps/desktop/build/icon-512.png`, `icon.png`, `icon.ico`
