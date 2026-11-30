#!/usr/bin/env node
/**
 * Slice vexis-sheet.png into locked brand rasters.
 * CRITICAL: do not redraw — only extract / trim / bg→alpha / resize with sharp.
 */
import { mkdir, cp, writeFile, rm, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SHEET = path.join(ROOT, "scripts/raw/vexis-sheet.png");
const OUT_SHARED = path.join(ROOT, "packages/shared/public/brand");
const OUT_WEB = path.join(ROOT, "apps/web/public/brand");
const OUT_DESKTOP = path.join(ROOT, "apps/desktop/public/brand");
const OUT_DESKTOP_BUILD = path.join(ROOT, "apps/desktop/build");

/** Vertical panel splits from sheet analysis (992×1088). */
const PANELS = {
  dark: { left: 0, right: 330, bg: [9, 10, 12], keepGlow: true },
  light: { left: 331, right: 661, bg: [245, 249, 252], keepGlow: false },
  mono: { left: 662, right: 992, bg: [55, 68, 84], keepGlow: false },
};

/** Content bands (exclude top labels y≈42–58). */
const LOCKUP_TOP = 240;
const LOCKUP_BOTTOM = 640;
const MARK_BOTTOM = 530;

const FAVICON_SIZES = [16, 32, 48];
const ICON_SIZES = [192, 512];

function applyBgAlpha(data, bg, { softLo = 8, softHi = 32, keepGlow = false } = {}) {
  const out = Buffer.alloc(data.length);
  data.copy(out);
  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const d = Math.hypot(r - bg[0], g - bg[1], b - bg[2]);

    let glowBoost = 0;
    if (keepGlow) {
      const blueLift = b - bg[2];
      if (blueLift > 8 && b >= g && b >= r) {
        glowBoost = Math.min(1, blueLift / 40);
      }
    }

    let a;
    if (d <= softLo && glowBoost < 0.15) a = 0;
    else if (d >= softHi || glowBoost > 0.85) a = 255;
    else {
      const t = Math.max((d - softLo) / (softHi - softLo), glowBoost);
      a = Math.round(Math.min(1, t) * 255);
    }
    out[i + 3] = Math.min(out[i + 3], a);
  }
  return out;
}

async function sliceVariant(key, top, bottom, dest) {
  const p = PANELS[key];
  const width = p.right - p.left;
  const height = bottom - top;

  // Crop panel × band from sheet first (always valid extract)
  const cropped = await sharp(SHEET)
    .extract({ left: p.left, top, width, height })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const soft =
    key === "dark"
      ? { softLo: 8, softHi: 32, keepGlow: true }
      : key === "light"
        ? { softLo: 12, softHi: 40, keepGlow: false }
        : { softLo: 14, softHi: 42, keepGlow: false };

  const rgba = applyBgAlpha(cropped.data, p.bg, soft);

  const trimmed = await sharp(rgba, {
    raw: {
      width: cropped.info.width,
      height: cropped.info.height,
      channels: 4,
    },
  })
    .trim({ threshold: 4 })
    .png({ compressionLevel: 9 })
    .toBuffer();

  await mkdir(path.dirname(dest), { recursive: true });
  await writeFile(dest, trimmed);
  const meta = await sharp(trimmed).metadata();
  console.log(
    "wrote",
    path.relative(ROOT, dest),
    `${meta.width}×${meta.height}`,
  );
}

async function writePngPipeline(pipeline, dest) {
  await mkdir(path.dirname(dest), { recursive: true });
  await pipeline.png({ compressionLevel: 9 }).toFile(dest);
  console.log("wrote", path.relative(ROOT, dest));
}

