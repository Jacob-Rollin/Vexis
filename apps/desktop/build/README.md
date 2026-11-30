# Desktop icon assets

Official triad masters live in `media/logos/vexis-official/` (geometry locked to `source-locked.png` — recolor only).

- `vexis-1-purple.png` / `icon.png` — **01 Boot / Dark** mark (1024), opaque `#09090B` bg
- `icon.ico` — Windows multi-size ICO **resized only** from that PNG (16–256). Do not redraw or revector the mark.

Regenerate ICO (Pillow), if the locked source updates:

```bash
python3 - <<'PY'
from PIL import Image
from pathlib import Path
src = Image.open("build/icon.png").convert("RGBA")
sizes = [16, 24, 32, 48, 64, 128, 256]
imgs = [src.resize((s, s), Image.Resampling.LANCZOS) for s in sizes]
imgs[0].save(
    "build/icon.ico",
    format="ICO",
    sizes=[(s, s) for s in sizes],
    append_images=imgs[1:],
)
PY
```

See `docs/vexis-official-logo.md` for the full triad + size map.
