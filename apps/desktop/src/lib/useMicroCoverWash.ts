import { useEffect, useState } from "react";
import { isLocalCachedArtUrl } from "./localArtUrl";
import { microCoverWashUrl } from "./microCoverWash";

/**
 * Cached tiny-cover wash URL for letterbox fills / optional callers.
 * Prefer `microCoverFromImage` from an already-decoded cover `<img>`.
 * Returns null while decoding or when the source is missing/non-local.
 * Not for page hero/header banners.
 */
export function useMicroCoverWash(sourceUrl: string | null): string | null {
  const [wash, setWash] = useState<string | null>(null);

  useEffect(() => {
    if (!sourceUrl || !isLocalCachedArtUrl(sourceUrl)) {
      setWash(null);
      return;
    }
    let cancelled = false;
    void microCoverWashUrl(sourceUrl)
      .then((url) => {
        if (!cancelled) setWash(url);
      })
      .catch(() => {
        if (!cancelled) setWash(null);
      });
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  return wash;
}
