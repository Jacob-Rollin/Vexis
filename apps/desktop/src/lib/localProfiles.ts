/** Remembered local console profiles for the Xbox-style “Who’s playing?” picker. */

export type LocalProfile = {
  userId: string;
  displayName: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  /** Local avatar pool id when remote avatar is empty. */
  avatarPoolId: string | null;
  lastUsedAt: string;
};

const STORAGE_KEY = "vexis.localProfiles";
const MAX_PROFILES = 8;

function readAll(): LocalProfile[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LocalProfile[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p) =>
        p && typeof p.userId === "string" && typeof p.displayName === "string",
    );
  } catch {
    return [];
  }
}

function writeAll(list: LocalProfile[]): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(list.slice(0, MAX_PROFILES)),
    );
  } catch {
    // ignore quota
  }
}

export function listLocalProfiles(): LocalProfile[] {
  return readAll().sort((a, b) =>
    (b.lastUsedAt || "").localeCompare(a.lastUsedAt || ""),
  );
}

export function saveLocalProfile(
  profile: Omit<LocalProfile, "lastUsedAt">,
): LocalProfile[] {
  const next: LocalProfile = {
    ...profile,
    lastUsedAt: new Date().toISOString(),
  };
  const rest = readAll().filter((p) => p.userId !== next.userId);
  const list = [next, ...rest].slice(0, MAX_PROFILES);
  writeAll(list);
  return list;
}

export function removeLocalProfile(userId: string): LocalProfile[] {
  const list = readAll().filter((p) => p.userId !== userId);
  writeAll(list);
  return list;
}

export function touchLocalProfile(userId: string): void {
  const list = readAll();
  const idx = list.findIndex((p) => p.userId === userId);
  if (idx < 0) return;
  const item = list[idx]!;
  list.splice(idx, 1);
  writeAll([{ ...item, lastUsedAt: new Date().toISOString() }, ...list]);
}
