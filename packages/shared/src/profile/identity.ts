/** Short numeric discriminator from a stable id (gamertag-style #1234). */
export function discriminatorFromId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return String(1000 + (hash % 9000));
}

/** Friend Tag / gamertag-style handle: username#1234 */
export function formatFriendTag(
  username: string | null | undefined,
  userId: string,
): string {
  const base = (username || "player").trim() || "player";
  return `${base}#${discriminatorFromId(userId)}`;
}

/** @deprecated Prefer formatFriendTag — same discriminator rules. */
export function formatGamertag(
  username: string | null | undefined,
  userId: string,
): string {
  return formatFriendTag(username, userId);
}

export async function copyText(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  throw new Error("Clipboard unavailable");
}

/** Accounts that always show the Vexis Founder hardware flair. */
const FOUNDER_USERNAMES = new Set(["rollin"]);

export function isVexisFounder(
  profile: { username?: string | null; is_founder?: boolean | null },
): boolean {
  if (profile.is_founder) return true;
  const u = (profile.username ?? "").trim().toLowerCase();
  return FOUNDER_USERNAMES.has(u);
}

/** Favorite console options for Edit Profile flair. */
export const FAVORITE_SYSTEM_OPTIONS = [
  "Nintendo DS",
  "Nintendo 3DS",
  "PlayStation Portable",
  "PS1",
  "PlayStation 2",
  "GameCube",
  "Wii",
  "Nintendo 64",
  "Super Nintendo",
  "Sega Genesis",
  "Game Boy Advance",
] as const;
