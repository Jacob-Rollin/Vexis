export type AvatarOption = {
  id: string;
  name: string;
  src: string;
};

/** Static professional avatar pool shipped with the desktop app. */
export const AVATAR_POOL: AvatarOption[] = [
  { id: "01", name: "Teal Orbit", src: "/avatars/avatar-01.svg" },
  { id: "02", name: "Cyan Pulse", src: "/avatars/avatar-02.svg" },
  { id: "03", name: "Steel Arc", src: "/avatars/avatar-03.svg" },
  { id: "04", name: "Amber Core", src: "/avatars/avatar-04.svg" },
  { id: "05", name: "Rose Signal", src: "/avatars/avatar-05.svg" },
  { id: "06", name: "Lime Node", src: "/avatars/avatar-06.svg" },
  { id: "07", name: "Violet Mark", src: "/avatars/avatar-07.svg" },
  { id: "08", name: "Sky Frame", src: "/avatars/avatar-08.svg" },
  { id: "09", name: "Coral Beam", src: "/avatars/avatar-09.svg" },
  { id: "10", name: "Mint Lattice", src: "/avatars/avatar-10.svg" },
  { id: "11", name: "Indigo Ring", src: "/avatars/avatar-11.svg" },
  { id: "12", name: "Gold Crest", src: "/avatars/avatar-12.svg" },
  { id: "13", name: "Slate Pilot", src: "/avatars/avatar-13.svg" },
  { id: "14", name: "Magenta Drift", src: "/avatars/avatar-14.svg" },
  { id: "15", name: "Emerald Path", src: "/avatars/avatar-15.svg" },
  { id: "16", name: "Ice Vector", src: "/avatars/avatar-16.svg" },
  { id: "17", name: "Copper Bit", src: "/avatars/avatar-17.svg" },
  { id: "18", name: "Neon Strip", src: "/avatars/avatar-18.svg" },
  { id: "19", name: "Crimson Dot", src: "/avatars/avatar-19.svg" },
  { id: "20", name: "Azure Grid", src: "/avatars/avatar-20.svg" },
];

const STORAGE_KEY = "vexis.avatarPoolId";

export function getSavedAvatarId(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveAvatarId(id: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // ignore
  }
}

export function avatarById(id: string | null | undefined): AvatarOption | null {
  if (!id) return null;
  return AVATAR_POOL.find((a) => a.id === id) ?? null;
}

/**
 * Rasterize a pool SVG to PNG for the Appwrite `avatars` bucket
 * (bucket allows png/jpg/jpeg/webp only — no SVG).
 */
export async function avatarFileFromPool(option: AvatarOption): Promise<File> {
  const res = await fetch(option.src);
  const svgText = await res.text();
  const svgBlob = new Blob([svgText], { type: "image/svg+xml" });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not rasterize avatar.");
    ctx.drawImage(img, 0, 0, 256, 256);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))),
        "image/png",
      );
    });
    return new File([blob], `vexis-avatar-${option.id}.png`, {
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
