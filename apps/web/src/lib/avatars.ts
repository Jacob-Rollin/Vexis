export type AvatarOption = {
  id: string;
  name: string;
  src: string;
};

/**
 * Neon circular avatar pool for the web companion (40 PNGs).
 * Keep in sync with apps/desktop/src/lib/avatars.ts — never invent ids past 40.
 */
export const AVATAR_POOL: AvatarOption[] = [
  { id: "01", name: "Neon Visor Cat", src: "/avatars/avatar-01.png" },
  { id: "02", name: "Pixel Shade Bandit", src: "/avatars/avatar-02.png" },
  { id: "03", name: "Smile CRT", src: "/avatars/avatar-03.png" },
  { id: "04", name: "Synth Cassette", src: "/avatars/avatar-04.png" },
  { id: "05", name: "Orange Mecha", src: "/avatars/avatar-05.png" },
  { id: "06", name: "Void Hood", src: "/avatars/avatar-06.png" },
  { id: "07", name: "Arcade Stick", src: "/avatars/avatar-07.png" },
  { id: "08", name: "Headset Slime", src: "/avatars/avatar-08.png" },
  { id: "09", name: "Pixel Trophy", src: "/avatars/avatar-09.png" },
  { id: "10", name: "Astro Pup", src: "/avatars/avatar-10.png" },
  { id: "11", name: "Mech Owl", src: "/avatars/avatar-11.png" },
  { id: "12", name: "Frog Mage", src: "/avatars/avatar-12.png" },
  { id: "13", name: "Handheld Buddy", src: "/avatars/avatar-13.png" },
  { id: "14", name: "Soft Ghost", src: "/avatars/avatar-14.png" },
  { id: "15", name: "Samurai Panda", src: "/avatars/avatar-15.png" },
  { id: "16", name: "Mecha Shark", src: "/avatars/avatar-16.png" },
  { id: "17", name: "Cosmic Dragon", src: "/avatars/avatar-17.png" },
  { id: "18", name: "Winged Heart", src: "/avatars/avatar-18.png" },
  { id: "19", name: "Arcade Cab", src: "/avatars/avatar-19.png" },
  { id: "20", name: "Cool Pizza", src: "/avatars/avatar-20.png" },
  { id: "21", name: "Ramen Bowl", src: "/avatars/avatar-21.png" },
  { id: "22", name: "Cyber Rabbit", src: "/avatars/avatar-22.png" },
  { id: "23", name: "Neon Knight", src: "/avatars/avatar-23.png" },
  { id: "24", name: "Neon Boombox", src: "/avatars/avatar-24.png" },
  { id: "25", name: "Star Wizard Hat", src: "/avatars/avatar-25.png" },
  { id: "26", name: "Controller Cactus", src: "/avatars/avatar-26.png" },
  { id: "27", name: "Headset Duck", src: "/avatars/avatar-27.png" },
  { id: "28", name: "Flaming D20", src: "/avatars/avatar-28.png" },
  { id: "29", name: "Cat Ninja", src: "/avatars/avatar-29.png" },
  { id: "30", name: "Neon Rocket", src: "/avatars/avatar-30.png" },
  { id: "31", name: "DJ Bear", src: "/avatars/avatar-31.png" },
  { id: "32", name: "Skater Skeleton", src: "/avatars/avatar-32.png" },
  { id: "33", name: "Race Helmet", src: "/avatars/avatar-33.png" },
  { id: "34", name: "Boxy Robot", src: "/avatars/avatar-34.png" },
  { id: "35", name: "Treasure Chest", src: "/avatars/avatar-35.png" },
  { id: "36", name: "Island Volcano", src: "/avatars/avatar-36.png" },
  { id: "37", name: "Palm Sunset", src: "/avatars/avatar-37.png" },
  { id: "38", name: "Magma Bear", src: "/avatars/avatar-38.png" },
  { id: "39", name: "Neon Potion", src: "/avatars/avatar-39.png" },
  { id: "40", name: "Cyber Fox", src: "/avatars/avatar-40.png" },
];

export const DEFAULT_AVATAR_ID = AVATAR_POOL[0]!.id;

export function avatarById(id: string | null | undefined): AvatarOption | null {
  if (!id) return null;
  return AVATAR_POOL.find((a) => a.id === id) ?? AVATAR_POOL[0] ?? null;
}

export async function avatarFileFromPool(option: AvatarOption): Promise<File> {
  const res = await fetch(option.src);
  if (!res.ok) {
    throw new Error(`Avatar asset missing (${res.status}): ${option.src}`);
  }
  const blob = await res.blob();
  return new File([blob], `vexis-avatar-${option.id}.png`, {
    type: "image/png",
  });
}
