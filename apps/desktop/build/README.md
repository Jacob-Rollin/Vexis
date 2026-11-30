# Desktop icon assets

- `vexis-1-purple.png` / `icon.png` — copy of the locked Vexis mark from the project store  
  `media/logos/brands/vexis-locked/vexis-1-purple.png`
- `icon.ico` — Windows multi-size ICO **resized only** from that PNG (16–256). Do not redraw or revector the mark.

Regenerate ICO (ImageMagick), if the locked source updates:

```bash
convert build/vexis-1-purple.png -background black \
  -define icon:auto-resize=256,128,64,48,32,24,16 \
  build/icon.ico
```
