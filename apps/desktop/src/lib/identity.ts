/** Short numeric discriminator from a stable id (gamertag-style #1234). */
export function discriminatorFromId(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return String(1000 + (hash % 9000));
}

/** Gamertag-style handle: username#1234 */
export function formatGamertag(
  username: string | null | undefined,
  userId: string,
): string {
  const base = (username || "player").trim() || "player";
  return `${base}#${discriminatorFromId(userId)}`;
}

export function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  return Promise.reject(new Error("Clipboard unavailable"));
}
