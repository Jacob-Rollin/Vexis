import type { Area } from "react-easy-crop";

function createImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", (err) => reject(err));
    image.setAttribute("crossOrigin", "anonymous");
    image.src = url;
  });
}

const MAX_AVATAR_BYTES = 80 * 1024;

function canvasToWebp(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((b) => resolve(b), "image/webp", quality);
  });
}

/**
 * Crop to a square pixel area and export as 512×512 WebP for Appwrite avatars.
 * Steps quality down until the file is under 80KB (free-tier Storage budget).
 */
export async function cropToAvatarWebp(
  imageSrc: string,
  pixelCrop: Area,
  outputSize = 512,
  quality = 0.86,
): Promise<File> {
  const image = await createImage(imageSrc);
  const cropCanvas = document.createElement("canvas");
  cropCanvas.width = pixelCrop.width;
  cropCanvas.height = pixelCrop.height;
  const cropCtx = cropCanvas.getContext("2d");
  if (!cropCtx) throw new Error("Could not crop image");

  cropCtx.drawImage(
    image,
    pixelCrop.x,
    pixelCrop.y,
    pixelCrop.width,
    pixelCrop.height,
    0,
    0,
    pixelCrop.width,
    pixelCrop.height,
  );

  const out = document.createElement("canvas");
  out.width = outputSize;
  out.height = outputSize;
  const outCtx = out.getContext("2d");
  if (!outCtx) throw new Error("Could not resize avatar");
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = "high";
  outCtx.drawImage(cropCanvas, 0, 0, outputSize, outputSize);

  let q = quality;
  let blob = await canvasToWebp(out, q);
  while (blob && blob.size > MAX_AVATAR_BYTES && q > 0.45) {
    q = Math.max(0.45, q - 0.08);
    blob = await canvasToWebp(out, q);
  }
  if (!blob) throw new Error("WebP export failed");

  return new File([blob], `vexis-avatar-${Date.now()}.webp`, {
    type: "image/webp",
  });
}
