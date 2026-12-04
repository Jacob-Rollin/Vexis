import { net } from "electron";
import { canonicalizeRaGameId } from "@retro-gaming/shared/roms/raVirtualGameId";

/**
 * Best-effort RetroAchievements game id from ROM MD5.
 * Uses the unauthenticated `dorequest.php?r=gameid&m=` endpoint.
 * Note: RA hashes are system-specific for some cores (NES header strip, etc.) —
 * whole-file MD5 is a soft match; failures stay quiet.
 *
 * Connect may return a virtual id (realId + 1e9/1.1e9/1.2e9) for known but
 * untested/incompatible hashes — canonicalize to the real set id so Game
 * Medals load (e.g. Killer Instinct USA → 279, not 1100000279).
 */
export async function lookupRaGameIdByMd5(
  md5: string | null | undefined,
): Promise<number | null> {
  const hash = (md5 || "").trim().toLowerCase();
  if (!/^[a-f0-9]{32}$/.test(hash)) return null;
  try {
    const url = `https://retroachievements.org/dorequest.php?r=gameid&m=${encodeURIComponent(hash)}`;
    const res = await net.fetch(url, {
      headers: {
        // RA rejects bare/empty clients; identify as a personal desktop tool.
        "User-Agent": "Vexis/1.0 (desktop; personal-library)",
        Accept: "application/json",
      },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      Success?: boolean;
      GameID?: number | string;
    };
    if (!data?.Success) return null;
    return canonicalizeRaGameId(Number(data.GameID));
  } catch {
    return null;
  }
}
