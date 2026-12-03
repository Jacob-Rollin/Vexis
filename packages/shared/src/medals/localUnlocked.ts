/**
 * Local showcase cache of medal ids already unlocked for a user.
 * Used to short-circuit awardMedal Function calls before progress store loads
 * and across remounts (MedalRuntime ambient detectors).
 */

const PREFIX = "vexis.medals.unlocked.";

export function localUnlockedStorageKey(userId: string): string {
  return `${PREFIX}${userId}`;
}

export function readLocalUnlockedMedals(userId: string): string[] {
  if (!userId || typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(localUnlockedStorageKey(userId));
    if (!raw) return [];
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return [
      ...new Set(
        list
          .map((id) => String(id || "").trim())
          .filter(Boolean),
      ),
    ];
  } catch {
    return [];
  }
}

export function persistLocalUnlockedMedal(
  userId: string,
  medalId: string,
): void {
  if (!userId || !medalId || typeof window === "undefined") return;
  try {
    const key = localUnlockedStorageKey(userId);
    const list = readLocalUnlockedMedals(userId);
    if (list.includes(medalId)) return;
    list.push(medalId);
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // ignore quota / private mode
  }
}

export function persistLocalUnlockedMedals(
  userId: string,
  medalIds: Iterable<string>,
): void {
  if (!userId || typeof window === "undefined") return;
  try {
    const key = localUnlockedStorageKey(userId);
    const merged = new Set(readLocalUnlockedMedals(userId));
    for (const id of medalIds) {
      const trimmed = String(id || "").trim();
      if (trimmed) merged.add(trimmed);
    }
    window.localStorage.setItem(key, JSON.stringify([...merged]));
  } catch {
    // ignore
  }
}
