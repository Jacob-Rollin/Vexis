/**
 * RetroAchievements Connect virtual game IDs.
 *
 * `dorequest.php?r=gameid&m=` returns a real game id for compatible hashes, or
 * `realId + base` when the hash is known but not achievement-compatible:
 *   incompatible  → +1_000_000_000
 *   untested      → +1_100_000_000
 *   patch-required→ +1_200_000_000
 *
 * Example: Killer Instinct USA (not Rev 1) → 1100000279 (279 + untested).
 * Progress / GetGameExtended against the virtual id yield an empty set (0/0).
 * Canonicalize to the real id so the linked achievement set can load.
 *
 * @see RetroAchievements/RAWeb VirtualGameIdService
 */

export const RA_VIRTUAL_INCOMPATIBLE_BASE = 1_000_000_000;
export const RA_VIRTUAL_UNTESTED_BASE = 1_100_000_000;
export const RA_VIRTUAL_PATCH_REQUIRED_BASE = 1_200_000_000;

export type RaHashCompatibility =
  | "compatible"
  | "incompatible"
  | "untested"
  | "patch-required";

export function isRaVirtualGameId(id: number): boolean {
  return Number.isFinite(id) && id > RA_VIRTUAL_INCOMPATIBLE_BASE;
}

export function decodeRaVirtualGameId(id: number): {
  gameId: number;
  compatibility: RaHashCompatibility;
} {
  const n = Math.floor(Number(id));
  if (!Number.isFinite(n) || n <= 0) {
    return { gameId: 0, compatibility: "compatible" };
  }
  if (n > RA_VIRTUAL_PATCH_REQUIRED_BASE) {
    return {
      gameId: n - RA_VIRTUAL_PATCH_REQUIRED_BASE,
      compatibility: "patch-required",
    };
  }
  if (n > RA_VIRTUAL_UNTESTED_BASE) {
    return {
      gameId: n - RA_VIRTUAL_UNTESTED_BASE,
      compatibility: "untested",
    };
  }
  if (n > RA_VIRTUAL_INCOMPATIBLE_BASE) {
    return {
      gameId: n - RA_VIRTUAL_INCOMPATIBLE_BASE,
      compatibility: "incompatible",
    };
  }
  return { gameId: n, compatibility: "compatible" };
}

/**
 * Map a Connect gameid (real or virtual) to the real RA game id for metadata
 * and progress. Returns null for missing / non-positive ids.
 */
export function canonicalizeRaGameId(
  id: number | null | undefined,
): number | null {
  if (id == null) return null;
  const n = Math.floor(Number(id));
  if (!Number.isFinite(n) || n <= 0) return null;
  const { gameId } = decodeRaVirtualGameId(n);
  return gameId > 0 ? gameId : null;
}

/**
 * SNES copier / SMC header: 512 bytes prepended so size % 1024 === 512.
 * rcheevos hashes the payload after the header; whole-file MD5 misses linked sets.
 */
export function snesHasCopierHeader(fileSize: number): boolean {
  return Number.isFinite(fileSize) && fileSize > 512 && fileSize % 1024 === 512;
}

/**
 * Optional local seed for a few well-known dumps so Details can warn before
 * the next Connect scrape writes `raHashCompatibility`. **Not** the source of
 * truth — every game gets compatibility from Connect virtual game ids
 * (`decodeRaVirtualGameId` / `lookupRaHashByMd5`). KI hashes are dogfood seeds.
 */
const KNOWN_RA_HASH_COMPATIBILITY: Readonly<Record<string, RaHashCompatibility>> =
  {
    // Killer Instinct (USA) (Rev 1) — linked (dogfood seed)
    c9b698cf98f1aede7a87c1e449384632: "compatible",
    // Killer Instinct (USA) (Rev 1) MSU-1 — linked
    ca82555080c37d8d59aaf60764606489: "compatible",
    // Killer Instinct (USA) v1.0 — untested (virtual 1100000279)
    "2bb72e91f9b2ac505d917607c23e92ce": "untested",
    // Killer Instinct (Europe) — untested (virtual 1100000279)
    "9d0c50c8c1c5970c67c0fc41a23fb8b8": "untested",
  };

export function inferRaHashCompatibilityFromMd5(
  md5: string | null | undefined,
): RaHashCompatibility | null {
  const hash = (md5 || "").trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(hash)) return null;
  return KNOWN_RA_HASH_COMPATIBILITY[hash] ?? null;
}
