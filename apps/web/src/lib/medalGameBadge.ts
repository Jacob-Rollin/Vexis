/**
 * Web soft-fill for MedalsShowcase game badges — Worker `/api/game-metadata`
 * with durable client cache. Pure resolve maps live in shared.
 */

import {
  gameDisplayTitle,
  httpsArtUrl,
  type MedalGameBadgeMeta,
} from "@retro-gaming/shared";
import { fetchGameMetadata } from "./game-metadata";

export type { MedalGameBadgeMeta };

/** Soft-fill missing RA game title/cover via Worker (durable client cache). */
export async function enrichMedalGameBadgeMeta(
  raGameIds: readonly number[],
  opts?: { signal?: AbortSignal; limit?: number },
): Promise<Map<number, MedalGameBadgeMeta>> {
  const limit = Math.min(Math.max(opts?.limit ?? 40, 1), 80);
  const ids = raGameIds.slice(0, limit);
  const out = new Map<number, MedalGameBadgeMeta>();
  await Promise.all(
    ids.map(async (raGameId) => {
      if (opts?.signal?.aborted) return;
      try {
        const meta = await fetchGameMetadata({ raGameId });
        if (opts?.signal?.aborted) return;
        const title = meta.title?.trim()
          ? gameDisplayTitle(meta.title)
          : null;
        const cover = httpsArtUrl(meta.coverUrl);
        if (!title && !cover) return;
        out.set(raGameId, { title, cover });
      } catch {
        /* paint-only */
      }
    }),
  );
  return out;
}
