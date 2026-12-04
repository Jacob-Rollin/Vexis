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
