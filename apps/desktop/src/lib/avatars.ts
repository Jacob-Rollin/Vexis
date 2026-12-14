import {
  extractPoolAvatarSrc,
  resolveAvatarSrc,
} from "@retro-gaming/shared";
import { assetUrl } from "./assets";

/**
 * Resolve a profile `avatar_url` for Electron (dev + packaged).
 * Absolute `/avatars/…` paths break under `file://` — map them through {@link assetUrl}.
 * Appwrite Storage URLs pass through unchanged.
 */
export function displayAvatarSrc(
  raw: string | null | undefined,
): string | null {
  if (raw == null || !String(raw).trim()) return null;
  const resolved = resolveAvatarSrc(raw);
  if (resolved.startsWith("data:") || /^(https?:)/i.test(resolved)) {
    return resolved;
  }
  if (resolved.startsWith("/avatars/")) {
    return assetUrl(resolved.replace(/^\//, ""));
  }
  if (resolved.startsWith("./")) {
    return assetUrl(resolved.replace(/^\.\//, ""));
  }
  return resolved;
}

/** Always a renderable Electron src — empty/broken cloud values → default pool PNG. */
export function friendAvatarSrc(
  raw: string | null | undefined,
): string {
  return (
    displayAvatarSrc(raw) ??
    displayAvatarSrc("/avatars/avatar-01.png") ??
    assetUrl("avatars/avatar-01.png")
  );
}

export type AvatarOption = {
  id: string;
  name: string;
  src: string;
};

/**
 * Neon circular avatar pool shipped with the desktop app (PNG).
 * Replaces the retired abstract SVG set (legacy ids still remapped below).
 * Vexis brand-mark avatar intentionally omitted from the selectable pool.
 */
export const AVATAR_POOL: AvatarOption[] = [
  { id: "01", name: "Neon Visor Cat", src: assetUrl("avatars/avatar-01.png") },
  { id: "02", name: "Pixel Shade Bandit", src: assetUrl("avatars/avatar-02.png") },
  { id: "03", name: "Smile CRT", src: assetUrl("avatars/avatar-03.png") },
  { id: "04", name: "Synth Cassette", src: assetUrl("avatars/avatar-04.png") },
  { id: "05", name: "Orange Mecha", src: assetUrl("avatars/avatar-05.png") },
  { id: "06", name: "Void Hood", src: assetUrl("avatars/avatar-06.png") },
  { id: "07", name: "Arcade Stick", src: assetUrl("avatars/avatar-07.png") },
  { id: "08", name: "Headset Slime", src: assetUrl("avatars/avatar-08.png") },
  { id: "09", name: "Pixel Trophy", src: assetUrl("avatars/avatar-09.png") },
  { id: "10", name: "Astro Pup", src: assetUrl("avatars/avatar-10.png") },
  { id: "11", name: "Mech Owl", src: assetUrl("avatars/avatar-11.png") },
  { id: "12", name: "Frog Mage", src: assetUrl("avatars/avatar-12.png") },
  { id: "13", name: "Handheld Buddy", src: assetUrl("avatars/avatar-13.png") },
  { id: "14", name: "Soft Ghost", src: assetUrl("avatars/avatar-14.png") },
  { id: "15", name: "Samurai Panda", src: assetUrl("avatars/avatar-15.png") },
  { id: "16", name: "Mecha Shark", src: assetUrl("avatars/avatar-16.png") },
  { id: "17", name: "Cosmic Dragon", src: assetUrl("avatars/avatar-17.png") },
  { id: "18", name: "Winged Heart", src: assetUrl("avatars/avatar-18.png") },
  { id: "19", name: "Arcade Cab", src: assetUrl("avatars/avatar-19.png") },
  { id: "20", name: "Cool Pizza", src: assetUrl("avatars/avatar-20.png") },
  { id: "21", name: "Ramen Bowl", src: assetUrl("avatars/avatar-21.png") },
  { id: "22", name: "Cyber Rabbit", src: assetUrl("avatars/avatar-22.png") },
  { id: "23", name: "Neon Knight", src: assetUrl("avatars/avatar-23.png") },
  { id: "24", name: "Neon Boombox", src: assetUrl("avatars/avatar-24.png") },
  { id: "25", name: "Star Wizard Hat", src: assetUrl("avatars/avatar-25.png") },
  { id: "26", name: "Controller Cactus", src: assetUrl("avatars/avatar-26.png") },
  { id: "27", name: "Headset Duck", src: assetUrl("avatars/avatar-27.png") },
  { id: "28", name: "Flaming D20", src: assetUrl("avatars/avatar-28.png") },
  { id: "29", name: "Cat Ninja", src: assetUrl("avatars/avatar-29.png") },
  { id: "30", name: "Neon Rocket", src: assetUrl("avatars/avatar-30.png") },
  { id: "31", name: "DJ Bear", src: assetUrl("avatars/avatar-31.png") },
  { id: "32", name: "Skater Skeleton", src: assetUrl("avatars/avatar-32.png") },
  { id: "33", name: "Race Helmet", src: assetUrl("avatars/avatar-33.png") },
  { id: "34", name: "Boxy Robot", src: assetUrl("avatars/avatar-34.png") },
  { id: "35", name: "Treasure Chest", src: assetUrl("avatars/avatar-35.png") },
  { id: "36", name: "Island Volcano", src: assetUrl("avatars/avatar-36.png") },
  { id: "37", name: "Palm Sunset", src: assetUrl("avatars/avatar-37.png") },
  { id: "38", name: "Magma Bear", src: assetUrl("avatars/avatar-38.png") },
  { id: "39", name: "Neon Potion", src: assetUrl("avatars/avatar-39.png") },
  { id: "40", name: "Cyber Fox", src: assetUrl("avatars/avatar-40.png") },
];

/** Default when a saved / local-profile id is missing or retired (e.g. Vexis Mark). */
export const DEFAULT_AVATAR_ID = AVATAR_POOL[0]!.id;

const STORAGE_KEY = "vexis.avatarPoolId";

/**
 * Resolve a stored pool id to one that exists in {@link AVATAR_POOL}.
 * Unknown, empty, or retired ids (former Vexis brand-mark entry, old SVG-only
 * ids that no longer exist after renumber) fall back to {@link DEFAULT_AVATAR_ID}.
 */
export function resolveAvatarId(id: string | null | undefined): string {
  if (id && AVATAR_POOL.some((a) => a.id === id)) return id;
  return DEFAULT_AVATAR_ID;
}

export function getSavedAvatarId(): string | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return resolveAvatarId(raw);
  } catch {
    return null;
  }
}

export function saveAvatarId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, resolveAvatarId(id));
  } catch {
    // ignore
  }
}