async function main() {
  const sheetMeta = await sharp(SHEET).metadata();
  console.log(`sheet ${sheetMeta.width}×${sheetMeta.height}`);
  await mkdir(OUT_SHARED, { recursive: true });

  for (const key of ["dark", "light", "mono"]) {
    await sliceVariant(
      key,
      LOCKUP_TOP,
      LOCKUP_BOTTOM,
      path.join(OUT_SHARED, `vexis-${key}-full.png`),
    );
    await sliceVariant(
      key,
      LOCKUP_TOP,
      MARK_BOTTOM,
      path.join(OUT_SHARED, `vexis-${key}-mark.png`),
    );
  }

  const darkMark = path.join(OUT_SHARED, "vexis-dark-mark.png");

  for (const s of FAVICON_SIZES) {
    await writePngPipeline(
      sharp(darkMark).resize(s, s, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      }),
      path.join(OUT_SHARED, `favicon-${s}.png`),
    );
  }
  for (const s of ICON_SIZES) {
    await writePngPipeline(
      sharp(darkMark).resize(s, s, {
        fit: "contain",
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      }),
      path.join(OUT_SHARED, `icon-${s}.png`),
    );
  }

  await writePngPipeline(
    sharp(path.join(OUT_SHARED, "vexis-dark-full.png")).flatten({
      background: "#09090B",
    }),
    path.join(OUT_SHARED, "vexis-dark-full-opaque.png"),
  );

  await mkdir(OUT_DESKTOP_BUILD, { recursive: true });
  await cp(
    path.join(OUT_SHARED, "icon-512.png"),
    path.join(OUT_DESKTOP_BUILD, "icon-512.png"),
  );
  console.log("wrote apps/desktop/build/icon-512.png");

  await writePngPipeline(
    sharp(darkMark)
      .resize(1024, 1024, {
        fit: "contain",
        background: { r: 9, g: 9, b: 11, alpha: 1 },
      })
      .flatten({ background: "#09090B" }),
    path.join(OUT_DESKTOP_BUILD, "icon.png"),
  );
  await cp(
    path.join(OUT_DESKTOP_BUILD, "icon.png"),
    path.join(OUT_DESKTOP_BUILD, "vexis-1-purple.png"),
  );

  const icoPngs = [];
  for (const s of [16, 24, 32, 48, 64, 128, 256]) {
    icoPngs.push(
      await sharp(darkMark)
        .resize(s, s, {
          fit: "contain",
          background: { r: 9, g: 9, b: 11, alpha: 1 },
        })
        .flatten({ background: "#09090B" })
        .png()
        .toBuffer(),
    );
  }
  await writeFile(
    path.join(OUT_DESKTOP_BUILD, "icon.ico"),
    await pngToIco(icoPngs),
  );
  console.log("wrote apps/desktop/build/icon.ico");

  for (const destRoot of [OUT_WEB, OUT_DESKTOP]) {
    await rm(destRoot, { recursive: true, force: true });
    await mkdir(destRoot, { recursive: true });
    for (const file of await readdir(OUT_SHARED)) {
      if (!file.endsWith(".png")) continue;
      await cp(path.join(OUT_SHARED, file), path.join(destRoot, file));
    }
    console.log("mirrored brand →", path.relative(ROOT, destRoot));
  }

  await cp(
    path.join(OUT_DESKTOP, "vexis-dark-mark.png"),
    path.join(ROOT, "apps/desktop/public/vexis-1-purple.png"),
  );
  await cp(
    path.join(OUT_DESKTOP, "vexis-dark-full.png"),
    path.join(ROOT, "apps/desktop/public/vexis-boot-lockup.png"),
  );

  await cp(
    path.join(OUT_WEB, "favicon-32.png"),
    path.join(ROOT, "apps/web/public/favicon-32.png"),
  );
  await cp(
    path.join(OUT_WEB, "icon-192.png"),
    path.join(ROOT, "apps/web/src/app/icon.png"),
  );
  await cp(
    path.join(OUT_WEB, "icon-512.png"),
    path.join(ROOT, "apps/web/src/app/apple-icon.png"),
  );
  await cp(
    path.join(OUT_WEB, "vexis-dark-mark.png"),
    path.join(ROOT, "apps/web/public/vexis-mark-purple.png"),
  );
  await cp(
    path.join(OUT_WEB, "vexis-light-mark.png"),
    path.join(ROOT, "apps/web/public/vexis-mark-light.png"),
  );

  console.log("done — brand assets locked from vexis-sheet.png");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
