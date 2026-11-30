# VEXIS — Official logo triad

**Geometry lock:** exact pixels from `media/logos/vexis-official/source-locked.png` — **recolor only**. Do not redraw, revector into a different silhouette, float the V, or change proportions, bevels, facets, X arm angles, or wordmark. SVGs embed the PNG (no invented vector paths).

**Folder:** `media/logos/vexis-official/`  
**Method:** classify source pixels (V / X / wordmark / caption) → recolor → drop caption → nearest-neighbor ×5 masters → Lanczos size set.

| # | Use | Spec | Masters |
| --- | --- | --- | --- |
| 01 | **TV Boot / Dark UI** | bg `#09090B`; V `#FFFFFF` (facet depth as light gray); X `#6366F1`→`#4338CA` by source luminance; wordmark white **VEXIS** (no caption) | `01-boot-dark-mark.*`, `01-boot-dark-lockup.*` |
| 02 | **Light web / header** | bg `#F8FAFC`; V `#0F172A` (facet depth as lighter slate); X `#4F46E5`; wordmark `#0F172A` | `02-light-mark.*`, `02-light-lockup.*` |
| 03 | **Hardware stamp** | Solid mono V+X on **transparent**; ~2px negative-space gap at V∩X for crisp 16px; mark-only for favicon/app sizes | `03-stamp-white-mark.*`, `03-stamp-dark-mark.*` (+ optional `*-lockup.*`) |

Locked source copy: `source-locked.png` / `00-source-reference.png`.

## Sizes (`sizes/`)

- **Mark-only:** 16, 32, 48, 64, 128, 256, 512 — boot, light, stamp-white, stamp-dark (`*-mark-{size}.png`)
- **Lockups:** boot + light at height 512 / 1024; light header heights 200 / 280 / 400
- **App:** `app-icon-boot-1024.png`, `favicon-32.png`, `favicon-stamp-32.png`, `apple-touch-180.png`

## In-app wiring

| Surface | Asset |
| --- | --- |
| Desktop top bar / auth mark | `apps/desktop/public/vexis-1-purple.png` ← boot mark |
| Windows / taskbar / installer | `apps/desktop/build/icon.png` + `icon.ico` (resized only from boot mark) |
| Boot splash lockup | `apps/desktop/public/vexis-boot-lockup.png` (+ `-1024`) |
| Web favicon / apple | `apps/web/public/vexis-mark-purple.png`, `apps/web/src/app/icon.png`, `apple-icon.png` |
| Web sticky header / footer | `apps/web/public/vexis-mark-light.png` |
| Web dark hero | `apps/web/public/vexis-mark-purple.png` |
| Light lockup (headers) | `apps/web/public/vexis-lockup-light.png` |

**Legal:** BYO-ROM rules unchanged — Vexis does not bundle, download, or host ROMs/BIOS.