/**
 * Keep local pool picker id aligned with the avatar saved on the cloud profile
 * so chrome / Who's Playing never drift from what friends see.
 */
export function syncLocalPoolFromAvatarUrl(
  avatarUrl: string | null | undefined,
): string | null {
  const pool = extractPoolAvatarSrc(avatarUrl);
  if (!pool) return getSavedAvatarId();
  const m = pool.match(/avatar-(\d{2})\.png$/i);
  if (!m?.[1]) return getSavedAvatarId();
  saveAvatarId(m[1]);
  return m[1];
}

export function avatarById(id: string | null | undefined): AvatarOption | null {
  if (!id) return null;
  return AVATAR_POOL.find((a) => a.id === id) ?? AVATAR_POOL[0] ?? null;
}

/**
 * Load a pool PNG for the Appwrite `avatars` bucket
 * (bucket allows png/jpg/jpeg/webp only).
 */
export async function avatarFileFromPool(option: AvatarOption): Promise<File> {
  const res = await fetch(option.src);
  if (!res.ok) {
    throw new Error(`Avatar asset missing (${res.status}): ${option.src}`);
  }
  const blob = await res.blob();
  if (blob.type === "image/png" || option.src.toLowerCase().endsWith(".png")) {
    return new File([blob], `vexis-avatar-${option.id}.png`, {
      type: "image/png",
    });
  }

  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not rasterize avatar.");
    ctx.drawImage(img, 0, 0, 256, 256);

    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))),
        "image/png",
      );
    });
    return new File([pngBlob], `vexis-avatar-${option.id}.png`, {
      type: "image/png",
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load avatar image."));
    img.src = src;
  });
}
