/**
 * Public signature wash URL for profile headers.
 * Inlined helpers so node:test / bundlers need no ESM hops.
 */

export type SignatureShelfItem = {
  title: string;
  cover_art_url?: string | null;
};

export type SignatureLocalGame = {
  title: string;
  coverArtUrl?: string | null;
  coverRemoteUrl?: string | null;
};

function httpsOnly(path: string | undefined | null): string | null {
  if (!path || typeof path !== "string") return null;
  const p = path.trim();
  if (!p) return null;
  // Local / custom schemes are never peer-loadable.
  if (/^[a-z][a-z0-9+.-]*:/i.test(p) && !/^https?:/i.test(p)) return null;
  if (!/^https?:\/\//i.test(p)) return null;
  return p.slice(0, 2048);
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Prefers stored https cover; never returns vexis-art:// / file://.
 * Falls back to peer shelf then local library https covers by title.
 */
export function resolveSignatureGameCover(opts: {
  signatureCover?: string | null;
  signatureTitle?: string | null;
  shelf?: ReadonlyArray<SignatureShelfItem> | null;
  localGames?: ReadonlyArray<SignatureLocalGame> | null;
}): string | null {
  const direct = httpsOnly(opts.signatureCover);
  if (direct) return direct;

  const title = (opts.signatureTitle || "").trim();
  if (!title) return null;
  const key = normalizeTitleKey(title);
  if (!key) return null;

  for (const item of opts.shelf ?? []) {
    if (normalizeTitleKey(item.title) !== key) continue;
    const cover = httpsOnly(item.cover_art_url);
    if (cover) return cover;
  }

  for (const game of opts.localGames ?? []) {
    if (normalizeTitleKey(game.title) !== key) continue;
    const cover =
      httpsOnly(game.coverRemoteUrl) || httpsOnly(game.coverArtUrl);
    if (cover) return cover;
  }

  return null;
}
