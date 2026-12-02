#!/usr/bin/env node
/**
 * Slice scripts/raw/controllers-sheet.png into Standard + Dual-Stick PNGs.
 * CRITICAL: do not redraw controller outlines — only sharp extract / edge
 * flood-fill (luminance < 14 → alpha) / trim. Keep slate body (~#14141A).
 */
import { mkdir, writeFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SHEET = path.join(ROOT, "scripts/raw/controllers-sheet.png");
const OUT_SHARED = path.join(ROOT, "packages/shared/public/controllers");
const OUT_WEB = path.join(ROOT, "apps/web/public/controllers");
const OUT_DESKTOP = path.join(ROOT, "apps/desktop/public/controllers");

/** Drop this many pixels on each side of the vertical midpoint (divider). */
const DIVIDER_DROP = 3;
/** Edge flood-fill: luminance below this becomes transparent. */
const LUM_CLEAR = 14;
/** Soft pad around content bbox after flood-fill. */
const TRIM_PAD = 8;

function luminance(r, g, b) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Flood-fill from image edges: set alpha=0 where luminance < LUM_CLEAR,
 * connected to the edge. Leaves interior slate body intact.
 */
function edgeFloodClear(data, width, height) {
  const out = Buffer.from(data);
  const visited = new Uint8Array(width * height);
  const qx = [];
  const qy = [];

  const tryPush = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = y * width + x;
    if (visited[i]) return;
    const o = i * 4;
    if (luminance(out[o], out[o + 1], out[o + 2]) >= LUM_CLEAR) return;
    visited[i] = 1;
    out[o + 3] = 0;
    qx.push(x);
    qy.push(y);
  };

  for (let x = 0; x < width; x++) {
    tryPush(x, 0);
    tryPush(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    tryPush(0, y);
    tryPush(width - 1, y);
  }

  while (qx.length) {
    const x = qx.pop();
    const y = qy.pop();
    tryPush(x - 1, y);
    tryPush(x + 1, y);
    tryPush(x, y - 1);
    tryPush(x, y + 1);
  }

  return out;
}

function contentBBox(data, width, height) {
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX) {
    return { left: 0, top: 0, width, height };
  }
  const left = Math.max(0, minX - TRIM_PAD);
  const top = Math.max(0, minY - TRIM_PAD);
  const right = Math.min(width - 1, maxX + TRIM_PAD);
  const bottom = Math.min(height - 1, maxY + TRIM_PAD);
  return {
    left,
    top,
    width: right - left + 1,
    height: bottom - top + 1,
  };
}

async function slicePanel(extract, destName) {
  const cropped = await sharp(SHEET)
    .extract(extract)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const cleared = edgeFloodClear(
    cropped.data,
    cropped.info.width,
    cropped.info.height,
  );
  const box = contentBBox(
    cleared,
    cropped.info.width,
    cropped.info.height,
  );

  const png = await sharp(cleared, {
    raw: {
      width: cropped.info.width,
      height: cropped.info.height,
      channels: 4,
    },
  })
    .extract(box)
    .png({ compressionLevel: 9 })
    .toBuffer();

  const meta = await sharp(png).metadata();
  for (const dir of [OUT_SHARED, OUT_WEB, OUT_DESKTOP]) {
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, destName), png);
  }
  console.log(
    `wrote ${destName}  ${meta.width}×${meta.height}  → shared/web/desktop public/controllers/`,
  );
  return meta;
}

async function main() {
  try {
    await access(SHEET);
  } catch {
    console.error(`Missing sheet: ${path.relative(ROOT, SHEET)}`);
    process.exit(1);
  }

  const sheetMeta = await sharp(SHEET).metadata();
  const W = sheetMeta.width ?? 0;
  const H = sheetMeta.height ?? 0;
  if (W < 4 || H < 4) {
    console.error("Sheet too small");
    process.exit(1);
  }

  const mid = Math.floor(W / 2);
  const leftW = mid - DIVIDER_DROP;
  const rightLeft = mid + DIVIDER_DROP;
  const rightW = W - rightLeft;

  console.log(
    `sheet ${W}×${H}  mid=${mid}  left=${leftW}px  right=${rightW}px (drop ±${DIVIDER_DROP})`,
  );

  await slicePanel(
    { left: 0, top: 0, width: leftW, height: H },
    "controller-standard.png",
  );
  await slicePanel(
    { left: rightLeft, top: 0, width: rightW, height: H },
    "controller-symmetric.png",
  );

  // Keep packages/shared copy as canonical; mirrors already written.
  console.log("done — controller assets locked from controllers-sheet.png");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
