/** Remembered local console profiles for the Xbox-style “Who’s playing?” picker. */

export type LocalProfileBackend = "convex" | "appwrite";

export type LocalProfile = {
  userId: string;
  displayName: string;
  username: string;
  email: string;
  avatarUrl: string | null;
  /** Packed avatar chrome from `profiles.avatar_frame`. */
  avatarFrame?: string | null;
  /** Local avatar pool id when remote avatar is empty. */
  avatarPoolId: string | null;
  lastUsedAt: string;
  /**
   * Auth backend that created this chip.
   * Missing/legacy entries are treated as Appwrite-era when they carry an email.
   */
  backend?: LocalProfileBackend;
};

const STORAGE_KEY = "[REDACTED].localProfiles";
const MAX_PROFILES = 8;
const MIGRATION_FLAG = "[REDACTED].localProfiles.convexPrune.v1";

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

/**
 * Appwrite remembered chips used email + Appwrite user ids.
 * Convex Auth is username-only (`email` stays empty) and tags `backend: "convex"`.
 */
export function isLegacyAppwriteProfile(profile: LocalProfile): boolean {
  if (profile.backend === "convex") return false;
  if (profile.backend === "appwrite") return true;
  // Untagged pre-cutover chips almost always stored an email for Appwrite sign-in.
  return Boolean(profile.email && profile.email.includes("@"));
}

/** Drop Appwrite-era Who's Playing tiles once (Convex cutover). Idempotent. */
export function pruneLegacyAppwriteProfiles(): LocalProfile[] {
  try {
    if (localStorage.getItem(MIGRATION_FLAG) === "1") {
      return listLocalProfiles();
    }
  } catch {
    // continue — still prune this boot
  }
  const kept = readAll().filter((p) => !isLegacyAppwriteProfile(p));
  writeAll(kept);
  try {
    localStorage.setItem(MIGRATION_FLAG, "1");
  } catch {
    // ignore
  }
  return kept.sort((a, b) =>
    (b.lastUsedAt || "").localeCompare(a.lastUsedAt || ""),
  );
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
    backend: profile.backend ?? "convex",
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
