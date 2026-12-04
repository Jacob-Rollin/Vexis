/**
 * Electron disk-cache art protocol only — never https (SGDB / Worker / CDN).
 * `bannerArtUrl` can briefly hold a public URL before cache completes; skip those.
 */
export function isLocalCachedArtUrl(url: string | null | undefined): boolean {
  const u = (url || "").trim();
  if (!u || /^https?:\/\//i.test(u)) return false;
  return /^[a-z0-9.+-]+-art:\/\//i.test(u) || /^file:/i.test(u);
}
